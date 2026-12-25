import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { Pool } from 'pg';
import { drizzle } from 'drizzle-orm/node-postgres';
import { and, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { EconomyError } from './errors.js';
import * as schema from './schema.js';
import { InMemorySocial, PgSocial, type SocialRepository } from './social.js';

export type StorageLocation = 'bag' | 'bank';
export type StorageTag = 'NORMAL' | 'ARCHIVE_FREE';

export interface ItemSpec {
  itemId: string;
  storageTag: StorageTag;
  unique: boolean;
  maxStack: number;
}

export interface AccountRecord {
  id: string;
  username: string | null;
  email: string | null;
  isGuest: boolean;
  createdAt: Date;
  upgradedAt: Date | null;
}

export interface InventoryEntry {
  itemId: string;
  location: StorageLocation;
  storageTag: StorageTag;
  qty: number;
  unique: boolean;
  maxStack: number;
}

export interface CharacterSnapshot {
  id: string;
  accountId: string;
  name: string;
  level: number;
  xp: number;
  gold: number;
  gems: number;
  bagCapacity: number;
  bankCapacity: number;
  activeClassId: string;
  currentMapId: string;
  currentCellId: string;
  appearance: Record<string, unknown>;
  equipped: Record<string, string | null>;
  enhancements: Record<string, unknown>;
  classes: Record<string, { classPoints: number; unlocked: boolean }>;
  inventory: InventoryEntry[];
  quests: Record<string, { status: 'active' | 'completed'; progress: Record<string, number>; completedCount: number; lastCompletedAt?: number }>;
  reputations: Record<string, number>;
}

export interface DropClaimInput {
  characterId: string;
  dropId: string;
  spec: ItemSpec;
  qty: number;
}

export type CharacterProgressPatch = Partial<Pick<CharacterSnapshot, 'level' | 'xp' | 'activeClassId' | 'currentMapId' | 'currentCellId' | 'appearance' | 'equipped' | 'enhancements' | 'classes' | 'quests' | 'reputations'>>;

export interface QuestCompletionInput {
  characterId: string;
  questId: string;
  /** Which completion of this quest is being paid (1 for the first); each one pays out once. */
  completion: number;
  gold: number;
  gems: number;
  /** One of each is added; items that do not fit in the bag are skipped. */
  items: ItemSpec[];
  progress: CharacterProgressPatch;
}

export interface MergeCraftInput {
  characterId: string;
  recipeId: string;
  goldCost: number;
  ingredients: Array<{ itemId: string; qty: number }>;
  output: ItemSpec;
  outputQty?: number;
}

export interface TradeSide {
  characterId: string;
  gold: number;
  items: Array<{ spec: ItemSpec; qty: number }>;
}

export interface GameRepository {
  readonly social: SocialRepository;
  createGuestAccount(characterName?: string, starterSetup?: Partial<CharacterSnapshot>): Promise<{ account: AccountRecord; character: CharacterSnapshot }>;
  upgradeGuestAccount(accountId: string, username: string, password: string, email?: string): Promise<AccountRecord>;
  authenticateAccount(username: string, password: string): Promise<{ account: AccountRecord; character: CharacterSnapshot }>;
  getAccountById(accountId: string): Promise<AccountRecord | null>;
  loadCharacterByAccountId(accountId: string): Promise<CharacterSnapshot | null>;
  loadCharacter(characterId: string): Promise<CharacterSnapshot | null>;
  saveCharacterProgress(
    characterId: string,
    patch: CharacterProgressPatch,
  ): Promise<void>;
  grantCurrency(characterId: string, delta: { gold?: number; gems?: number }, reason: string, idempotencyKey?: string): Promise<{ gold: number; gems: number }>;
  spendCurrency(characterId: string, cost: { gold?: number; gems?: number }, reason: string): Promise<{ gold: number; gems: number }>;
  acceptDrop(input: DropClaimInput): Promise<{ status: 'accepted' | 'duplicate_ignored'; qtyAdded: number }>;
  completeQuest(input: QuestCompletionInput): Promise<{ status: 'completed' | 'duplicate_ignored'; gold: number; gems: number }>;
  transferBankItem(characterId: string, itemId: string, direction: 'to_bank' | 'to_bag', qty: number): Promise<{ bagQty: number; bankQty: number }>;
  /** Removes items from the bag and returns how many are left. */
  consumeItem(characterId: string, itemId: string, qty: number): Promise<number>;
  mergeCraft(input: MergeCraftInput): Promise<{ gold: number; outputQty: number }>;
  tradeItems(sideA: TradeSide, sideB: TradeSide): Promise<void>;
  close?(): Promise<void>;
}

// Async so that hashing runs on the thread pool instead of freezing every room's tick
const scrypt = promisify<string, string, number, Buffer>(crypto.scrypt);

export async function hashPassword(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = await scrypt(password, salt, 32);
  return `${salt}:${derived.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string): Promise<boolean> {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  if (!salt || !expectedHex) return false;
  const derived = await scrypt(password, salt, 32);
  const expected = Buffer.from(expectedHex, 'hex');
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

/** Same rules for both repositories; throws before anything is written. */
function assertValidTrade(sideA: TradeSide, sideB: TradeSide): void {
  if (sideA.characterId === sideB.characterId) {
    throw new EconomyError('INVALID_QUANTITY', 'Cannot trade with self');
  }
  for (const side of [sideA, sideB]) {
    if (!Number.isInteger(side.gold) || side.gold < 0) {
      throw new EconomyError('INVALID_QUANTITY', 'Trade gold must be a non-negative integer');
    }
    if (side.items.some((item) => !Number.isInteger(item.qty) || item.qty <= 0)) {
      throw new EconomyError('INVALID_QUANTITY', 'Trade item qty must be a positive integer');
    }
  }
}

/** A reward the player already has enough of is skipped; a full bag stops the turn-in so nothing is lost. */
function skipOwnedReward(err: unknown): void {
  if (!(err instanceof EconomyError)) throw err;
  if (err.code === 'BAG_FULL') throw new EconomyError('BAG_FULL', 'Your bag is full. Free a slot, then turn in the quest.');
}

function countUsedSlots(inventory: InventoryEntry[], location: StorageLocation): number {
  return inventory.filter((entry) => {
    if (entry.location !== location || entry.qty <= 0) return false;
    if (location === 'bank' && entry.storageTag === 'ARCHIVE_FREE') return false;
    return true;
  }).length;
}

function cloneCharacter(c: CharacterSnapshot): CharacterSnapshot {
  return structuredClone(c);
}

/**
 * Per-key async FIFO mutex queue. Guarantees deterministic serialization
 * matching PostgreSQL `SELECT ... FOR UPDATE` row locks without blocking the event loop.
 */
class KeyedLockManager {
  private readonly queues = new Map<string, Promise<void>>();

  async withLocks<T>(keys: string[], fn: () => Promise<T>): Promise<T> {
    // Sort + deduplicate lock keys strictly in ascending order to guarantee deadlock freedom.
    const ordered = [...new Set(keys)].sort();
    const releases: Array<() => void> = [];
    for (const key of ordered) {
      const prev = this.queues.get(key) ?? Promise.resolve();
      let releaseCurrent!: () => void;
      const next = new Promise<void>((resolve) => {
        releaseCurrent = resolve;
      });
      this.queues.set(key, prev.then(() => next));
      await prev;
      releases.push(releaseCurrent);
    }
    try {
      return await fn();
    } finally {
      for (const release of releases.reverse()) {
        release();
      }
    }
  }
}

export class InMemoryTransactionalRepository implements GameRepository {
  private readonly locks = new KeyedLockManager();
  private readonly accounts = new Map<string, AccountRecord & { passwordHash: string | null }>();
  private readonly accountsByUsername = new Map<string, string>();
  private readonly characters = new Map<string, CharacterSnapshot>();
  private readonly charByAccount = new Map<string, string>();
  private readonly claimedKeys = new Set<string>();
  public readonly ledger: Array<{ characterId: string; action: string; payload: Record<string, unknown>; idempotencyKey?: string }> = [];
  readonly social: SocialRepository = new InMemorySocial(this.locks, this.characters, this.ledger);

  async createGuestAccount(
    characterName?: string,
    starterSetup?: Partial<CharacterSnapshot>,
  ): Promise<{ account: AccountRecord; character: CharacterSnapshot }> {
    const accountId = crypto.randomUUID();
    const characterId = crypto.randomUUID();
    const suffix = accountId.slice(0, 6).toUpperCase();
    const name = (characterName?.trim() || `Hero_${suffix}`).slice(0, 24);

    const account: AccountRecord & { passwordHash: string | null } = {
      id: accountId,
      username: null,
      email: null,
      passwordHash: null,
      isGuest: true,
      createdAt: new Date(),
      upgradedAt: null,
    };

    const character: CharacterSnapshot = {
      id: characterId,
      accountId,
      name,
      level: starterSetup?.level ?? 1,
      xp: starterSetup?.xp ?? 0,
      gold: starterSetup?.gold ?? 250,
      gems: starterSetup?.gems ?? 50,
      bagCapacity: starterSetup?.bagCapacity ?? 40,
      bankCapacity: starterSetup?.bankCapacity ?? 20,
      activeClassId: starterSetup?.activeClassId ?? 'vanguard',
      currentMapId: starterSetup?.currentMapId ?? 'citadel-hub',
      currentCellId: starterSetup?.currentCellId ?? 'Square',
      appearance: starterSetup?.appearance ?? {
        bodyType: 'A',
        showHelm: true,
        showCape: true,
        showPet: true,
        colors: {
          base: '#b8293d',
          trim: '#e2b548',
          acc: '#3ec6ff',
          hair: '#2a1d17',
          skin: '#f2c7a4',
          eye: '#38bdf8',
        },
      },
      equipped: starterSetup?.equipped ?? {
        weapon: 'weapon_vanguard_greatsword',
        armor: 'armor_vanguard',
        helm: 'helm_vanguard_plumed',
        cape: 'cape_vanguard_royal',
        pet: 'pet_aether_wisp',
      },
      enhancements: starterSetup?.enhancements ?? {
        weapon: { type: 'fighter', level: 1, perk: null },
        class: { type: 'fighter', level: 1, perk: null },
        helm: { type: 'fighter', level: 1, perk: null },
        cape: { type: 'fighter', level: 1, perk: null },
      },
      classes: starterSetup?.classes ?? {
        vanguard: { classPoints: 0, unlocked: true },
        arcanist: { classPoints: 0, unlocked: true },
        shadowblade: { classPoints: 0, unlocked: true },
        luminar: { classPoints: 0, unlocked: true },
      },
      inventory: starterSetup?.inventory ?? [
        { itemId: 'weapon_vanguard_greatsword', location: 'bag', storageTag: 'NORMAL', qty: 1, unique: true, maxStack: 1 },
        { itemId: 'armor_vanguard', location: 'bag', storageTag: 'NORMAL', qty: 1, unique: true, maxStack: 1 },
        { itemId: 'helm_vanguard_plumed', location: 'bag', storageTag: 'NORMAL', qty: 1, unique: true, maxStack: 1 },
        { itemId: 'cape_vanguard_royal', location: 'bag', storageTag: 'NORMAL', qty: 1, unique: true, maxStack: 1 },
        { itemId: 'pet_aether_wisp', location: 'bag', storageTag: 'ARCHIVE_FREE', qty: 1, unique: true, maxStack: 1 },
        { itemId: 'potion_crimson_tonic', location: 'bag', storageTag: 'NORMAL', qty: 5, unique: false, maxStack: 50 },
      ],
      quests: starterSetup?.quests ?? {},
      reputations: starterSetup?.reputations ?? {
        order_of_light: 0,
        shadow_covenant: 0,
        rift_wardens: 0,
      },
    };

    // No await between this check and the insert, so two callers cannot both take a name
    if ([...this.characters.values()].some((c) => c.name.toLowerCase() === name.toLowerCase())) {
      throw new EconomyError('NAME_TAKEN', 'Character name is already taken');
    }
    this.accounts.set(accountId, account);
    this.characters.set(characterId, character);
    this.charByAccount.set(accountId, characterId);
    const { passwordHash: _ignored, ...safeAccount } = account;
    return { account: { ...safeAccount }, character: cloneCharacter(character) };
  }

  async upgradeGuestAccount(accountId: string, username: string, password: string, email?: string): Promise<AccountRecord> {
    const normalized = username.trim().toLowerCase();
    return this.locks.withLocks([`account:${accountId}`, `username:${normalized}`], async () => {
      const account = this.accounts.get(accountId);
      if (!account) throw new EconomyError('ACCOUNT_NOT_FOUND', 'Account does not exist');
      if (!account.isGuest) throw new EconomyError('ALREADY_UPGRADED', 'Account is already registered');
      if (this.accountsByUsername.has(normalized)) {
        throw new EconomyError('USERNAME_TAKEN', `Username "${username}" is already taken`);
      }

      const passwordHash = await hashPassword(password);
      account.username = normalized;
      account.email = email?.trim().toLowerCase() ?? null;
      account.passwordHash = passwordHash;
      account.isGuest = false;
      account.upgradedAt = new Date();
      this.accountsByUsername.set(normalized, accountId);

      const { passwordHash: _ignored, ...safeAccount } = account;
      return { ...safeAccount };
    });
  }

  async authenticateAccount(username: string, password: string): Promise<{ account: AccountRecord; character: CharacterSnapshot }> {
    const normalized = username.trim().toLowerCase();
    const accountId = this.accountsByUsername.get(normalized);
    if (!accountId) throw new EconomyError('INVALID_CREDENTIALS', 'Invalid username or password');
    const account = this.accounts.get(accountId);
    if (!account || !account.passwordHash || !(await verifyPassword(password, account.passwordHash))) {
      throw new EconomyError('INVALID_CREDENTIALS', 'Invalid username or password');
    }
    const charId = this.charByAccount.get(accountId);
    const character = charId ? this.characters.get(charId) : undefined;
    if (!character) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character missing for account');
    const { passwordHash: _ignored, ...safeAccount } = account;
    return { account: { ...safeAccount }, character: cloneCharacter(character) };
  }

  async getAccountById(accountId: string): Promise<AccountRecord | null> {
    const acc = this.accounts.get(accountId);
    if (!acc) return null;
    const { passwordHash: _ignored, ...safe } = acc;
    return { ...safe };
  }

  async loadCharacterByAccountId(accountId: string): Promise<CharacterSnapshot | null> {
    const charId = this.charByAccount.get(accountId);
    if (!charId) return null;
    return this.loadCharacter(charId);
  }

  async loadCharacter(characterId: string): Promise<CharacterSnapshot | null> {
    const c = this.characters.get(characterId);
    return c ? cloneCharacter(c) : null;
  }

  async saveCharacterProgress(
    characterId: string,
    patch: CharacterProgressPatch,
  ): Promise<void> {
    await this.locks.withLocks([`char:${characterId}`], async () => {
      const c = this.characters.get(characterId);
      if (!c) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
      this.applyProgressUnlocked(c, patch);
    });
  }

  private applyProgressUnlocked(c: CharacterSnapshot, patch: CharacterProgressPatch): void {
    if (patch.level !== undefined) c.level = patch.level;
    if (patch.xp !== undefined) c.xp = patch.xp;
    if (patch.activeClassId !== undefined) c.activeClassId = patch.activeClassId;
    if (patch.currentMapId !== undefined) c.currentMapId = patch.currentMapId;
    if (patch.currentCellId !== undefined) c.currentCellId = patch.currentCellId;
    if (patch.appearance !== undefined) c.appearance = structuredClone(patch.appearance);
    if (patch.equipped !== undefined) c.equipped = structuredClone(patch.equipped);
    if (patch.enhancements !== undefined) c.enhancements = structuredClone(patch.enhancements);
    if (patch.classes !== undefined) c.classes = structuredClone(patch.classes);
    if (patch.quests !== undefined) c.quests = structuredClone(patch.quests);
    if (patch.reputations !== undefined) c.reputations = structuredClone(patch.reputations);
  }

  async grantCurrency(
    characterId: string,
    delta: { gold?: number; gems?: number },
    reason: string,
    idempotencyKey?: string,
  ): Promise<{ gold: number; gems: number }> {
    const addGold = Math.max(0, Math.floor(delta.gold ?? 0));
    const addGems = Math.max(0, Math.floor(delta.gems ?? 0));
    return this.locks.withLocks([`char:${characterId}`], async () => {
      const c = this.characters.get(characterId);
      if (!c) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
      if (idempotencyKey && this.claimedKeys.has(idempotencyKey)) {
        return { gold: c.gold, gems: c.gems };
      }
      c.gold += addGold;
      c.gems += addGems;
      if (idempotencyKey) this.claimedKeys.add(idempotencyKey);
      this.ledger.push({ characterId, action: `grant:${reason}`, payload: { addGold, addGems }, idempotencyKey });
      return { gold: c.gold, gems: c.gems };
    });
  }

  async spendCurrency(
    characterId: string,
    cost: { gold?: number; gems?: number },
    reason: string,
  ): Promise<{ gold: number; gems: number }> {
    const goldCost = Math.floor(cost.gold ?? 0);
    const gemCost = Math.floor(cost.gems ?? 0);
    if (goldCost < 0 || gemCost < 0) throw new EconomyError('INVALID_QUANTITY', 'Cost cannot be negative');

    return this.locks.withLocks([`char:${characterId}`], async () => {
      // Yield microtask to surface real async interleaving during concurrent tests
      await Promise.resolve();
      const c = this.characters.get(characterId);
      if (!c) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
      if (c.gold < goldCost || c.gems < gemCost) {
        throw new EconomyError('INSUFFICIENT_FUNDS', 'Not enough gold or gems');
      }
      c.gold -= goldCost;
      c.gems -= gemCost;
      this.ledger.push({ characterId, action: `spend:${reason}`, payload: { goldCost, gemCost } });
      return { gold: c.gold, gems: c.gems };
    });
  }

  private addItemUnlocked(c: CharacterSnapshot, spec: ItemSpec, qty: number, location: StorageLocation): number {
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new EconomyError('INVALID_QUANTITY', 'Quantity must be a positive integer');
    }
    const ownedAnywhere = c.inventory.some((i) => i.itemId === spec.itemId && i.qty > 0);
    if (spec.unique && ownedAnywhere) {
      throw new EconomyError('DUPLICATE_UNIQUE_ITEM', `Already own unique item ${spec.itemId}`);
    }

    const existing = c.inventory.find((i) => i.itemId === spec.itemId && i.location === location);
    if (existing) {
      const space = spec.maxStack - existing.qty;
      if (space <= 0) throw new EconomyError('MAX_STACK_EXCEEDED', `Stack full for ${spec.itemId}`);
      const added = Math.min(qty, space);
      existing.qty += added;
      return added;
    }

    const usedSlots = countUsedSlots(c.inventory, location);
    const capacity = location === 'bag' ? c.bagCapacity : c.bankCapacity;
    const consumesSlot = !(location === 'bank' && spec.storageTag === 'ARCHIVE_FREE');
    if (consumesSlot && usedSlots >= capacity) {
      throw new EconomyError(location === 'bag' ? 'BAG_FULL' : 'BANK_FULL', `${location} capacity reached`);
    }

    const added = Math.min(qty, spec.maxStack);
    c.inventory.push({
      itemId: spec.itemId,
      location,
      storageTag: spec.storageTag,
      qty: added,
      unique: spec.unique,
      maxStack: spec.maxStack,
    });
    return added;
  }

  private takeFromBagUnlocked(c: CharacterSnapshot, itemId: string, qty: number): number {
    const entry = c.inventory.find((i) => i.itemId === itemId && i.location === 'bag');
    if (!entry || entry.qty < qty) throw new EconomyError('INSUFFICIENT_ITEMS', `Not enough ${itemId}`);
    entry.qty -= qty;
    c.inventory = c.inventory.filter((i) => i.qty > 0);
    return entry.qty;
  }

  async consumeItem(characterId: string, itemId: string, qty: number): Promise<number> {
    if (!Number.isInteger(qty) || qty <= 0) throw new EconomyError('INVALID_QUANTITY', 'Qty must be a positive integer');
    return this.locks.withLocks([`char:${characterId}`], async () => {
      await Promise.resolve();
      const c = this.characters.get(characterId);
      if (!c) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
      return this.takeFromBagUnlocked(c, itemId, qty);
    });
  }

  async acceptDrop(input: DropClaimInput): Promise<{ status: 'accepted' | 'duplicate_ignored'; qtyAdded: number }> {
    const key = `drop:${input.characterId}:${input.dropId}`;
    return this.locks.withLocks([`char:${input.characterId}`], async () => {
      await Promise.resolve();
      if (this.claimedKeys.has(key)) {
        return { status: 'duplicate_ignored', qtyAdded: 0 };
      }
      const c = this.characters.get(input.characterId);
      if (!c) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');

      const added = this.addItemUnlocked(c, input.spec, input.qty, 'bag');
      this.claimedKeys.add(key);
      this.ledger.push({
        characterId: input.characterId,
        action: 'drop_accept',
        payload: { dropId: input.dropId, itemId: input.spec.itemId, added },
        idempotencyKey: key,
      });
      return { status: 'accepted', qtyAdded: added };
    });
  }

  async completeQuest(input: QuestCompletionInput): Promise<{ status: 'completed' | 'duplicate_ignored'; gold: number; gems: number }> {
    const key = `quest:${input.characterId}:${input.questId}:${input.completion}`;
    return this.locks.withLocks([`char:${input.characterId}`], async () => {
      await Promise.resolve();
      const c = this.characters.get(input.characterId);
      if (!c) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
      if (this.claimedKeys.has(key)) return { status: 'duplicate_ignored', gold: c.gold, gems: c.gems };

      const inventoryBefore = structuredClone(c.inventory);
      try {
        for (const spec of input.items) {
          try {
            this.addItemUnlocked(c, spec, 1, 'bag');
          } catch (err) {
            skipOwnedReward(err);
          }
        }
      } catch (err) {
        c.inventory = inventoryBefore;
        throw err;
      }
      this.claimedKeys.add(key);
      c.gold += input.gold;
      c.gems += input.gems;
      this.applyProgressUnlocked(c, input.progress);
      this.ledger.push({
        characterId: input.characterId,
        action: `quest:${input.questId}`,
        payload: { gold: input.gold, gems: input.gems, itemIds: input.items.map((i) => i.itemId) },
        idempotencyKey: key,
      });
      return { status: 'completed', gold: c.gold, gems: c.gems };
    });
  }

  async transferBankItem(
    characterId: string,
    itemId: string,
    direction: 'to_bank' | 'to_bag',
    qty: number,
  ): Promise<{ bagQty: number; bankQty: number }> {
    if (!Number.isInteger(qty) || qty <= 0) {
      throw new EconomyError('INVALID_QUANTITY', 'Transfer qty must be positive integer');
    }

    return this.locks.withLocks([`char:${characterId}`], async () => {
      await Promise.resolve();
      const c = this.characters.get(characterId);
      if (!c) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');

      const fromLoc: StorageLocation = direction === 'to_bank' ? 'bag' : 'bank';
      const toLoc: StorageLocation = direction === 'to_bank' ? 'bank' : 'bag';
      const source = c.inventory.find((i) => i.itemId === itemId && i.location === fromLoc && i.qty > 0);
      if (!source || source.qty < qty) {
        throw new EconomyError('INSUFFICIENT_ITEMS', `Insufficient ${itemId} in ${fromLoc}`);
      }

      const dest = c.inventory.find((i) => i.itemId === itemId && i.location === toLoc);
      if (dest) {
        if (dest.qty + qty > source.maxStack) {
          throw new EconomyError('MAX_STACK_EXCEEDED', `Destination stack limit exceeded for ${itemId}`);
        }
      } else {
        const usedDest = countUsedSlots(c.inventory, toLoc);
        const capDest = toLoc === 'bag' ? c.bagCapacity : c.bankCapacity;
        const consumesSlot = !(toLoc === 'bank' && source.storageTag === 'ARCHIVE_FREE');
        if (consumesSlot && usedDest >= capDest) {
          throw new EconomyError(toLoc === 'bag' ? 'BAG_FULL' : 'BANK_FULL', `${toLoc} is full`);
        }
      }

      // Mutate atomically only after ALL checks pass
      source.qty -= qty;
      if (dest) {
        dest.qty += qty;
      } else {
        c.inventory.push({
          itemId: source.itemId,
          location: toLoc,
          storageTag: source.storageTag,
          qty,
          unique: source.unique,
          maxStack: source.maxStack,
        });
      }
      c.inventory = c.inventory.filter((i) => i.qty > 0);

      const bagQty = c.inventory.find((i) => i.itemId === itemId && i.location === 'bag')?.qty ?? 0;
      const bankQty = c.inventory.find((i) => i.itemId === itemId && i.location === 'bank')?.qty ?? 0;
      this.ledger.push({ characterId, action: `bank_${direction}`, payload: { itemId, qty, bagQty, bankQty } });
      return { bagQty, bankQty };
    });
  }

  async mergeCraft(input: MergeCraftInput): Promise<{ gold: number; outputQty: number }> {
    const outQty = input.outputQty ?? 1;
    return this.locks.withLocks([`char:${input.characterId}`], async () => {
      await Promise.resolve();
      const c = this.characters.get(input.characterId);
      if (!c) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');

      if (c.gold < input.goldCost) {
        throw new EconomyError('INSUFFICIENT_FUNDS', 'Not enough gold for merge craft');
      }
      for (const req of input.ingredients) {
        const have = c.inventory.find((i) => i.itemId === req.itemId && i.location === 'bag')?.qty ?? 0;
        if (have < req.qty) {
          throw new EconomyError('INSUFFICIENT_ITEMS', `Missing ingredient ${req.itemId} (${have}/${req.qty})`);
        }
      }
      // Verify output unique & capacity constraints BEFORE deducting anything (all-or-nothing rollback safety)
      if (input.output.unique && c.inventory.some((i) => i.itemId === input.output.itemId && i.qty > 0)) {
        throw new EconomyError('DUPLICATE_UNIQUE_ITEM', `Already own ${input.output.itemId}`);
      }

      // Simulate post-deduction inventory before mutating live character
      const snapshot = cloneCharacter(c);
      snapshot.gold -= input.goldCost;
      for (const req of input.ingredients) {
        const slot = snapshot.inventory.find((i) => i.itemId === req.itemId && i.location === 'bag')!;
        slot.qty -= req.qty;
      }
      snapshot.inventory = snapshot.inventory.filter((i) => i.qty > 0);
      const added = this.addItemUnlocked(snapshot, input.output, outQty, 'bag');

      // Commit atomically
      this.characters.set(input.characterId, snapshot);
      this.ledger.push({ characterId: input.characterId, action: 'merge_craft', payload: { recipeId: input.recipeId, added } });
      return { gold: snapshot.gold, outputQty: added };
    });
  }

  async tradeItems(sideA: TradeSide, sideB: TradeSide): Promise<void> {
    assertValidTrade(sideA, sideB);

    // Deterministic sorted lock order prevents deadlocks even when A->B and B->A execute concurrently
    await this.locks.withLocks([`char:${sideA.characterId}`, `char:${sideB.characterId}`], async () => {
      await Promise.resolve();
      const origA = this.characters.get(sideA.characterId);
      const origB = this.characters.get(sideB.characterId);
      if (!origA || !origB) throw new EconomyError('CHARACTER_NOT_FOUND', 'Trade participant not found');

      const draftA = cloneCharacter(origA);
      const draftB = cloneCharacter(origB);

      const applyOutbound = (from: CharacterSnapshot, side: TradeSide) => {
        if (from.gold < side.gold) throw new EconomyError('INSUFFICIENT_FUNDS', 'Insufficient gold for trade');
        from.gold -= side.gold;
        for (const item of side.items) this.takeFromBagUnlocked(from, item.spec.itemId, item.qty);
      };
      const applyInbound = (to: CharacterSnapshot, side: TradeSide) => {
        to.gold += side.gold;
        for (const item of side.items) {
          if (this.addItemUnlocked(to, item.spec, item.qty, 'bag') < item.qty) {
            throw new EconomyError('MAX_STACK_EXCEEDED', `Stack full for ${item.spec.itemId}`);
          }
        }
      };

      // Step 1: Deduct outbound from both drafts
      applyOutbound(draftA, sideA);
      applyOutbound(draftB, sideB);

      // Step 2: Credit inbound to both drafts (throws if unique conflict, bag or stack full -> nothing committed)
      applyInbound(draftA, sideB);
      applyInbound(draftB, sideA);

      // Step 3: Commit atomically
      this.characters.set(sideA.characterId, draftA);
      this.characters.set(sideB.characterId, draftB);
      this.ledger.push({
        characterId: sideA.characterId,
        action: 'trade',
        payload: { partner: sideB.characterId, sentGold: sideA.gold, receivedGold: sideB.gold },
      });
    });
  }
}

/** Turns a unique-index violation into an error the player can act on; anything else passes through. */
export function toTakenError(err: unknown): unknown {
  const cause = (err as { cause?: { code?: string; constraint?: string } } | null)?.cause;
  if (cause?.code !== '23505') return err;
  if (cause.constraint?.includes('username')) return new EconomyError('USERNAME_TAKEN', 'Username is already taken');
  if (cause.constraint?.includes('email')) return new EconomyError('EMAIL_TAKEN', 'Email is already in use');
  if (cause.constraint?.includes('characters_name')) return new EconomyError('NAME_TAKEN', 'Character name is already taken');
  if (cause.constraint?.includes('guilds_name')) return new EconomyError('GUILD_NAME_TAKEN', 'That guild name is taken');
  if (cause.constraint?.includes('guilds_tag')) return new EconomyError('GUILD_TAG_TAKEN', 'That guild tag is taken');
  if (cause.constraint?.includes('guild_members')) return new EconomyError('ALREADY_IN_GUILD', 'Already in a guild');
  return err;
}

type PgTransaction = Parameters<Parameters<ReturnType<typeof drizzle<typeof schema>>['transaction']>[0]>[0];

/**
 * Production PostgreSQL repository powered by Drizzle ORM + row-level `FOR UPDATE` locks.
 */
export class DrizzlePgRepository implements GameRepository {
  private readonly pool: Pool;
  private readonly db: ReturnType<typeof drizzle<typeof schema>>;
  readonly social: SocialRepository;

  constructor(connectionString: string) {
    this.pool = new Pool({ connectionString });
    this.db = drizzle(this.pool, { schema });
    this.social = new PgSocial(this.db);
  }

  async ensureSchema(): Promise<void> {
    await this.pool.query(`
      -- One transaction for the whole script: two processes creating the same table at once would collide
      SELECT pg_advisory_xact_lock(727401);
      CREATE TABLE IF NOT EXISTS accounts (
        id uuid PRIMARY KEY,
        username varchar(32) UNIQUE,
        email varchar(128) UNIQUE,
        password_hash text,
        is_guest boolean NOT NULL DEFAULT true,
        created_at timestamptz NOT NULL DEFAULT now(),
        upgraded_at timestamptz
      );
      CREATE TABLE IF NOT EXISTS characters (
        id uuid PRIMARY KEY,
        account_id uuid NOT NULL REFERENCES accounts(id) ON DELETE CASCADE,
        name varchar(24) NOT NULL UNIQUE,
        level integer NOT NULL DEFAULT 1,
        xp integer NOT NULL DEFAULT 0,
        gold integer NOT NULL DEFAULT 250 CHECK (gold >= 0),
        gems integer NOT NULL DEFAULT 50 CHECK (gems >= 0),
        bag_capacity integer NOT NULL DEFAULT 40,
        bank_capacity integer NOT NULL DEFAULT 20,
        active_class_id varchar(32) NOT NULL DEFAULT 'vanguard',
        current_map_id varchar(32) NOT NULL DEFAULT 'citadel-hub',
        current_cell_id varchar(32) NOT NULL DEFAULT 'Square',
        appearance_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        equipped_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        enhancements_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS character_classes (
        character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        class_id varchar(32) NOT NULL,
        class_points integer NOT NULL DEFAULT 0,
        unlocked boolean NOT NULL DEFAULT true,
        PRIMARY KEY (character_id, class_id)
      );
      CREATE TABLE IF NOT EXISTS inventory_items (
        id uuid PRIMARY KEY,
        character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        item_id varchar(64) NOT NULL,
        location varchar(8) NOT NULL DEFAULT 'bag',
        storage_tag varchar(16) NOT NULL DEFAULT 'NORMAL',
        qty integer NOT NULL DEFAULT 1 CHECK (qty > 0),
        unique_item boolean NOT NULL DEFAULT false,
        max_stack integer NOT NULL DEFAULT 1,
        updated_at timestamptz NOT NULL DEFAULT now(),
        UNIQUE (character_id, item_id, location)
      );
      CREATE TABLE IF NOT EXISTS character_quests (
        character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        quest_id varchar(64) NOT NULL,
        status varchar(16) NOT NULL DEFAULT 'active',
        progress_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        completed_count integer NOT NULL DEFAULT 0,
        last_completed_at bigint,
        PRIMARY KEY (character_id, quest_id)
      );
      ALTER TABLE character_quests ADD COLUMN IF NOT EXISTS last_completed_at bigint;
      CREATE TABLE IF NOT EXISTS character_reputations (
        character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        faction_id varchar(32) NOT NULL,
        points integer NOT NULL DEFAULT 0,
        PRIMARY KEY (character_id, faction_id)
      );
      CREATE TABLE IF NOT EXISTS economy_ledger (
        id uuid PRIMARY KEY,
        idempotency_key varchar(96) UNIQUE,
        character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        action text NOT NULL,
        payload_json jsonb NOT NULL DEFAULT '{}'::jsonb,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      -- Databases created before this column was widened reject purchases of items with long ids
      ALTER TABLE economy_ledger ALTER COLUMN action TYPE text;
      CREATE TABLE IF NOT EXISTS guilds (
        id uuid PRIMARY KEY,
        name varchar(32) NOT NULL,
        tag varchar(6) NOT NULL,
        leader_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now()
      );
      CREATE TABLE IF NOT EXISTS guild_members (
        guild_id uuid NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
        character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        role varchar(16) NOT NULL DEFAULT 'member',
        joined_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (guild_id, character_id)
      );
      CREATE TABLE IF NOT EXISTS guild_invites (
        guild_id uuid NOT NULL REFERENCES guilds(id) ON DELETE CASCADE,
        character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        invited_by uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (guild_id, character_id)
      );
      CREATE TABLE IF NOT EXISTS friendships (
        character_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        friend_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (character_id, friend_id)
      );
      CREATE TABLE IF NOT EXISTS friend_requests (
        from_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        to_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (from_id, to_id)
      );
      CREATE TABLE IF NOT EXISTS blocks (
        blocker_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        blocked_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        created_at timestamptz NOT NULL DEFAULT now(),
        PRIMARY KEY (blocker_id, blocked_id)
      );
      CREATE TABLE IF NOT EXISTS player_reports (
        id uuid PRIMARY KEY,
        reporter_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        reported_id uuid NOT NULL REFERENCES characters(id) ON DELETE CASCADE,
        reported_name varchar(24) NOT NULL,
        reason varchar(32) NOT NULL,
        note text NOT NULL DEFAULT '',
        evidence jsonb NOT NULL DEFAULT '[]',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      -- Indexes rather than column constraints, so that tables which already exist get them too
      CREATE UNIQUE INDEX IF NOT EXISTS guilds_name_lower_uq ON guilds (lower(name));
      CREATE UNIQUE INDEX IF NOT EXISTS guilds_tag_upper_uq ON guilds (upper(tag));
      CREATE UNIQUE INDEX IF NOT EXISTS guild_members_character_uq ON guild_members (character_id);
      DROP INDEX IF EXISTS characters_name_lower_idx;
      -- Older databases can hold names that differ only in case: the oldest account keeps the name, or the index below cannot be built
      WITH ranked AS (
        SELECT c.id, c.name AS old_name, row_number() OVER (PARTITION BY lower(c.name) ORDER BY a.created_at, c.id) AS position
        FROM characters c JOIN accounts a ON a.id = c.account_id
      ), renamed AS (
        UPDATE characters c SET name = left(r.old_name, 15) || '_' || left(gen_random_uuid()::text, 8), updated_at = now()
        FROM ranked r WHERE c.id = r.id AND r.position > 1
        RETURNING c.id, r.old_name, c.name AS new_name
      )
      INSERT INTO economy_ledger (id, character_id, action, payload_json)
      SELECT gen_random_uuid(), id, 'character_renamed', jsonb_build_object('oldName', old_name, 'newName', new_name) FROM renamed;
      CREATE UNIQUE INDEX IF NOT EXISTS characters_name_lower_uq ON characters (lower(name));
      CREATE INDEX IF NOT EXISTS guilds_leader_idx ON guilds (leader_id);
      CREATE INDEX IF NOT EXISTS guild_invites_character_idx ON guild_invites (character_id);
      CREATE INDEX IF NOT EXISTS friendships_friend_idx ON friendships (friend_id);
      CREATE INDEX IF NOT EXISTS friend_requests_to_idx ON friend_requests (to_id);
      CREATE INDEX IF NOT EXISTS blocks_blocked_idx ON blocks (blocked_id);
      CREATE INDEX IF NOT EXISTS player_reports_created_idx ON player_reports (created_at);
      CREATE INDEX IF NOT EXISTS player_reports_reporter_idx ON player_reports (reporter_id, created_at);
      CREATE INDEX IF NOT EXISTS player_reports_reported_idx ON player_reports (reported_id);
    `);
  }

  async createGuestAccount(
    characterName?: string,
    starterSetup?: Partial<CharacterSnapshot>,
  ): Promise<{ account: AccountRecord; character: CharacterSnapshot }> {
    const fallback = new InMemoryTransactionalRepository();
    const seed = await fallback.createGuestAccount(characterName, starterSetup);

    await this.db.transaction(async (tx) => {
      await tx.insert(schema.accounts).values({
        id: seed.account.id,
        username: null,
        email: null,
        passwordHash: null,
        isGuest: true,
      });
      await tx.insert(schema.characters).values({
        id: seed.character.id,
        accountId: seed.account.id,
        name: seed.character.name,
        level: seed.character.level,
        xp: seed.character.xp,
        gold: seed.character.gold,
        gems: seed.character.gems,
        bagCapacity: seed.character.bagCapacity,
        bankCapacity: seed.character.bankCapacity,
        activeClassId: seed.character.activeClassId,
        currentMapId: seed.character.currentMapId,
        currentCellId: seed.character.currentCellId,
        appearanceJson: seed.character.appearance,
        equippedJson: seed.character.equipped,
        enhancementsJson: seed.character.enhancements,
      });
      for (const [classId, data] of Object.entries(seed.character.classes)) {
        await tx.insert(schema.characterClasses).values({
          characterId: seed.character.id,
          classId,
          classPoints: data.classPoints,
          unlocked: data.unlocked,
        });
      }
      for (const item of seed.character.inventory) {
        await tx.insert(schema.inventoryItems).values({
          id: crypto.randomUUID(),
          characterId: seed.character.id,
          itemId: item.itemId,
          location: item.location,
          storageTag: item.storageTag,
          qty: item.qty,
          uniqueItem: item.unique,
          maxStack: item.maxStack,
        });
      }
      for (const [factionId, points] of Object.entries(seed.character.reputations)) {
        await tx.insert(schema.characterReputations).values({
          characterId: seed.character.id,
          factionId,
          points,
        });
      }
    }).catch((err: unknown) => {
      throw toTakenError(err);
    });
    return seed;
  }

  async upgradeGuestAccount(accountId: string, username: string, password: string, email?: string): Promise<AccountRecord> {
    const normalized = username.trim().toLowerCase();
    // Hashed first so that the slow part does not hold a connection and a row lock
    const passwordHash = await hashPassword(password);
    return this.db.transaction(async (tx) => {
      const [acc] = await tx.select().from(schema.accounts).where(eq(schema.accounts.id, accountId)).for('update');
      if (!acc) throw new EconomyError('ACCOUNT_NOT_FOUND', 'Account not found');
      if (!acc.isGuest) throw new EconomyError('ALREADY_UPGRADED', 'Already registered');

      const existing = await tx.select().from(schema.accounts).where(eq(schema.accounts.username, normalized));
      if (existing.length > 0) throw new EconomyError('USERNAME_TAKEN', 'Username taken');

      const now = new Date();
      await tx
        .update(schema.accounts)
        .set({
          username: normalized,
          email: email?.trim().toLowerCase() ?? null,
          passwordHash,
          isGuest: false,
          upgradedAt: now,
        })
        .where(eq(schema.accounts.id, accountId));

      return { id: acc.id, username: normalized, email: email?.trim().toLowerCase() ?? null, isGuest: false, createdAt: acc.createdAt, upgradedAt: now };
    }).catch((err: unknown) => {
      throw toTakenError(err);
    });
  }

  async authenticateAccount(username: string, password: string): Promise<{ account: AccountRecord; character: CharacterSnapshot }> {
    const normalized = username.trim().toLowerCase();
    const [acc] = await this.db.select().from(schema.accounts).where(eq(schema.accounts.username, normalized));
    if (!acc || !acc.passwordHash || !(await verifyPassword(password, acc.passwordHash))) {
      throw new EconomyError('INVALID_CREDENTIALS', 'Invalid username or password');
    }
    const char = await this.loadCharacterByAccountId(acc.id);
    if (!char) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
    return {
      account: { id: acc.id, username: acc.username, email: acc.email, isGuest: acc.isGuest, createdAt: acc.createdAt, upgradedAt: acc.upgradedAt },
      character: char,
    };
  }

  async getAccountById(accountId: string): Promise<AccountRecord | null> {
    const [acc] = await this.db.select().from(schema.accounts).where(eq(schema.accounts.id, accountId));
    if (!acc) return null;
    return { id: acc.id, username: acc.username, email: acc.email, isGuest: acc.isGuest, createdAt: acc.createdAt, upgradedAt: acc.upgradedAt };
  }

  async loadCharacterByAccountId(accountId: string): Promise<CharacterSnapshot | null> {
    const [row] = await this.db.select().from(schema.characters).where(eq(schema.characters.accountId, accountId));
    return row ? this.loadCharacter(row.id) : null;
  }

  async loadCharacter(characterId: string): Promise<CharacterSnapshot | null> {
    const [row] = await this.db.select().from(schema.characters).where(eq(schema.characters.id, characterId));
    if (!row) return null;

    const [clsRows, invRows, qRows, repRows] = await Promise.all([
      this.db.select().from(schema.characterClasses).where(eq(schema.characterClasses.characterId, characterId)),
      this.db.select().from(schema.inventoryItems).where(eq(schema.inventoryItems.characterId, characterId)),
      this.db.select().from(schema.characterQuests).where(eq(schema.characterQuests.characterId, characterId)),
      this.db.select().from(schema.characterReputations).where(eq(schema.characterReputations.characterId, characterId)),
    ]);

    const classes: CharacterSnapshot['classes'] = {};
    for (const c of clsRows) classes[c.classId] = { classPoints: c.classPoints, unlocked: c.unlocked };
    const quests: CharacterSnapshot['quests'] = {};
    for (const q of qRows) {
      quests[q.questId] = {
        status: q.status as 'active' | 'completed',
        progress: q.progressJson,
        completedCount: q.completedCount,
        ...(q.lastCompletedAt !== null && { lastCompletedAt: q.lastCompletedAt }),
      };
    }
    const reputations: Record<string, number> = {};
    for (const r of repRows) reputations[r.factionId] = r.points;

    return {
      id: row.id,
      accountId: row.accountId,
      name: row.name,
      level: row.level,
      xp: row.xp,
      gold: row.gold,
      gems: row.gems,
      bagCapacity: row.bagCapacity,
      bankCapacity: row.bankCapacity,
      activeClassId: row.activeClassId,
      currentMapId: row.currentMapId,
      currentCellId: row.currentCellId,
      appearance: row.appearanceJson,
      equipped: row.equippedJson,
      enhancements: row.enhancementsJson,
      classes,
      inventory: invRows.map((i) => ({
        itemId: i.itemId,
        location: i.location as StorageLocation,
        storageTag: i.storageTag as StorageTag,
        qty: i.qty,
        unique: i.uniqueItem,
        maxStack: i.maxStack,
      })),
      quests,
      reputations,
    };
  }

  async saveCharacterProgress(
    characterId: string,
    patch: CharacterProgressPatch,
  ): Promise<void> {
    await this.db.transaction((tx) => this.writeProgress(tx, characterId, patch));
  }

  private async writeProgress(tx: PgTransaction, characterId: string, patch: CharacterProgressPatch): Promise<void> {
    const updates: Record<string, unknown> = { updatedAt: new Date() };
    if (patch.level !== undefined) updates.level = patch.level;
    if (patch.xp !== undefined) updates.xp = patch.xp;
    if (patch.activeClassId !== undefined) updates.activeClassId = patch.activeClassId;
    if (patch.currentMapId !== undefined) updates.currentMapId = patch.currentMapId;
    if (patch.currentCellId !== undefined) updates.currentCellId = patch.currentCellId;
    if (patch.appearance !== undefined) updates.appearanceJson = patch.appearance;
    if (patch.equipped !== undefined) updates.equippedJson = patch.equipped;
    if (patch.enhancements !== undefined) updates.enhancementsJson = patch.enhancements;
    await tx.update(schema.characters).set(updates).where(eq(schema.characters.id, characterId));

    if (patch.classes) {
      for (const [classId, data] of Object.entries(patch.classes)) {
        await tx
          .insert(schema.characterClasses)
          .values({ characterId, classId, classPoints: data.classPoints, unlocked: data.unlocked })
          .onConflictDoUpdate({
            target: [schema.characterClasses.characterId, schema.characterClasses.classId],
            set: { classPoints: data.classPoints, unlocked: data.unlocked },
          });
      }
    }
    if (patch.quests) {
      // A quest missing from the patch was abandoned
      await tx
        .delete(schema.characterQuests)
        .where(and(eq(schema.characterQuests.characterId, characterId), notInArray(schema.characterQuests.questId, Object.keys(patch.quests))));
      for (const [questId, q] of Object.entries(patch.quests)) {
        const row = { status: q.status, progressJson: q.progress, completedCount: q.completedCount, lastCompletedAt: q.lastCompletedAt ?? null };
        await tx
          .insert(schema.characterQuests)
          .values({ characterId, questId, ...row })
          .onConflictDoUpdate({
            target: [schema.characterQuests.characterId, schema.characterQuests.questId],
            set: row,
          });
      }
    }
    if (patch.reputations) {
      for (const [factionId, points] of Object.entries(patch.reputations)) {
        await tx
          .insert(schema.characterReputations)
          .values({ characterId, factionId, points })
          .onConflictDoUpdate({
            target: [schema.characterReputations.characterId, schema.characterReputations.factionId],
            set: { points },
          });
      }
    }
  }

  async grantCurrency(characterId: string, delta: { gold?: number; gems?: number }, reason: string, idempotencyKey?: string): Promise<{ gold: number; gems: number }> {
    const addGold = Math.max(0, Math.floor(delta.gold ?? 0));
    const addGems = Math.max(0, Math.floor(delta.gems ?? 0));
    return this.db.transaction(async (tx) => {
      const [char] = await tx.select().from(schema.characters).where(eq(schema.characters.id, characterId)).for('update');
      if (!char) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
      if (idempotencyKey) {
        const inserted = await tx
          .insert(schema.economyLedger)
          .values({ id: crypto.randomUUID(), idempotencyKey, characterId, action: `grant:${reason}`, payloadJson: { addGold, addGems } })
          .onConflictDoNothing()
          .returning({ id: schema.economyLedger.id });
        if (inserted.length === 0) return { gold: char.gold, gems: char.gems };
      }
      const nextGold = char.gold + addGold;
      const nextGems = char.gems + addGems;
      await tx.update(schema.characters).set({ gold: nextGold, gems: nextGems, updatedAt: new Date() }).where(eq(schema.characters.id, characterId));
      return { gold: nextGold, gems: nextGems };
    });
  }

  async spendCurrency(characterId: string, cost: { gold?: number; gems?: number }, reason: string): Promise<{ gold: number; gems: number }> {
    const goldCost = Math.floor(cost.gold ?? 0);
    const gemCost = Math.floor(cost.gems ?? 0);
    if (goldCost < 0 || gemCost < 0) throw new EconomyError('INVALID_QUANTITY', 'Negative cost');
    return this.db.transaction(async (tx) => {
      const [char] = await tx.select().from(schema.characters).where(eq(schema.characters.id, characterId)).for('update');
      if (!char) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
      if (char.gold < goldCost || char.gems < gemCost) throw new EconomyError('INSUFFICIENT_FUNDS', 'Insufficient gold or gems');
      const nextGold = char.gold - goldCost;
      const nextGems = char.gems - gemCost;
      await tx.update(schema.characters).set({ gold: nextGold, gems: nextGems, updatedAt: new Date() }).where(eq(schema.characters.id, characterId));
      await tx.insert(schema.economyLedger).values({
        id: crypto.randomUUID(),
        characterId,
        action: `spend:${reason}`,
        payloadJson: { goldCost, gemCost },
      });
      return { gold: nextGold, gems: nextGems };
    });
  }

  /** Throws an EconomyError before writing anything when the item does not fit. */
  private async addToBag(tx: PgTransaction, char: typeof schema.characters.$inferSelect, spec: ItemSpec, qty: number): Promise<number> {
    const items = await tx.select().from(schema.inventoryItems).where(eq(schema.inventoryItems.characterId, char.id)).for('update');
    if (spec.unique && items.some((i) => i.itemId === spec.itemId && i.qty > 0)) {
      throw new EconomyError('DUPLICATE_UNIQUE_ITEM', 'Unique item already owned');
    }
    const existing = items.find((i) => i.itemId === spec.itemId && i.location === 'bag');
    if (existing) {
      const added = Math.min(qty, spec.maxStack - existing.qty);
      if (added <= 0) throw new EconomyError('MAX_STACK_EXCEEDED', 'Stack full');
      await tx.update(schema.inventoryItems).set({ qty: existing.qty + added, updatedAt: new Date() }).where(eq(schema.inventoryItems.id, existing.id));
      return added;
    }
    const bagCount = items.filter((i) => i.location === 'bag' && i.qty > 0).length;
    if (bagCount >= char.bagCapacity) throw new EconomyError('BAG_FULL', 'Bag full');
    const added = Math.min(qty, spec.maxStack);
    await tx.insert(schema.inventoryItems).values({
      id: crypto.randomUUID(),
      characterId: char.id,
      itemId: spec.itemId,
      location: 'bag',
      storageTag: spec.storageTag,
      qty: added,
      uniqueItem: spec.unique,
      maxStack: spec.maxStack,
    });
    return added;
  }

  /** Reads the row again on every call, so an item listed twice is counted twice. */
  private async takeFromBag(tx: PgTransaction, characterId: string, itemId: string, qty: number): Promise<number> {
    const [row] = await tx
      .select()
      .from(schema.inventoryItems)
      .where(and(eq(schema.inventoryItems.characterId, characterId), eq(schema.inventoryItems.itemId, itemId), eq(schema.inventoryItems.location, 'bag')))
      .for('update');
    if (!row || row.qty < qty) throw new EconomyError('INSUFFICIENT_ITEMS', `Not enough ${itemId}`);
    const left = row.qty - qty;
    if (left === 0) await tx.delete(schema.inventoryItems).where(eq(schema.inventoryItems.id, row.id));
    else await tx.update(schema.inventoryItems).set({ qty: left, updatedAt: new Date() }).where(eq(schema.inventoryItems.id, row.id));
    return left;
  }

  async consumeItem(characterId: string, itemId: string, qty: number): Promise<number> {
    if (!Number.isInteger(qty) || qty <= 0) throw new EconomyError('INVALID_QUANTITY', 'Qty must be a positive integer');
    return this.db.transaction(async (tx) => {
      // Every inventory change locks the character row first
      const [char] = await tx.select().from(schema.characters).where(eq(schema.characters.id, characterId)).for('update');
      if (!char) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
      return this.takeFromBag(tx, characterId, itemId, qty);
    });
  }

  async acceptDrop(input: DropClaimInput): Promise<{ status: 'accepted' | 'duplicate_ignored'; qtyAdded: number }> {
    const key = `drop:${input.characterId}:${input.dropId}`;
    return this.db.transaction(async (tx) => {
      const [char] = await tx.select().from(schema.characters).where(eq(schema.characters.id, input.characterId)).for('update');
      if (!char) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');

      const ledgerRes = await tx
        .insert(schema.economyLedger)
        .values({ id: crypto.randomUUID(), idempotencyKey: key, characterId: input.characterId, action: 'drop_accept', payloadJson: { dropId: input.dropId, itemId: input.spec.itemId } })
        .onConflictDoNothing()
        .returning({ id: schema.economyLedger.id });
      if (ledgerRes.length === 0) return { status: 'duplicate_ignored', qtyAdded: 0 };

      return { status: 'accepted', qtyAdded: await this.addToBag(tx, char, input.spec, input.qty) };
    });
  }

  async completeQuest(input: QuestCompletionInput): Promise<{ status: 'completed' | 'duplicate_ignored'; gold: number; gems: number }> {
    return this.db.transaction(async (tx) => {
      const [char] = await tx.select().from(schema.characters).where(eq(schema.characters.id, input.characterId)).for('update');
      if (!char) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');

      const claimed = await tx
        .insert(schema.economyLedger)
        .values({
          id: crypto.randomUUID(),
          idempotencyKey: `quest:${input.characterId}:${input.questId}:${input.completion}`,
          characterId: input.characterId,
          action: `quest:${input.questId}`,
          payloadJson: { gold: input.gold, gems: input.gems, itemIds: input.items.map((i) => i.itemId) },
        })
        .onConflictDoNothing()
        .returning({ id: schema.economyLedger.id });
      if (claimed.length === 0) return { status: 'duplicate_ignored', gold: char.gold, gems: char.gems };

      const gold = char.gold + input.gold;
      const gems = char.gems + input.gems;
      await tx.update(schema.characters).set({ gold, gems }).where(eq(schema.characters.id, input.characterId));
      for (const spec of input.items) {
        try {
          await this.addToBag(tx, char, spec, 1);
        } catch (err) {
          skipOwnedReward(err);
        }
      }
      await this.writeProgress(tx, input.characterId, input.progress);
      return { status: 'completed', gold, gems };
    });
  }

  async transferBankItem(characterId: string, itemId: string, direction: 'to_bank' | 'to_bag', qty: number): Promise<{ bagQty: number; bankQty: number }> {
    if (!Number.isInteger(qty) || qty <= 0) throw new EconomyError('INVALID_QUANTITY', 'Qty must be positive');
    return this.db.transaction(async (tx) => {
      const [char] = await tx.select().from(schema.characters).where(eq(schema.characters.id, characterId)).for('update');
      if (!char) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
      const items = await tx.select().from(schema.inventoryItems).where(eq(schema.inventoryItems.characterId, characterId)).for('update');
      const fromLoc: StorageLocation = direction === 'to_bank' ? 'bag' : 'bank';
      const toLoc: StorageLocation = direction === 'to_bank' ? 'bank' : 'bag';
      const src = items.find((i) => i.itemId === itemId && i.location === fromLoc);
      if (!src || src.qty < qty) throw new EconomyError('INSUFFICIENT_ITEMS', 'Not enough items');

      const dest = items.find((i) => i.itemId === itemId && i.location === toLoc);
      if (dest) {
        if (dest.qty + qty > src.maxStack) throw new EconomyError('MAX_STACK_EXCEEDED', 'Stack exceeded');
        await tx.update(schema.inventoryItems).set({ qty: dest.qty + qty, updatedAt: new Date() }).where(eq(schema.inventoryItems.id, dest.id));
      } else {
        const used = items.filter((i) => i.location === toLoc && !(toLoc === 'bank' && i.storageTag === 'ARCHIVE_FREE')).length;
        const cap = toLoc === 'bag' ? char.bagCapacity : char.bankCapacity;
        if (!(toLoc === 'bank' && src.storageTag === 'ARCHIVE_FREE') && used >= cap) {
          throw new EconomyError(toLoc === 'bag' ? 'BAG_FULL' : 'BANK_FULL', `${toLoc} full`);
        }
        await tx.insert(schema.inventoryItems).values({
          id: crypto.randomUUID(),
          characterId,
          itemId: src.itemId,
          location: toLoc,
          storageTag: src.storageTag,
          qty,
          uniqueItem: src.uniqueItem,
          maxStack: src.maxStack,
        });
      }

      if (src.qty === qty) {
        await tx.delete(schema.inventoryItems).where(eq(schema.inventoryItems.id, src.id));
      } else {
        await tx.update(schema.inventoryItems).set({ qty: src.qty - qty, updatedAt: new Date() }).where(eq(schema.inventoryItems.id, src.id));
      }

      const after = await tx
        .select()
        .from(schema.inventoryItems)
        .where(and(eq(schema.inventoryItems.characterId, characterId), eq(schema.inventoryItems.itemId, itemId)));
      return {
        bagQty: after.find((i) => i.location === 'bag')?.qty ?? 0,
        bankQty: after.find((i) => i.location === 'bank')?.qty ?? 0,
      };
    });
  }

  async mergeCraft(input: MergeCraftInput): Promise<{ gold: number; outputQty: number }> {
    const outQty = input.outputQty ?? 1;
    return this.db.transaction(async (tx) => {
      const [char] = await tx.select().from(schema.characters).where(eq(schema.characters.id, input.characterId)).for('update');
      if (!char) throw new EconomyError('CHARACTER_NOT_FOUND', 'Character not found');
      if (char.gold < input.goldCost) throw new EconomyError('INSUFFICIENT_FUNDS', 'Not enough gold');

      for (const req of input.ingredients) await this.takeFromBag(tx, input.characterId, req.itemId, req.qty);
      const nextGold = char.gold - input.goldCost;
      await tx.update(schema.characters).set({ gold: nextGold, updatedAt: new Date() }).where(eq(schema.characters.id, input.characterId));
      const added = await this.addToBag(tx, char, input.output, outQty);
      return { gold: nextGold, outputQty: added };
    });
  }

  async tradeItems(sideA: TradeSide, sideB: TradeSide): Promise<void> {
    assertValidTrade(sideA, sideB);
    const orderedIds = [sideA.characterId, sideB.characterId].sort();
    await this.db.transaction(async (tx) => {
      // Lock both character rows in strictly ascending UUID order (deadlock-free)
      await tx.execute(sql`SELECT id FROM characters WHERE id IN (${orderedIds[0]}, ${orderedIds[1]}) ORDER BY id ASC FOR UPDATE`);
      const rows = await tx.select().from(schema.characters).where(inArray(schema.characters.id, orderedIds));
      const charA = rows.find((r) => r.id === sideA.characterId);
      const charB = rows.find((r) => r.id === sideB.characterId);
      if (!charA || !charB) throw new EconomyError('CHARACTER_NOT_FOUND', 'Trade character missing');
      if (charA.gold < sideA.gold || charB.gold < sideB.gold) throw new EconomyError('INSUFFICIENT_FUNDS', 'Insufficient gold');

      await tx.update(schema.characters).set({ gold: charA.gold - sideA.gold + sideB.gold }).where(eq(schema.characters.id, charA.id));
      await tx.update(schema.characters).set({ gold: charB.gold - sideB.gold + sideA.gold }).where(eq(schema.characters.id, charB.id));

      // Both sides give before either receives, so a full bag can still swap one item for another
      for (const item of sideA.items) await this.takeFromBag(tx, charA.id, item.spec.itemId, item.qty);
      for (const item of sideB.items) await this.takeFromBag(tx, charB.id, item.spec.itemId, item.qty);
      for (const [receiver, items] of [[charA, sideB.items], [charB, sideA.items]] as const) {
        for (const item of items) {
          if ((await this.addToBag(tx, receiver, item.spec, item.qty)) < item.qty) {
            throw new EconomyError('MAX_STACK_EXCEEDED', `Stack full for ${item.spec.itemId}`);
          }
        }
      }
      await tx.insert(schema.economyLedger).values({
        id: crypto.randomUUID(),
        characterId: charA.id,
        action: 'trade',
        payloadJson: { partner: charB.id, sentGold: sideA.gold, receivedGold: sideB.gold },
      });
    });
  }

  async close(): Promise<void> {
    await this.pool.end();
  }
}
