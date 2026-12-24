import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Room, type Client } from '@colyseus/core';
import { StateView } from '@colyseus/schema';
import {
  CLASSES,
  ClientIntentSchema,
  ECONOMY_ITEMS,
  LEVEL_CAP,
  MAX_MANA,
  MERGE_RECIPES,
  MONSTERS,
  QUESTS,
  WORLD_MAPS,
  applyAura,
  canSwitchClass,
  clamp,
  clampMana,
  collectAuraModifiers,
  computeDerivedStats,
  computeManaModelGain,
  effectiveCooldownMs,
  effectiveGcdMs,
  evaluateForgePerkProc,
  hasAuraKind,
  pruneExpiredAuras,
  rankForCp,
  repRankForPoints,
  resolveBossPhase,
  resolveDotTick,
  resolveHit,
  resolveMonsterTarget,
  xpToNextLevel,
  type ActiveAura,
  type AuraStatModifiers,
  type ClientIntent,
  type DerivedCombatStats,
  type EnhancementConfig,
  type EnhancementSlot,
  type ForgePerkId,
  type MonsterDef,
  type SkillDef,
  type WorldMapCellDef,
  type WorldMapDef,
} from '@aethelore/shared';
import { EconomyError, type CharacterSnapshot, type GameRepository, type ItemSpec } from '@aethelore/db';
import {
  AppearanceSchema,
  AuraSchema,
  MonsterSchema,
  PlayerSchema,
  TelegraphSchema,
  VitalsSchema,
  ZoneState,
  type MonsterState,
  type PlayerState,
  type TelegraphState,
  type ZoneStateInstance,
} from '../state/ZoneState.js';
import type { AuthService, MetricsCollector } from '../services/auth.js';
import type { StructuredLogger } from '../services/logger.js';
import type { CrossRoomMessage, RedisBus } from '../services/redis-bus.js';

export interface ZoneRoomDeps {
  repo: GameRepository;
  auth: AuthService;
  redis: RedisBus;
  metrics: MetricsCollector;
  logger: StructuredLogger;
}

export interface ZoneRoomMetadata {
  instanceKey: string;
  mapId: string;
  roomNumber: number;
  isPrivate: boolean;
}

export interface ZoneCreateOptions {
  mapId?: string;
  instanceKey?: string;
  roomNumber?: number;
  isPrivate?: boolean;
  maxClients?: number;
}

export interface ZoneJoinOptions {
  token?: string;
  guestName?: string;
  targetCell?: string;
  targetPad?: string;
  mapId?: string;
  instanceKey?: string;
  roomNumber?: number;
  isPrivate?: boolean;
  maxClients?: number;
}

interface PendingDrop {
  dropId: string;
  itemId: string;
  name: string;
  rarity: string;
  qty: number;
  expiresAt: number;
}

interface PlayerRuntime {
  sessionId: string;
  client: Client;
  accountId: string;
  characterId: string;
  snapshot: CharacterSnapshot;
  schema: PlayerState;
  derived: DerivedCombatStats;
  auras: Map<string, ActiveAura>;
  skillCooldowns: Map<number, number>;
  gcdUntil: number;
  autoAttackReadyAt: number;
  inCombatUntil: number;
  respawnAt: number;
  perkIcds: Map<ForgePerkId, number>;
  pendingDrops: Map<string, PendingDrop>;
  moveTarget: { x: number; y: number } | null;
  lastDotHotTickAt: number;
  partyInviteFrom: string | null;
}

interface MonsterRuntime {
  id: string;
  def: MonsterDef;
  cellId: string;
  spawnX: number;
  spawnY: number;
  schema: MonsterState;
  auras: Map<string, ActiveAura>;
  threatTable: Map<string, number>;
  nextAttackAt: number;
  respawnAt: number;
  lastDotTickAt: number;
  nextTelegraphAt: number;
  nextNukeAt: number;
}

interface ActiveTelegraph {
  id: string;
  monsterId: string;
  cellId: string;
  kind: 'ground_aoe' | 'nuke_cleave';
  label: string;
  x: number;
  y: number;
  radius: number;
  resolvesAt: number;
  schema: TelegraphState;
}

interface AuthResult {
  accountId: string;
  characterId: string;
}

const MOVE_SPEED_PX_PER_SEC = 290;
const COMBAT_TIMEOUT_MS = 6000;
const PLAYER_RESPAWN_MS = 4000;
const MAX_PARTY_SIZE = 7;

// Shared dependency registry injected by createGameServer()
let globalDeps: ZoneRoomDeps | null = null;
export function configureZoneRoomDeps(deps: ZoneRoomDeps): void {
  globalDeps = deps;
}

function getWalkBounds(cell: WorldMapCellDef): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [wx, wy] of cell.walkmesh) {
    if (wx < minX) minX = wx;
    if (wx > maxX) maxX = wx;
    if (wy < minY) minY = wy;
    if (wy > maxY) maxY = wy;
  }
  return { minX, maxX, minY, maxY };
}

function toItemSpec(itemId: string): ItemSpec | null {
  const def = ECONOMY_ITEMS[itemId];
  if (!def) return null;
  return {
    itemId: def.id,
    storageTag: def.storageTag,
    unique: def.unique,
    maxStack: def.maxStack,
  };
}

function monsterDerivedStats(def: MonsterDef, auras: Map<string, ActiveAura>, now: number): DerivedCombatStats {
  const mods = collectAuraModifiers(auras, now);
  return computeDerivedStats({
    level: def.level,
    statModel: def.isRaidBoss ? 'POWER_MELEE' : 'TANK_MELEE',
    auras: mods,
  });
}

function syncSchemaAuras(target: Map<string, ReturnType<typeof AuraSchema['prototype']['clone']>> | any, runtimeAuras: Map<string, ActiveAura>, now: number): void {
  for (const key of [...target.keys()]) {
    const a = runtimeAuras.get(key);
    if (!a || a.expiresAt <= now) {
      target.delete(key);
    }
  }
  for (const [key, a] of runtimeAuras.entries()) {
    if (a.expiresAt <= now) continue;
    let entry = target.get(key);
    if (!entry) {
      entry = new AuraSchema({ id: a.id, name: a.name, kind: a.kind, stacks: a.stacks, expiresAt: a.expiresAt });
      target.set(key, entry);
    } else {
      entry.stacks = a.stacks;
      entry.expiresAt = a.expiresAt;
    }
  }
}

export class ZoneRoom extends Room<{ state: ZoneStateInstance; metadata: ZoneRoomMetadata }> {
  private deps!: ZoneRoomDeps;
  private mapDef!: WorldMapDef;
  private instanceKey = 'citadel-hub-1';
  private roomNumber = 1;
  private isPrivate = false;
  private readonly playerRuntimes = new Map<string, PlayerRuntime>();
  private readonly monsterRuntimes = new Map<string, MonsterRuntime>();
  private readonly telegraphs = new Map<string, ActiveTelegraph>();
  private readonly parties = new Map<string, Set<string>>();
  private unsubscribeChat: (() => void) | null = null;
  private monsterSeq = 0;

  override onCreate(options: ZoneCreateOptions): void {
    if (!globalDeps) throw new Error('ZoneRoom dependencies not configured');
    this.deps = globalDeps;

    const requestedMap = options.mapId && WORLD_MAPS[options.mapId] ? options.mapId : 'citadel-hub';
    this.mapDef = WORLD_MAPS[requestedMap]!;
    this.roomNumber = options.roomNumber ?? 1;
    this.isPrivate = options.isPrivate ?? this.roomNumber >= 1000;
    this.instanceKey = options.instanceKey ?? `${this.mapDef.id}-${this.roomNumber}`;
    // Public directory uses mapDef.publicCap for overflow routing; allow up to 40 for private/load-test rooms
    this.maxClients = options.maxClients ?? Math.max(this.mapDef.publicCap, this.isPrivate ? 40 : this.mapDef.publicCap);

    this.state = new ZoneState({
      mapId: this.mapDef.id,
      instanceKey: this.instanceKey,
      roomNumber: this.roomNumber,
      isPrivate: this.isPrivate,
      serverTimeMs: Date.now(),
    });

    void this.setMetadata({
      instanceKey: this.instanceKey,
      mapId: this.mapDef.id,
      roomNumber: this.roomNumber,
      isPrivate: this.isPrivate,
    });

    this.spawnAllMapMonsters();

    this.unsubscribeChat = this.deps.redis.onChat((msg) => this.handleCrossRoomChat(msg));

    this.onMessage('intent', (client, raw) => {
      void this.handleClientIntent(client, raw);
    });

    // 10 Hz authoritative simulation loop
    this.setTimestep((dtMs) => this.simulationTick(dtMs), 100);
    this.deps.logger.info('room_created', { instanceKey: this.instanceKey, mapId: this.mapDef.id, isPrivate: this.isPrivate });
  }

  override async onAuth(_client: Client, options: ZoneJoinOptions): Promise<AuthResult> {
    if (options.token) {
      const payload = this.deps.auth.verifyToken(options.token);
      if (!payload) throw new Error('Invalid auth token');
      const existing = await this.deps.repo.loadCharacter(payload.characterId);
      if (!existing) throw new Error('Character not found');
      return { accountId: payload.accountId, characterId: payload.characterId };
    }
    // Convenience guest bootstrap when joining directly without prior REST token
    const guest = await this.deps.auth.createGuest(options.guestName);
    return { accountId: guest.account.id, characterId: guest.character.id };
  }

  override async onJoin(client: Client, options: ZoneJoinOptions, auth: AuthResult): Promise<void> {
    const snapshot = await this.deps.repo.loadCharacter(auth.characterId);
    if (!snapshot) throw new Error('Failed to load character');

    const cellId =
      options.targetCell && this.mapDef.cells[options.targetCell] ? options.targetCell : this.mapDef.startCell;
    const cellDef = this.mapDef.cells[cellId]!;
    const pad =
      (options.targetPad && cellDef.pads[options.targetPad]) ||
      cellDef.pads[this.mapDef.startPad] ||
      Object.values(cellDef.pads)[0] || { x: 800, y: 605, facing: 1 as const };
    // Spread simultaneous joiners naturally around the pad so nameplates & paper-dolls never stack on 1 pixel
    const slotIdx = this.playerRuntimes.size;
    const spreadX = slotIdx === 0 ? 0 : ((slotIdx % 2 === 1 ? -1 : 1) * (104 + Math.floor((slotIdx - 1) / 2) * 44));
    const spreadY = slotIdx === 0 ? 0 : ((slotIdx % 3) - 1) * 18;
    const bounds = getWalkBounds(cellDef);
    const spawnX = clamp(pad.x + spreadX, bounds.minX, bounds.maxX);
    const spawnY = clamp(pad.y + spreadY, bounds.minY, bounds.maxY);

    const activeClass = CLASSES[snapshot.activeClassId] ?? CLASSES.vanguard!;
    const classData = snapshot.classes[activeClass.id] ?? { classPoints: 0, unlocked: true };
    const rank = rankForCp(classData.classPoints);

    const appJson = snapshot.appearance as Record<string, any>;
    const colors = appJson.colors ?? {};

    const playerSchema = new PlayerSchema({
      sessionId: client.sessionId,
      characterId: snapshot.id,
      name: snapshot.name,
      cellId,
      x: spawnX,
      y: spawnY,
      facing: pad.facing,
      anim: 'idle',
      targetId: '',
      partyId: '',
      guildTag: '',
      vitals: new VitalsSchema({
        hp: 500,
        maxHp: 500,
        mp: MAX_MANA,
        maxMp: MAX_MANA,
        level: snapshot.level,
        classRank: rank,
        inCombat: false,
        dead: false,
      }),
      appearance: new AppearanceSchema({
        bodyType: String(appJson.bodyType ?? 'A'),
        classId: activeClass.id,
        armorId: snapshot.equipped.armor ?? '',
        weaponId: snapshot.equipped.weapon ?? '',
        helmId: snapshot.equipped.helm ?? '',
        capeId: snapshot.equipped.cape ?? '',
        petId: snapshot.equipped.pet ?? '',
        showHelm: appJson.showHelm !== false,
        showCape: appJson.showCape !== false,
        showPet: appJson.showPet !== false,
        colorBase: String(colors.base ?? '#b8293d'),
        colorTrim: String(colors.trim ?? '#e2b548'),
        colorAcc: String(colors.acc ?? '#3ec6ff'),
        colorHair: String(colors.hair ?? '#2a1d17'),
        colorSkin: String(colors.skin ?? '#f2c7a4'),
        colorEye: String(colors.eye ?? '#38bdf8'),
      }),
    });

    const rt: PlayerRuntime = {
      sessionId: client.sessionId,
      client,
      accountId: auth.accountId,
      characterId: snapshot.id,
      snapshot,
      schema: playerSchema,
      derived: computeDerivedStats({ level: snapshot.level, statModel: activeClass.statModel }),
      auras: new Map(),
      skillCooldowns: new Map(),
      gcdUntil: 0,
      autoAttackReadyAt: 0,
      inCombatUntil: 0,
      respawnAt: 0,
      perkIcds: new Map(),
      pendingDrops: new Map(),
      moveTarget: null,
      lastDotHotTickAt: Date.now(),
      partyInviteFrom: null,
    };

    this.recomputePlayerStats(rt, Date.now(), true);
    this.state.players.set(client.sessionId, playerSchema);
    this.playerRuntimes.set(client.sessionId, rt);

    // Initialize Colyseus 0.18 Cell-scoped StateView AoI
    client.view = new StateView();
    this.attachPlayerToCellAoI(rt, cellId);

    this.updateDirectoryAndPresence(rt);
    this.sendPrivateSync(rt);
    this.sendToCell(cellId, 'system_notice', {
      text: `${snapshot.name} entered ${cellDef.title}.`,
    });
  }

  override async onLeave(client: Client): Promise<void> {
    const rt = this.playerRuntimes.get(client.sessionId);
    if (!rt) return;

    this.detachPlayerFromCellAoI(rt, rt.schema.cellId);
    this.leaveParty(rt);
    this.deps.redis.clearRateLimit(client.sessionId);
    this.deps.redis.removePlayerPresence(rt.snapshot.name);

    await this.persistPlayer(rt);
    this.playerRuntimes.delete(client.sessionId);
    this.state.players.delete(client.sessionId);

    this.deps.redis.updateRoomDirectory({
      instanceKey: this.instanceKey,
      mapId: this.mapDef.id,
      roomNumber: this.roomNumber,
      isPrivate: this.isPrivate,
      clients: this.playerRuntimes.size,
      publicCap: this.mapDef.publicCap,
    });
  }

  override onDispose(): void {
    this.unsubscribeChat?.();
    this.deps.redis.updateRoomDirectory({
      instanceKey: this.instanceKey,
      mapId: this.mapDef.id,
      roomNumber: this.roomNumber,
      isPrivate: this.isPrivate,
      clients: 0,
      publicCap: this.mapDef.publicCap,
    });
  }

  private spawnAllMapMonsters(): void {
    const now = Date.now();
    for (const cell of Object.values(this.mapDef.cells)) {
      for (const spawn of cell.spawns) {
        const def = MONSTERS[spawn.monsterId];
        if (!def) continue;
        this.monsterSeq += 1;
        const id = `m_${cell.id}_${this.monsterSeq}`;
        const schema = new MonsterSchema({
          id,
          defId: def.id,
          name: def.name,
          cellId: cell.id,
          level: def.level,
          hp: def.maxHp,
          maxHp: def.maxHp,
          x: spawn.x,
          y: spawn.y,
          facing: -1,
          dead: false,
          phase: 1,
          targetSessionId: '',
          isBoss: Boolean(def.isBoss),
          isRaidBoss: Boolean(def.isRaidBoss),
        });
        this.state.monsters.set(id, schema);
        this.monsterRuntimes.set(id, {
          id,
          def,
          cellId: cell.id,
          spawnX: spawn.x,
          spawnY: spawn.y,
          schema,
          auras: new Map(),
          threatTable: new Map(),
          nextAttackAt: now + def.attackMs,
          respawnAt: 0,
          lastDotTickAt: now,
          nextTelegraphAt: now + 6500,
          nextNukeAt: now + 13000,
        });
      }
    }
  }

  /**
   * Cell-Scoped StateView AoI Management:
   * Every client's StateView ONLY contains players, monsters, and telegraphs inside their active Cell.
   */
  private attachPlayerToCellAoI(rt: PlayerRuntime, cellId: string): void {
    const view = rt.client.view;
    if (!view) return;
    // Always see self
    view.add(rt.schema);

    // Sync mutual visibility with players in same cell
    for (const other of this.playerRuntimes.values()) {
      if (other.sessionId === rt.sessionId) continue;
      if (other.schema.cellId === cellId) {
        view.add(other.schema);
        other.client.view?.add(rt.schema);
      }
    }

    // Add monsters and telegraphs in this cell
    for (const m of this.monsterRuntimes.values()) {
      if (m.cellId === cellId) view.add(m.schema);
    }
    for (const tg of this.telegraphs.values()) {
      if (tg.cellId === cellId) view.add(tg.schema);
    }
  }

  private detachPlayerFromCellAoI(rt: PlayerRuntime, oldCellId: string): void {
    const view = rt.client.view;
    for (const other of this.playerRuntimes.values()) {
      if (other.sessionId === rt.sessionId) continue;
      if (other.schema.cellId === oldCellId) {
        view?.remove(other.schema);
        other.client.view?.remove(rt.schema);
      }
    }
    for (const m of this.monsterRuntimes.values()) {
      if (m.cellId === oldCellId) view?.remove(m.schema);
    }
    for (const tg of this.telegraphs.values()) {
      if (tg.cellId === oldCellId) view?.remove(tg.schema);
    }
  }

  private sendToCell(cellId: string, type: string, payload: unknown): void {
    for (const rt of this.playerRuntimes.values()) {
      if (rt.schema.cellId === cellId) {
        rt.client.send(type, payload);
      }
    }
  }

  private updateDirectoryAndPresence(rt: PlayerRuntime): void {
    this.deps.redis.updateRoomDirectory({
      instanceKey: this.instanceKey,
      mapId: this.mapDef.id,
      roomNumber: this.roomNumber,
      isPrivate: this.isPrivate,
      clients: this.playerRuntimes.size,
      publicCap: this.mapDef.publicCap,
    });
    this.deps.redis.setPlayerPresence({
      characterId: rt.characterId,
      name: rt.snapshot.name,
      sessionId: rt.sessionId,
      instanceKey: this.instanceKey,
      mapId: this.mapDef.id,
      cellId: rt.schema.cellId,
      partyId: rt.schema.partyId,
      guildTag: rt.schema.guildTag,
    });
  }

  private async persistPlayer(rt: PlayerRuntime): Promise<void> {
    try {
      await this.deps.repo.saveCharacterProgress(rt.characterId, {
        level: rt.snapshot.level,
        xp: rt.snapshot.xp,
        activeClassId: rt.snapshot.activeClassId,
        currentMapId: this.mapDef.id,
        currentCellId: rt.schema.cellId,
        appearance: rt.snapshot.appearance,
        equipped: rt.snapshot.equipped,
        enhancements: rt.snapshot.enhancements,
        classes: rt.snapshot.classes,
        quests: rt.snapshot.quests,
        reputations: rt.snapshot.reputations,
      });
    } catch {
      // Non-fatal during shutdown
    }
  }

  private recomputePlayerStats(rt: PlayerRuntime, now: number, resetVitals = false): void {
    const classDef = CLASSES[rt.snapshot.activeClassId] ?? CLASSES.vanguard!;
    const cp = rt.snapshot.classes[classDef.id]?.classPoints ?? 0;
    const rank = rankForCp(cp);
    const passives: AuraStatModifiers[] = [];
    if (rank >= 4) passives.push(classDef.passiveRank4.modifiers);
    if (rank >= 10) passives.push(classDef.passiveRank10.modifiers);

    const enhancements = rt.snapshot.enhancements as Partial<Record<EnhancementSlot, EnhancementConfig>>;
    const auraMods = collectAuraModifiers(rt.auras, now);

    rt.derived = computeDerivedStats({
      level: rt.snapshot.level,
      statModel: classDef.statModel,
      enhancements,
      passives,
      auras: auraMods,
    });

    rt.schema.vitals.level = rt.snapshot.level;
    rt.schema.vitals.classRank = rank;
    rt.schema.vitals.maxHp = rt.derived.maxHp;
    if (resetVitals) {
      rt.schema.vitals.hp = rt.derived.maxHp;
      rt.schema.vitals.mp = MAX_MANA;
    } else {
      rt.schema.vitals.hp = Math.min(rt.schema.vitals.hp, rt.derived.maxHp);
    }
  }

  private sendPrivateSync(rt: PlayerRuntime): void {
    const now = Date.now();
    const cooldowns: Record<number, number> = {};
    for (const [slot, until] of rt.skillCooldowns.entries()) {
      if (until > now) cooldowns[slot] = until;
    }
    rt.client.send('private_sync', {
      characterId: rt.characterId,
      name: rt.snapshot.name,
      level: rt.snapshot.level,
      xp: rt.snapshot.xp,
      xpNext: xpToNextLevel(rt.snapshot.level),
      gold: rt.snapshot.gold,
      gems: rt.snapshot.gems,
      bagCapacity: rt.snapshot.bagCapacity,
      bankCapacity: rt.snapshot.bankCapacity,
      activeClassId: rt.snapshot.activeClassId,
      classes: rt.snapshot.classes,
      inventory: rt.snapshot.inventory,
      equipped: rt.snapshot.equipped,
      enhancements: rt.snapshot.enhancements,
      quests: rt.snapshot.quests,
      reputations: rt.snapshot.reputations,
      pendingDrops: [...rt.pendingDrops.values()],
      derivedStats: rt.derived,
      cooldowns,
      gcdUntil: rt.gcdUntil,
      serverTimeMs: now,
    });
  }

  private async handleClientIntent(client: Client, raw: unknown): Promise<void> {
    const rt = this.playerRuntimes.get(client.sessionId);
    if (!rt) return;

    const now = Date.now();
    if (!this.deps.redis.checkRateLimit(`${client.sessionId}:intent`, 30, 1000, now)) {
      this.deps.metrics.rateLimitDrops += 1;
      this.deps.logger.warn('rate_limited', { sessionId: client.sessionId, bucket: 'global', instanceKey: this.instanceKey });
      client.send('action_error', { code: 'RATE_LIMITED', message: 'Too many actions per second.' });
      return;
    }

    const parsed = ClientIntentSchema.safeParse(raw);
    if (!parsed.success) {
      this.deps.metrics.invalidIntentDrops += 1;
      this.deps.logger.warn('invalid_intent', { sessionId: client.sessionId, instanceKey: this.instanceKey });
      client.send('action_error', { code: 'INVALID_INTENT', message: 'Malformed intent payload.' });
      return;
    }

    const intent: ClientIntent = parsed.data;
    // Per-category anti-spam token buckets
    const categoryRule =
      intent.type === 'move_to'
        ? { bucket: 'move', limit: 15, windowMs: 1000 }
        : intent.type === 'cast_skill'
          ? { bucket: 'combat', limit: 12, windowMs: 1000 }
          : intent.type === 'shop_buy' || intent.type === 'merge_craft' || intent.type === 'bank_transfer' || intent.type === 'drop_decision'
            ? { bucket: 'economy', limit: 8, windowMs: 2000 }
            : null;

    if (categoryRule && !this.deps.redis.checkRateLimit(`${client.sessionId}:${categoryRule.bucket}`, categoryRule.limit, categoryRule.windowMs, now)) {
      this.deps.metrics.rateLimitDrops += 1;
      client.send('action_error', { code: 'RATE_LIMITED', message: 'Action throttled.' });
      return;
    }
    try {
      switch (intent.type) {
        case 'move_to':
          this.handleMoveTo(rt, intent.x, intent.y);
          break;
        case 'select_target':
          this.handleSelectTarget(rt, intent.targetId);
          break;
        case 'cast_skill':
          await this.handleCastSkill(rt, intent.slot, now);
          break;
        case 'rest':
          this.handleRest(rt, now);
          break;
        case 'switch_class':
          this.handleSwitchClass(rt, intent.classId, now);
          break;
        case 'equip_item':
          this.handleEquipItem(rt, intent.itemId);
          break;
        case 'unequip_slot':
          this.handleUnequipSlot(rt, intent.slot);
          break;
        case 'update_appearance':
          this.handleUpdateAppearance(rt, intent);
          break;
        case 'enhance_slot':
          this.handleEnhanceSlot(rt, intent, now);
          break;
        case 'drop_decision':
          await this.handleDropDecision(rt, intent.dropId, intent.action);
          break;
        case 'quest_accept':
          this.handleQuestAccept(rt, intent.questId);
          break;
        case 'quest_abandon':
          this.handleQuestAbandon(rt, intent.questId);
          break;
        case 'quest_turnin':
          await this.handleQuestTurnIn(rt, intent.questId);
          break;
        case 'shop_buy':
          await this.handleShopBuy(rt, intent.itemId);
          break;
        case 'merge_craft':
          await this.handleMergeCraft(rt, intent.recipeId);
          break;
        case 'bank_transfer':
          await this.handleBankTransfer(rt, intent.itemId, intent.direction, intent.qty);
          break;
        case 'cell_exit':
          this.handleCellExit(rt, intent.exitId);
          break;
        case 'npc_interact':
          this.handleNpcInteract(rt, intent.npcId);
          break;
        case 'chat_send':
          await this.handleChatSend(rt, intent.channel, intent.text, intent.targetName, now);
          break;
        case 'party_action':
          this.handlePartyAction(rt, intent.action, intent.targetName);
          break;
        case 'inspect_player':
          this.handleInspectPlayer(rt, intent.sessionId);
          break;
      }
    } catch (err) {
      const code = err instanceof EconomyError ? err.code : 'ACTION_FAILED';
      client.send('action_error', { code, message: err instanceof Error ? err.message : 'Action rejected' });
    }
  }

  private handleMoveTo(rt: PlayerRuntime, x: number, y: number): void {
    if (rt.schema.vitals.dead) return;
    const cell = this.mapDef.cells[rt.schema.cellId];
    if (!cell) return;
    const bounds = getWalkBounds(cell);
    const tx = clamp(x, bounds.minX, bounds.maxX);
    const ty = clamp(y, bounds.minY, bounds.maxY);
    rt.moveTarget = { x: tx, y: ty };
    if (Math.abs(tx - rt.schema.x) > 4) {
      rt.schema.facing = tx >= rt.schema.x ? 1 : -1;
    }
    rt.schema.anim = 'run';
  }

  private handleSelectTarget(rt: PlayerRuntime, targetId: string | null): void {
    if (!targetId) {
      rt.schema.targetId = '';
      return;
    }
    const m = this.monsterRuntimes.get(targetId);
    if (m && !m.schema.dead && m.cellId === rt.schema.cellId) {
      rt.schema.targetId = m.id;
    }
  }

  private handleRest(rt: PlayerRuntime, now: number): void {
    if (rt.schema.vitals.dead || now < rt.inCombatUntil) {
      rt.client.send('action_error', { code: 'IN_COMBAT', message: 'Cannot rest while in combat.' });
      return;
    }
    rt.schema.vitals.hp = rt.schema.vitals.maxHp;
    rt.schema.vitals.mp = MAX_MANA;
    rt.schema.anim = 'idle';
    this.sendToCell(rt.schema.cellId, 'combat_event', {
      kind: 'heal',
      sourceId: rt.sessionId,
      targetId: rt.sessionId,
      amount: rt.schema.vitals.maxHp,
      label: 'Rested',
    });
  }

  private handleSwitchClass(rt: PlayerRuntime, classId: string, now: number): void {
    const guard = canSwitchClass(rt.inCombatUntil, now);
    if (!guard.ok) {
      rt.client.send('action_error', { code: 'COMBAT_LOCKED', message: guard.reason });
      return;
    }
    const def = CLASSES[classId];
    if (!def) {
      rt.client.send('action_error', { code: 'UNKNOWN_CLASS', message: 'Class does not exist.' });
      return;
    }
    const cls = rt.snapshot.classes[classId];
    if (!def.starter && (!cls || !cls.unlocked)) {
      rt.client.send('action_error', { code: 'CLASS_LOCKED', message: `Unlock ${def.name} via Merge Shop first.` });
      return;
    }
    if (!rt.snapshot.classes[classId]) {
      rt.snapshot.classes[classId] = { classPoints: 0, unlocked: true };
    }
    rt.snapshot.activeClassId = classId;
    rt.schema.appearance.classId = classId;
    rt.auras.clear();
    syncSchemaAuras(rt.schema.auras, rt.auras, now);
    this.recomputePlayerStats(rt, now, true);
    this.sendPrivateSync(rt);
  }

  private handleEquipItem(rt: PlayerRuntime, itemId: string): void {
    const def = ECONOMY_ITEMS[itemId];
    if (!def) return;
    const owned = rt.snapshot.inventory.some((i) => i.itemId === itemId && i.location === 'bag' && i.qty > 0);
    if (!owned) {
      rt.client.send('action_error', { code: 'NOT_OWNED', message: 'Item must be in Bag to equip.' });
      return;
    }
    if (def.category === 'weapon' || def.category === 'armor' || def.category === 'helm' || def.category === 'cape' || def.category === 'pet') {
      rt.snapshot.equipped[def.category] = itemId;
      if (def.category === 'weapon') rt.schema.appearance.weaponId = itemId;
      if (def.category === 'armor') rt.schema.appearance.armorId = itemId;
      if (def.category === 'helm') rt.schema.appearance.helmId = itemId;
      if (def.category === 'cape') rt.schema.appearance.capeId = itemId;
      if (def.category === 'pet') rt.schema.appearance.petId = itemId;
      this.sendPrivateSync(rt);
    }
  }

  private handleUnequipSlot(rt: PlayerRuntime, slot: 'weapon' | 'armor' | 'helm' | 'cape' | 'pet'): void {
    rt.snapshot.equipped[slot] = null;
    if (slot === 'weapon') rt.schema.appearance.weaponId = '';
    if (slot === 'armor') rt.schema.appearance.armorId = '';
    if (slot === 'helm') rt.schema.appearance.helmId = '';
    if (slot === 'cape') rt.schema.appearance.capeId = '';
    if (slot === 'pet') rt.schema.appearance.petId = '';
    this.sendPrivateSync(rt);
  }

  private handleUpdateAppearance(rt: PlayerRuntime, intent: Extract<ClientIntent, { type: 'update_appearance' }>): void {
    const app = rt.snapshot.appearance as Record<string, any>;
    if (intent.bodyType !== undefined) {
      app.bodyType = intent.bodyType;
      rt.schema.appearance.bodyType = intent.bodyType;
    }
    if (intent.showHelm !== undefined) {
      app.showHelm = intent.showHelm;
      rt.schema.appearance.showHelm = intent.showHelm;
    }
    if (intent.showCape !== undefined) {
      app.showCape = intent.showCape;
      rt.schema.appearance.showCape = intent.showCape;
    }
    if (intent.showPet !== undefined) {
      app.showPet = intent.showPet;
      rt.schema.appearance.showPet = intent.showPet;
    }
    if (intent.colors) {
      app.colors = { ...intent.colors };
      rt.schema.appearance.colorBase = intent.colors.base;
      rt.schema.appearance.colorTrim = intent.colors.trim;
      rt.schema.appearance.colorAcc = intent.colors.acc;
      rt.schema.appearance.colorHair = intent.colors.hair;
      rt.schema.appearance.colorSkin = intent.colors.skin;
      rt.schema.appearance.colorEye = intent.colors.eye;
    }
  }

  private handleEnhanceSlot(rt: PlayerRuntime, intent: Extract<ClientIntent, { type: 'enhance_slot' }>, now: number): void {
    const enh = rt.snapshot.enhancements as Record<string, EnhancementConfig>;
    enh[intent.slot] = {
      type: intent.enhType,
      level: rt.snapshot.level,
      perk: intent.perk ?? null,
    };
    this.recomputePlayerStats(rt, now, false);
    this.sendPrivateSync(rt);
  }

  private async handleCastSkill(rt: PlayerRuntime, slot: number, now: number): Promise<void> {
    if (rt.schema.vitals.dead) return;
    if (hasAuraKind(rt.auras, 'STUN', now)) {
      rt.client.send('action_error', { code: 'STUNNED', message: 'Stunned!' });
      return;
    }

    // Slot 6: Potion consumable
    if (slot === 6) {
      const cdUntil = rt.skillCooldowns.get(6) ?? 0;
      if (now < cdUntil) return;
      const potionDef = ECONOMY_ITEMS.potion_crimson_tonic!;
      const bagEntry = rt.snapshot.inventory.find((i) => i.itemId === potionDef.id && i.location === 'bag' && i.qty > 0);
      if (!bagEntry || !potionDef.potionEffect) {
        rt.client.send('action_error', { code: 'NO_POTION', message: 'No Crimson Vitality Tonic in bag.' });
        return;
      }
      bagEntry.qty -= 1;
      rt.snapshot.inventory = rt.snapshot.inventory.filter((i) => i.qty > 0);
      const healHp = Math.round(rt.schema.vitals.maxHp * (potionDef.potionEffect.healHpPct ?? 0.4));
      rt.schema.vitals.hp = Math.min(rt.schema.vitals.maxHp, rt.schema.vitals.hp + healHp);
      rt.schema.vitals.mp = clampMana(rt.schema.vitals.mp + (potionDef.potionEffect.restoreMp ?? 30));
      rt.skillCooldowns.set(6, now + potionDef.potionEffect.cooldownMs);
      this.sendToCell(rt.schema.cellId, 'combat_event', {
        kind: 'heal',
        sourceId: rt.sessionId,
        targetId: rt.sessionId,
        amount: healHp,
        vfx: 'holy_heal',
        label: 'Potion',
      });
      this.sendPrivateSync(rt);
      return;
    }

    const classDef = CLASSES[rt.snapshot.activeClassId] ?? CLASSES.vanguard!;
    const skill = classDef.skills.find((s) => s.slot === slot);
    if (!skill) return;

    const rank = rankForCp(rt.snapshot.classes[classDef.id]?.classPoints ?? 0);
    if (rank < skill.unlockRank) {
      rt.client.send('action_error', { code: 'SKILL_LOCKED', message: `Requires Class Rank ${skill.unlockRank}.` });
      return;
    }
    if (slot >= 2 && hasAuraKind(rt.auras, 'SILENCE', now)) {
      rt.client.send('action_error', { code: 'SILENCED', message: 'Silenced!' });
      return;
    }
    if (slot >= 2 && now < rt.gcdUntil) return;
    const skillReadyAt = rt.skillCooldowns.get(slot) ?? 0;
    if (now < skillReadyAt) return;

    const effectiveCost = Math.round(skill.manaCost * rt.derived.manaCostMult);
    if (rt.schema.vitals.mp < effectiveCost) {
      rt.client.send('action_error', { code: 'LOW_MANA', message: 'Not enough Mana.' });
      return;
    }

    await this.executeSkill(rt, classDef.manaModel, skill, effectiveCost, now);
  }

  private async executeSkill(
    rt: PlayerRuntime,
    manaModel: (typeof CLASSES)[string]['manaModel'],
    skill: SkillDef,
    effectiveCost: number,
    now: number,
  ): Promise<void> {
    const cell = this.mapDef.cells[rt.schema.cellId];
    const isOffensive = skill.kind !== 'buff' && skill.kind !== 'party_heal';

    // Collect valid targets for offensive skills
    const targets: MonsterRuntime[] = [];
    if (isOffensive) {
      if (cell?.safeZone) {
        rt.client.send('action_error', { code: 'SAFE_ZONE', message: 'Combat disabled in safe zone.' });
        return;
      }
      let primary = rt.schema.targetId ? this.monsterRuntimes.get(rt.schema.targetId) : undefined;
      if (!primary || primary.schema.dead || primary.cellId !== rt.schema.cellId) {
        primary = [...this.monsterRuntimes.values()].find((m) => !m.schema.dead && m.cellId === rt.schema.cellId);
        if (primary) rt.schema.targetId = primary.id;
      }
      if (!primary) return;

      const dist = Math.hypot(primary.schema.x - rt.schema.x, primary.schema.y - rt.schema.y);
      if (dist > skill.range + 45) {
        // Auto-step slightly or reject out-of-range
        rt.client.send('action_error', { code: 'OUT_OF_RANGE', message: 'Target out of range.' });
        return;
      }

      rt.schema.facing = primary.schema.x >= rt.schema.x ? 1 : -1;
      targets.push(primary);
      if (skill.kind === 'aoe') {
        const cap = skill.maxTargets ?? 4;
        for (const m of this.monsterRuntimes.values()) {
          if (targets.length >= cap) break;
          if (m.id !== primary.id && !m.schema.dead && m.cellId === rt.schema.cellId) {
            targets.push(m);
          }
        }
      }
    }

    // Spend Mana + set GCD & Haste-scaled Cooldown
    rt.schema.vitals.mp = clampMana(rt.schema.vitals.mp - effectiveCost);
    rt.schema.anim = skill.anim;
    if (skill.slot === 1) {
      const classDef = CLASSES[rt.snapshot.activeClassId] ?? CLASSES.vanguard!;
      const autoCd = effectiveCooldownMs(classDef.baseAutoMs, rt.derived.haste);
      rt.skillCooldowns.set(1, now + autoCd);
      rt.autoAttackReadyAt = now + autoCd;
    } else {
      rt.gcdUntil = now + effectiveGcdMs(rt.derived.haste);
      rt.skillCooldowns.set(skill.slot, now + effectiveCooldownMs(skill.cooldownMs, rt.derived.haste));
    }

    // Self buff application
    if (skill.applySelfBuff) {
      applyAura(
        rt.auras,
        {
          id: skill.applySelfBuff.id,
          name: skill.applySelfBuff.name,
          kind: skill.applySelfBuff.kind,
          sourceId: rt.sessionId,
          durationMs: skill.applySelfBuff.durationMs,
          stackMode: skill.applySelfBuff.stackMode,
          modifiers: skill.applySelfBuff.modifiers,
          tickPower: skill.applySelfBuff.kind === 'HOT' ? Math.round(rt.derived.maxHp * 0.08 * rt.derived.healOutMult) : undefined,
          charges: skill.applySelfBuff.charges,
        },
        now,
      );
      this.recomputePlayerStats(rt, now, false);
      syncSchemaAuras(rt.schema.auras, rt.auras, now);
    }

    // Party heal skill
    if (skill.kind === 'party_heal') {
      const healAmt = Math.round(rt.derived.maxHp * (skill.healPct ?? 0.3) * rt.derived.healOutMult);
      const allies = [...this.playerRuntimes.values()]
        .filter((p) => !p.schema.vitals.dead && p.schema.cellId === rt.schema.cellId)
        .slice(0, 6);
      for (const ally of allies) {
        ally.schema.vitals.hp = Math.min(ally.schema.vitals.maxHp, ally.schema.vitals.hp + healAmt);
        this.sendToCell(rt.schema.cellId, 'combat_event', {
          kind: 'heal',
          sourceId: rt.sessionId,
          targetId: ally.sessionId,
          amount: healAmt,
          vfx: skill.vfx,
          skillName: skill.name,
        });
        this.deps.metrics.totalCombatEvents += 1;
      }
      const mpGain = computeManaModelGain(manaModel, 'heal_cast');
      rt.schema.vitals.mp = clampMana(rt.schema.vitals.mp + mpGain.manaDelta);
      this.triggerForgePerks(rt, skill.slot === 3 ? 'skill3' : skill.slot === 5 ? 'skill5' : 'auto_hit', 0, now);
      return;
    }

    if (skill.kind === 'buff') {
      this.sendToCell(rt.schema.cellId, 'combat_event', {
        kind: 'buff',
        sourceId: rt.sessionId,
        targetId: rt.sessionId,
        vfx: skill.vfx,
        skillName: skill.name,
      });
      this.deps.metrics.totalCombatEvents += 1;
      if (skill.slot === 3) this.triggerForgePerks(rt, 'skill3', 0, now);
      if (skill.slot === 5) this.triggerForgePerks(rt, 'skill5', 0, now);
      return;
    }

    // Offensive hit resolution
    rt.inCombatUntil = now + COMBAT_TIMEOUT_MS;
    rt.schema.vitals.inCombat = true;

    const weaponItem = rt.snapshot.equipped.weapon ? ECONOMY_ITEMS[rt.snapshot.equipped.weapon] : undefined;
    const wepMin = (weaponItem?.minDmg ?? 18) + rt.snapshot.level * 2;
    const wepMax = (weaponItem?.maxDmg ?? 30) + rt.snapshot.level * 3;

    // Check guaranteed crit charges (e.g., Vanguard Battle Focus)
    let forcedCrit = false;
    for (const a of rt.auras.values()) {
      if (a.charges && a.charges > 0 && a.expiresAt > now) {
        forcedCrit = true;
        a.charges -= 1;
        if (a.charges <= 0) rt.auras.delete(a.key);
        break;
      }
    }

    let totalDealt = 0;
    let anyCrit = false;

    for (const target of targets) {
      let mult = skill.damageMult;
      if (skill.comboRequiresDebuff && target.auras.has(skill.comboRequiresDebuff)) {
        mult *= skill.comboBonusMult ?? 1.5;
      }
      if (skill.executeBelowHpPct && target.schema.hp / Math.max(1, target.schema.maxHp) <= skill.executeBelowHpPct) {
        mult *= skill.executeBonusMult ?? 1.5;
      }
      const flatBonus = skill.kind === 'hp_damage' ? Math.round(rt.schema.vitals.hp * (skill.hpScalePct ?? 0.15)) : 0;

      const mStats = monsterDerivedStats(target.def, target.auras, now);
      const res = resolveHit({
        attackerStats: rt.derived,
        targetStats: mStats,
        weaponMinDmg: wepMin,
        weaponMaxDmg: wepMax,
        damageType: skill.damageType,
        skillMult: mult,
        flatBonus,
        unavoidable: skill.unavoidable,
        forcedCrit,
      });

      this.deps.metrics.totalCombatEvents += 1;

      if (res.dodged) {
        this.sendToCell(rt.schema.cellId, 'combat_event', {
          kind: 'dodge',
          sourceId: rt.sessionId,
          targetId: target.id,
          amount: 0,
          vfx: skill.vfx,
          anim: skill.anim,
        });
        continue;
      }

      totalDealt += res.finalDamage;
      if (res.crit) anyCrit = true;

      target.schema.hp = Math.max(0, target.schema.hp - res.finalDamage);
      target.threatTable.set(rt.sessionId, (target.threatTable.get(rt.sessionId) ?? 0) + res.finalDamage);

      // Apply debuff/DoT/Taunt/Stun
      if (skill.applyDebuff) {
        applyAura(
          target.auras,
          {
            id: skill.applyDebuff.id,
            name: skill.applyDebuff.name,
            kind: skill.applyDebuff.kind,
            sourceId: rt.sessionId,
            durationMs: skill.applyDebuff.durationMs,
            stackMode: skill.applyDebuff.stackMode,
            maxStacks: skill.applyDebuff.maxStacks,
            modifiers: skill.applyDebuff.modifiers,
            tickPower:
              skill.applyDebuff.kind === 'DOT'
                ? Math.max(12, Math.round(res.finalDamage * (skill.applyDebuff.dotPowerMult ?? 0.35)))
                : undefined,
          },
          now,
        );
        syncSchemaAuras(target.schema.auras, target.auras, now);
      }

      // Soulbinder Drain Essence heal
      if (skill.id === 'so_drain') {
        const drainHeal = Math.round(res.finalDamage * 0.6);
        rt.schema.vitals.hp = Math.min(rt.schema.vitals.maxHp, rt.schema.vitals.hp + drainHeal);
      }

      this.sendToCell(rt.schema.cellId, 'combat_event', {
        kind: res.crit ? 'crit' : 'damage',
        sourceId: rt.sessionId,
        targetId: target.id,
        amount: res.finalDamage,
        crit: res.crit,
        vfx: skill.vfx,
        anim: skill.anim,
        skillName: skill.name,
      });

      // Check 3-phase Raid Boss transition
      if (target.def.isRaidBoss && target.schema.hp > 0) {
        const nextPhase = resolveBossPhase(target.schema.hp, target.schema.maxHp);
        if (nextPhase !== target.schema.phase) {
          target.schema.phase = nextPhase;
          this.sendToCell(target.cellId, 'boss_phase', {
            monsterId: target.id,
            phase: nextPhase,
            banner:
              nextPhase === 2
                ? 'PHASE 2: Malakor tears open the Fracture! Dodge Rift Collapse zones!'
                : 'PHASE 3: OBLIVION AWAKENS! Tank Taunt or Dodge Oblivion Cleave!',
          });
        }
      }

      if (target.schema.hp <= 0 && !target.schema.dead) {
        await this.handleMonsterDeath(target, now);
      }
    }

    // Class Mana Model gain + Forge Perk procs
    if (totalDealt > 0) {
      const mp = computeManaModelGain(manaModel, anyCrit ? 'crit' : 'hit');
      rt.schema.vitals.mp = clampMana(rt.schema.vitals.mp + mp.manaDelta);
      if (skill.slot === 1) this.triggerForgePerks(rt, 'auto_hit', totalDealt, now);
      if (anyCrit) this.triggerForgePerks(rt, 'crit', totalDealt, now);
      if (skill.slot === 3) this.triggerForgePerks(rt, 'skill3', totalDealt, now);
      if (skill.slot === 5) this.triggerForgePerks(rt, 'skill5', totalDealt, now);
    }
  }

  private triggerForgePerks(
    rt: PlayerRuntime,
    trigger: 'auto_hit' | 'crit' | 'damaged' | 'skill3' | 'skill5',
    damageDealt: number,
    now: number,
  ): void {
    const enh = rt.snapshot.enhancements as Partial<Record<EnhancementSlot, EnhancementConfig>>;
    for (const cfg of Object.values(enh)) {
      if (!cfg?.perk) continue;
      const proc = evaluateForgePerkProc(
        cfg.perk,
        trigger,
        {
          currentHp: rt.schema.vitals.hp,
          maxHp: rt.schema.vitals.maxHp,
          currentMana: rt.schema.vitals.mp,
          damageDealt,
        },
        rt.perkIcds,
        now,
      );
      if (!proc) continue;
      if (proc.healHp) {
        rt.schema.vitals.hp = Math.min(rt.schema.vitals.maxHp, rt.schema.vitals.hp + proc.healHp);
        this.sendToCell(rt.schema.cellId, 'combat_event', {
          kind: 'heal',
          sourceId: rt.sessionId,
          targetId: rt.sessionId,
          amount: proc.healHp,
          label: 'Vampiric Edge',
        });
      }
      if (proc.manaGain) {
        rt.schema.vitals.mp = clampMana(rt.schema.vitals.mp + proc.manaGain);
        this.sendToCell(rt.schema.cellId, 'combat_event', {
          kind: 'mana',
          sourceId: rt.sessionId,
          targetId: rt.sessionId,
          amount: proc.manaGain,
          label: 'Elysium Flow',
        });
      }
      if (proc.grantAura) {
        applyAura(rt.auras, proc.grantAura, now);
        this.recomputePlayerStats(rt, now, false);
        syncSchemaAuras(rt.schema.auras, rt.auras, now);
      }
    }
  }

  private async handleMonsterDeath(m: MonsterRuntime, now: number): Promise<void> {
    m.schema.dead = true;
    m.schema.hp = 0;
    m.schema.targetSessionId = '';
    m.auras.clear();
    syncSchemaAuras(m.schema.auras, m.auras, now);
    m.respawnAt = now + m.def.respawnMs;

    const contributors = [...m.threatTable.keys()]
      .map((sid) => this.playerRuntimes.get(sid))
      .filter((p): p is PlayerRuntime => Boolean(p && p.schema.cellId === m.cellId));
    m.threatTable.clear();

    for (const rt of contributors) {
      // Award Gold atomically via repository
      const bal = await this.deps.repo.grantCurrency(rt.characterId, { gold: m.def.gold }, `kill:${m.def.id}`);
      rt.snapshot.gold = bal.gold;
      rt.snapshot.gems = bal.gems;

      // XP & Level-Up
      rt.snapshot.xp += m.def.xp;
      while (rt.snapshot.level < LEVEL_CAP && rt.snapshot.xp >= xpToNextLevel(rt.snapshot.level)) {
        rt.snapshot.xp -= xpToNextLevel(rt.snapshot.level);
        rt.snapshot.level += 1;
        this.recomputePlayerStats(rt, now, true);
      }

      // Class Points & Rank 1..10 passives
      const clsId = rt.snapshot.activeClassId;
      const cls = rt.snapshot.classes[clsId] ?? { classPoints: 0, unlocked: true };
      const oldRank = rankForCp(cls.classPoints);
      cls.classPoints += m.def.cp;
      rt.snapshot.classes[clsId] = cls;
      if (rankForCp(cls.classPoints) !== oldRank) {
        this.recomputePlayerStats(rt, now, false);
      }

      // Faction Reputation
      if (m.def.factionRep) {
        rt.snapshot.reputations[m.def.factionRep.factionId] =
          (rt.snapshot.reputations[m.def.factionRep.factionId] ?? 0) + m.def.factionRep.amount;
      }

      // Quest kill & temp-item objective updates
      for (const [questId, qState] of Object.entries(rt.snapshot.quests)) {
        if (qState.status !== 'active') continue;
        const qDef = QUESTS[questId];
        if (!qDef) continue;
        for (const obj of qDef.objectives) {
          if (obj.kind === 'kill' && obj.targetId === m.def.id) {
            qState.progress[obj.targetId] = Math.min(obj.count, (qState.progress[obj.targetId] ?? 0) + 1);
          }
        }
      }

      // Per-player drop rolls -> Drop Queue Bar (skip Unique items already owned in bag or bank!)
      for (const drop of m.def.drops) {
        if (drop.questId && rt.snapshot.quests[drop.questId]?.status !== 'active') continue;
        if (Math.random() > drop.chance) continue;
        const itemDef = ECONOMY_ITEMS[drop.itemId];
        if (!itemDef) continue;

        // Temp quest item auto-increments quest tracker
        if (itemDef.category === 'temp_quest' && drop.questId) {
          const qState = rt.snapshot.quests[drop.questId];
          const qDef = QUESTS[drop.questId];
          const obj = qDef?.objectives.find((o) => o.targetId === drop.itemId);
          if (qState && obj) {
            qState.progress[drop.itemId] = Math.min(obj.count, (qState.progress[drop.itemId] ?? 0) + 1);
          }
          continue;
        }

        if (itemDef.unique && rt.snapshot.inventory.some((i) => i.itemId === itemDef.id && i.qty > 0)) {
          continue;
        }
        const dropId = crypto.randomUUID();
        rt.pendingDrops.set(dropId, {
          dropId,
          itemId: itemDef.id,
          name: itemDef.name,
          rarity: itemDef.rarity,
          qty: drop.qty ?? 1,
          expiresAt: now + 120_000,
        });
      }

      this.sendPrivateSync(rt);
    }
  }

  private async handleDropDecision(rt: PlayerRuntime, dropId: string, action: 'accept' | 'reject'): Promise<void> {
    const drop = rt.pendingDrops.get(dropId);
    if (!drop) return;
    if (action === 'reject') {
      rt.pendingDrops.delete(dropId);
      this.sendPrivateSync(rt);
      return;
    }
    const spec = toItemSpec(drop.itemId);
    if (!spec) return;
    await this.deps.repo.acceptDrop({
      characterId: rt.characterId,
      dropId: drop.dropId,
      spec,
      qty: drop.qty,
    });
    rt.pendingDrops.delete(dropId);
    const refreshed = await this.deps.repo.loadCharacter(rt.characterId);
    if (refreshed) rt.snapshot.inventory = refreshed.inventory;
    this.sendPrivateSync(rt);
  }

  private handleQuestAccept(rt: PlayerRuntime, questId: string): void {
    const def = QUESTS[questId];
    if (!def) return;
    const prev = rt.snapshot.quests[questId];
    rt.snapshot.quests[questId] = {
      status: 'active',
      progress: {},
      completedCount: prev?.completedCount ?? 0,
    };
    this.sendPrivateSync(rt);
  }

  private handleQuestAbandon(rt: PlayerRuntime, questId: string): void {
    delete rt.snapshot.quests[questId];
    this.sendPrivateSync(rt);
  }

  private async handleQuestTurnIn(rt: PlayerRuntime, questId: string): Promise<void> {
    const def = QUESTS[questId];
    const qState = rt.snapshot.quests[questId];
    if (!def || !qState || qState.status !== 'active') return;

    for (const obj of def.objectives) {
      if ((qState.progress[obj.targetId] ?? 0) < obj.count) {
        rt.client.send('action_error', { code: 'QUEST_INCOMPLETE', message: `Objective incomplete: ${obj.label}` });
        return;
      }
    }

    qState.status = 'completed';
    qState.completedCount += 1;
    qState.progress = {};

    const bal = await this.deps.repo.grantCurrency(
      rt.characterId,
      { gold: def.rewards.gold, gems: def.rewards.gems ?? 0 },
      `quest:${questId}`,
    );
    rt.snapshot.gold = bal.gold;
    rt.snapshot.gems = bal.gems;
    rt.snapshot.xp += def.rewards.xp;
    const cls = rt.snapshot.classes[rt.snapshot.activeClassId] ?? { classPoints: 0, unlocked: true };
    cls.classPoints += def.rewards.cp;
    rt.snapshot.classes[rt.snapshot.activeClassId] = cls;

    if (def.rewards.factionRep) {
      rt.snapshot.reputations[def.rewards.factionRep.factionId] =
        (rt.snapshot.reputations[def.rewards.factionRep.factionId] ?? 0) + def.rewards.factionRep.amount;
    }
    if (def.rewards.itemIds) {
      for (const itemId of def.rewards.itemIds) {
        const spec = toItemSpec(itemId);
        if (!spec) continue;
        try {
          await this.deps.repo.acceptDrop({
            characterId: rt.characterId,
            dropId: `qreward:${questId}:${qState.completedCount}:${itemId}`,
            spec,
            qty: 1,
          });
        } catch {
          // Ignore if unique already owned or bag full
        }
      }
      const refreshed = await this.deps.repo.loadCharacter(rt.characterId);
      if (refreshed) rt.snapshot.inventory = refreshed.inventory;
    }
    this.recomputePlayerStats(rt, Date.now(), false);
    this.sendPrivateSync(rt);
  }

  private async handleShopBuy(rt: PlayerRuntime, itemId: string): Promise<void> {
    const def = ECONOMY_ITEMS[itemId];
    const spec = toItemSpec(itemId);
    if (!def || !spec || (def.goldPrice <= 0 && def.gemPrice <= 0)) {
      rt.client.send('action_error', { code: 'NOT_FOR_SALE', message: 'Item is not available for purchase.' });
      return;
    }
    const bal = await this.deps.repo.spendCurrency(
      rt.characterId,
      { gold: def.goldPrice, gems: def.gemPrice },
      `shop_buy:${itemId}`,
    );
    try {
      await this.deps.repo.acceptDrop({
        characterId: rt.characterId,
        dropId: `buy:${crypto.randomUUID()}`,
        spec,
        qty: 1,
      });
    } catch (err) {
      // Refund immediately if bag full or unique conflict
      await this.deps.repo.grantCurrency(rt.characterId, { gold: def.goldPrice, gems: def.gemPrice }, 'shop_refund');
      throw err;
    }
    rt.snapshot.gold = bal.gold;
    rt.snapshot.gems = bal.gems;
    const refreshed = await this.deps.repo.loadCharacter(rt.characterId);
    if (refreshed) rt.snapshot.inventory = refreshed.inventory;
    this.sendPrivateSync(rt);
  }

  private async handleMergeCraft(rt: PlayerRuntime, recipeId: string): Promise<void> {
    const recipe = MERGE_RECIPES[recipeId];
    if (!recipe) {
      rt.client.send('action_error', { code: 'UNKNOWN_RECIPE', message: 'Unknown merge recipe.' });
      return;
    }
    if (recipe.requiredFaction) {
      const pts = rt.snapshot.reputations[recipe.requiredFaction.factionId] ?? 0;
      if (repRankForPoints(pts) < recipe.requiredFaction.rank) {
        rt.client.send('action_error', {
          code: 'REP_REQUIRED',
          message: `Requires ${recipe.requiredFaction.factionId} Rank ${recipe.requiredFaction.rank}.`,
        });
        return;
      }
    }
    const outSpec = toItemSpec(recipe.outputItemId);
    if (!outSpec) return;

    const crafted = await this.deps.repo.mergeCraft({
      characterId: rt.characterId,
      recipeId: recipe.id,
      goldCost: recipe.goldCost,
      ingredients: recipe.ingredients,
      output: outSpec,
    });
    rt.snapshot.gold = crafted.gold;

    // Unlock Templar / Soulbinder class immediately if crafted class token!
    if (recipe.outputItemId === 'class_templar') {
      rt.snapshot.classes.templar = rt.snapshot.classes.templar ?? { classPoints: 0, unlocked: true };
      rt.snapshot.classes.templar.unlocked = true;
    } else if (recipe.outputItemId === 'class_soulbinder') {
      rt.snapshot.classes.soulbinder = rt.snapshot.classes.soulbinder ?? { classPoints: 0, unlocked: true };
      rt.snapshot.classes.soulbinder.unlocked = true;
    }

    const refreshed = await this.deps.repo.loadCharacter(rt.characterId);
    if (refreshed) rt.snapshot.inventory = refreshed.inventory;
    this.sendPrivateSync(rt);
  }

  private async handleBankTransfer(
    rt: PlayerRuntime,
    itemId: string,
    direction: 'to_bank' | 'to_bag',
    qty: number,
  ): Promise<void> {
    await this.deps.repo.transferBankItem(rt.characterId, itemId, direction, qty);
    const refreshed = await this.deps.repo.loadCharacter(rt.characterId);
    if (refreshed) rt.snapshot.inventory = refreshed.inventory;
    this.sendPrivateSync(rt);
  }

  private handleCellExit(rt: PlayerRuntime, exitId: string): void {
    const cell = this.mapDef.cells[rt.schema.cellId];
    const exit = cell?.exits.find((e) => e.id === exitId);
    if (!exit) return;

    if (exit.targetMap && exit.targetMap !== this.mapDef.id) {
      const resolved = this.deps.redis.resolveJoinTarget(exit.targetMap);
      if (resolved) {
        rt.client.send('room_transfer', {
          ...resolved,
          targetCell: exit.targetCell,
          targetPad: exit.targetPad,
        });
      }
      return;
    }

    const nextCell = this.mapDef.cells[exit.targetCell];
    if (!nextCell) return;
    const oldCellId = rt.schema.cellId;
    const pad = nextCell.pads[exit.targetPad] ?? Object.values(nextCell.pads)[0] ?? { x: 220, y: 605, facing: 1 as const };

    this.detachPlayerFromCellAoI(rt, oldCellId);
    rt.schema.cellId = nextCell.id;
    rt.schema.x = pad.x;
    rt.schema.y = pad.y;
    rt.schema.facing = pad.facing;
    rt.schema.targetId = '';
    rt.moveTarget = null;
    this.attachPlayerToCellAoI(rt, nextCell.id);
    this.updateDirectoryAndPresence(rt);
  }

  private handleNpcInteract(rt: PlayerRuntime, npcId: string): void {
    const cell = this.mapDef.cells[rt.schema.cellId];
    const npc = cell?.npcs.find((n) => n.id === npcId);
    if (!npc) return;
    if (npc.role === 'inn') {
      rt.schema.vitals.hp = rt.schema.vitals.maxHp;
      rt.schema.vitals.mp = MAX_MANA;
    }
    rt.client.send('npc_dialog', { npcId: npc.id, name: npc.name, role: npc.role });
  }

  private async handleChatSend(
    rt: PlayerRuntime,
    channel: 'zone' | 'party' | 'guild' | 'whisper',
    text: string,
    targetName: string | undefined,
    now: number,
  ): Promise<void> {
    if (!this.deps.redis.checkRateLimit(`${rt.sessionId}:chat`, 6, 4000, now)) {
      rt.client.send('action_error', { code: 'CHAT_RATE_LIMITED', message: 'Slow down chat messages.' });
      return;
    }

    const trimmed = text.trim();
    if (trimmed.startsWith('/')) {
      const [cmdRaw, ...rest] = trimmed.split(/\s+/);
      const cmd = cmdRaw!.toLowerCase();
      if (cmd === '/join' && rest[0]) {
        const resolved = this.deps.redis.resolveJoinTarget(rest[0]);
        if (!resolved) {
          rt.client.send('chat_message', { channel: 'system', from: 'System', text: `Unknown map: ${rest[0]}` });
          return;
        }
        rt.client.send('room_transfer', resolved);
        return;
      }
      if (cmd === '/goto' && rest[0]) {
        const found = this.deps.redis.findPlayerByName(rest[0]);
        if (!found) {
          rt.client.send('chat_message', { channel: 'system', from: 'System', text: `Player "${rest[0]}" not found.` });
          return;
        }
        const numMatch = found.instanceKey.match(/-(\d+)$/);
        const roomNumber = numMatch ? Number.parseInt(numMatch[1]!, 10) : 1;
        rt.client.send('room_transfer', {
          mapId: found.mapId,
          roomNumber,
          instanceKey: found.instanceKey,
          isPrivate: roomNumber >= 1000,
          targetCell: found.cellId,
        });
        return;
      }
      if (cmd === '/house') {
        const houseRoom = 5000 + (rt.characterId.charCodeAt(0) % 4000);
        rt.client.send('room_transfer', {
          mapId: 'citadel-hub',
          roomNumber: houseRoom,
          instanceKey: `citadel-hub-${houseRoom}`,
          isPrivate: true,
        });
        return;
      }
      if (cmd === '/dance' || cmd === '/wave') {
        rt.schema.anim = cmd === '/dance' ? 'emote_dance' : 'emote_wave';
        this.sendToCell(rt.schema.cellId, 'chat_message', {
          channel: 'emote',
          from: rt.snapshot.name,
          text: cmd === '/dance' ? 'breaks into a victory dance!' : 'waves warmly!',
        });
        return;
      }
      if (cmd === '/grantgems') {
        const amt = clamp(Number.parseInt(rest[0] ?? '500', 10) || 500, 1, 5000);
        const bal = await this.deps.repo.grantCurrency(rt.characterId, { gems: amt }, 'demo_cmd');
        rt.snapshot.gems = bal.gems;
        this.sendPrivateSync(rt);
        rt.client.send('chat_message', { channel: 'system', from: 'System', text: `Granted ${amt} Gems for testing.` });
        return;
      }
      if (cmd === '/w' && rest.length >= 2) {
        const [to, ...msgParts] = rest;
        this.deps.redis.publishChat({
          channel: 'whisper',
          fromName: rt.snapshot.name,
          targetName: to,
          text: msgParts.join(' '),
          sentAt: now,
        });
        rt.client.send('chat_message', { channel: 'whisper', from: `To ${to}`, text: msgParts.join(' ') });
        return;
      }
    }

    if (channel === 'zone') {
      this.sendToCell(rt.schema.cellId, 'chat_message', {
        channel: 'zone',
        from: rt.snapshot.name,
        text: trimmed,
        sentAt: now,
      });
    } else {
      this.deps.redis.publishChat({
        channel,
        fromName: rt.snapshot.name,
        targetName,
        partyId: rt.schema.partyId || undefined,
        guildTag: rt.schema.guildTag || undefined,
        text: trimmed,
        sentAt: now,
      });
    }
  }

  private handleCrossRoomChat(msg: CrossRoomMessage): void {
    for (const rt of this.playerRuntimes.values()) {
      if (msg.channel === 'whisper' && msg.targetName && rt.snapshot.name.toLowerCase() === msg.targetName.toLowerCase()) {
        rt.client.send('chat_message', { channel: 'whisper', from: msg.fromName, text: msg.text, sentAt: msg.sentAt });
      } else if (msg.channel === 'party' && msg.partyId && rt.schema.partyId === msg.partyId) {
        rt.client.send('chat_message', { channel: 'party', from: msg.fromName, text: msg.text, sentAt: msg.sentAt });
      } else if (msg.channel === 'guild' && msg.guildTag && rt.schema.guildTag === msg.guildTag) {
        rt.client.send('chat_message', { channel: 'guild', from: msg.fromName, text: msg.text, sentAt: msg.sentAt });
      }
    }
  }

  private handlePartyAction(rt: PlayerRuntime, action: 'invite' | 'accept' | 'leave', targetName?: string): void {
    if (action === 'leave') {
      this.leaveParty(rt);
      return;
    }
    if (action === 'invite' && targetName) {
      const target = [...this.playerRuntimes.values()].find(
        (p) => p.snapshot.name.toLowerCase() === targetName.toLowerCase(),
      );
      if (!target || target.sessionId === rt.sessionId) return;
      if (!rt.schema.partyId) {
        const pid = `party_${crypto.randomUUID().slice(0, 8)}`;
        rt.schema.partyId = pid;
        this.parties.set(pid, new Set([rt.sessionId]));
      }
      target.partyInviteFrom = rt.schema.partyId;
      target.client.send('party_invite', { from: rt.snapshot.name, partyId: rt.schema.partyId });
      return;
    }
    if (action === 'accept' && rt.partyInviteFrom) {
      const members = this.parties.get(rt.partyInviteFrom);
      if (!members || members.size >= MAX_PARTY_SIZE) return;
      this.leaveParty(rt);
      members.add(rt.sessionId);
      rt.schema.partyId = rt.partyInviteFrom;
      rt.partyInviteFrom = null;
      this.updateDirectoryAndPresence(rt);
    }
  }

  private leaveParty(rt: PlayerRuntime): void {
    const pid = rt.schema.partyId;
    if (!pid) return;
    const members = this.parties.get(pid);
    if (members) {
      members.delete(rt.sessionId);
      if (members.size === 0) this.parties.delete(pid);
    }
    rt.schema.partyId = '';
  }

  private handleInspectPlayer(rt: PlayerRuntime, targetSessionId: string): void {
    const target = this.playerRuntimes.get(targetSessionId);
    if (!target) return;
    rt.client.send('inspect_result', {
      sessionId: target.sessionId,
      name: target.snapshot.name,
      level: target.snapshot.level,
      classId: target.snapshot.activeClassId,
      classRank: target.schema.vitals.classRank,
      equipped: target.snapshot.equipped,
      enhancements: target.snapshot.enhancements,
      derivedStats: target.derived,
      appearance: target.snapshot.appearance,
    });
  }

  /**
   * 10 Hz Authoritative Simulation Tick:
   * Movement, Aura pruning, DoT/HoT ticks (non-crit DoT invariant), Auto-Attacks,
   * Monster AI with Taunt override, 3-Phase Raid Boss Telegraphs, and Respawns.
   */
  private simulationTick(dtMs: number): void {
    const tickStart = performance.now();
    const now = Date.now();
    this.state.serverTimeMs = now;
    const dtSec = dtMs / 1000;

    // 1. Update Players
    for (const rt of this.playerRuntimes.values()) {
      // Respawn check
      if (rt.schema.vitals.dead) {
        if (now >= rt.respawnAt) {
          const cell = this.mapDef.cells[rt.schema.cellId]!;
          const pad = cell.pads.Spawn ?? cell.pads.Enter ?? Object.values(cell.pads)[0]!;
          rt.schema.x = pad.x;
          rt.schema.y = pad.y;
          rt.schema.vitals.dead = false;
          rt.schema.vitals.hp = rt.schema.vitals.maxHp;
          rt.schema.vitals.mp = MAX_MANA;
          rt.schema.anim = 'idle';
        }
        continue;
      }

      // Smooth walkmesh movement
      if (rt.moveTarget) {
        const dx = rt.moveTarget.x - rt.schema.x;
        const dy = rt.moveTarget.y - rt.schema.y;
        const dist = Math.hypot(dx, dy);
        const step = MOVE_SPEED_PX_PER_SEC * dtSec;
        if (dist <= step) {
          rt.schema.x = rt.moveTarget.x;
          rt.schema.y = rt.moveTarget.y;
          rt.moveTarget = null;
          if (rt.schema.anim === 'run') rt.schema.anim = 'idle';
        } else {
          rt.schema.x += (dx / dist) * step;
          rt.schema.y += (dy / dist) * step;
        }
      }

      // Prune expired player auras
      if (pruneExpiredAuras(rt.auras, now).length > 0) {
        this.recomputePlayerStats(rt, now, false);
        syncSchemaAuras(rt.schema.auras, rt.auras, now);
      }

      // Combat timeout & out-of-combat passive regen
      const inCombat = now < rt.inCombatUntil;
      if (rt.schema.vitals.inCombat !== inCombat) {
        rt.schema.vitals.inCombat = inCombat;
      }

      if (now - rt.lastDotHotTickAt >= 1000) {
        rt.lastDotHotTickAt = now;
        // HoT ticks
        for (const a of rt.auras.values()) {
          if (a.kind === 'HOT' && a.tickPower && a.nextTickAt && now >= a.nextTickAt) {
            a.nextTickAt = now + 2000;
            rt.schema.vitals.hp = Math.min(rt.schema.vitals.maxHp, rt.schema.vitals.hp + a.tickPower);
            this.sendToCell(rt.schema.cellId, 'combat_event', {
              kind: 'heal',
              sourceId: a.sourceId,
              targetId: rt.sessionId,
              amount: a.tickPower,
              label: a.name,
            });
          }
        }
        // Out-of-combat regen
        if (!inCombat) {
          rt.schema.vitals.hp = Math.min(rt.schema.vitals.maxHp, rt.schema.vitals.hp + Math.round(rt.schema.vitals.maxHp * 0.08));
          rt.schema.vitals.mp = clampMana(rt.schema.vitals.mp + 10);
        }
      }

      // Drop expiry cleanup
      for (const [did, d] of rt.pendingDrops.entries()) {
        if (d.expiresAt <= now) rt.pendingDrops.delete(did);
      }
    }

    // 2. Resolve active Raid Boss Telegraphs
    for (const [tid, tg] of this.telegraphs.entries()) {
      if (now < tg.resolvesAt) continue;
      this.resolveTelegraph(tg, now);
      this.telegraphs.delete(tid);
      this.state.telegraphs.delete(tid);
      for (const p of this.playerRuntimes.values()) {
        if (p.schema.cellId === tg.cellId) p.client.view?.remove(tg.schema);
      }
    }

    // 3. Update Monsters & Raid Boss AI
    for (const m of this.monsterRuntimes.values()) {
      if (m.schema.dead) {
        if (now >= m.respawnAt) {
          m.schema.dead = false;
          m.schema.hp = m.def.maxHp;
          m.schema.phase = 1;
          m.schema.x = m.spawnX;
          m.schema.y = m.spawnY;
          m.threatTable.clear();
          m.auras.clear();
        }
        continue;
      }

      if (pruneExpiredAuras(m.auras, now).length > 0) {
        syncSchemaAuras(m.schema.auras, m.auras, now);
      }

      // Monster DoT ticks (guaranteed non-crit via resolveDotTick)
      if (now - m.lastDotTickAt >= 500) {
        m.lastDotTickAt = now;
        const mStats = monsterDerivedStats(m.def, m.auras, now);
        for (const a of m.auras.values()) {
          if (a.kind === 'DOT' && a.tickPower && a.nextTickAt && now >= a.nextTickAt) {
            a.nextTickAt = now + 2000;
            const dotRes = resolveDotTick(a.tickPower, a.stacks, mStats);
            m.schema.hp = Math.max(0, m.schema.hp - dotRes.damage);
            this.deps.metrics.totalCombatEvents += 1;
            this.sendToCell(m.cellId, 'combat_event', {
              kind: 'dot',
              sourceId: a.sourceId,
              targetId: m.id,
              amount: dotRes.damage,
              crit: false,
              label: a.name,
            });
            if (m.schema.hp <= 0 && !m.schema.dead) {
              void this.handleMonsterDeath(m, now);
              break;
            }
          }
        }
        if (m.schema.dead) continue;
      }

      // Select target (TAUNT/FOCUS overrides threat table!)
      const livingInCell = new Set<string>();
      for (const p of this.playerRuntimes.values()) {
        if (!p.schema.vitals.dead && p.schema.cellId === m.cellId) livingInCell.add(p.sessionId);
      }
      const targetSid = resolveMonsterTarget(m.auras, m.threatTable, livingInCell, now);
      m.schema.targetSessionId = targetSid ?? '';
      if (!targetSid) continue;

      const targetPlayer = this.playerRuntimes.get(targetSid);
      if (!targetPlayer) continue;
      if (hasAuraKind(m.auras, 'STUN', now)) continue;

      // Raid Boss Telegraph & Nuke Mechanics (Malakor)
      if (m.def.isRaidBoss) {
        if (now >= m.nextTelegraphAt) {
          m.nextTelegraphAt = now + (m.schema.phase >= 3 ? 5500 : 7500);
          this.spawnTelegraph(m, 'ground_aoe', 'Rift Collapse — MOVE!', targetPlayer.schema.x, targetPlayer.schema.y, 145, now + 2200);
        }
        if (m.schema.phase >= 2 && now >= m.nextNukeAt) {
          m.nextNukeAt = now + (m.schema.phase >= 3 ? 11000 : 15000);
          this.spawnTelegraph(m, 'nuke_cleave', 'Oblivion Cleave — TAUNT or DODGE!', m.schema.x, m.schema.y, 999, now + 2500);
        }
      }

      // Regular Monster Attack
      if (now >= m.nextAttackAt) {
        const mStats = monsterDerivedStats(m.def, m.auras, now);
        m.nextAttackAt = now + effectiveCooldownMs(m.def.attackMs, mStats.haste);
        this.applyMonsterHitToPlayer(m, targetPlayer, 1.0, false, now);
      }
    }

    this.deps.metrics.recordTickMs(performance.now() - tickStart);
  }

  private spawnTelegraph(
    m: MonsterRuntime,
    kind: 'ground_aoe' | 'nuke_cleave',
    label: string,
    x: number,
    y: number,
    radius: number,
    resolvesAt: number,
  ): void {
    const id = `tg_${crypto.randomUUID().slice(0, 8)}`;
    const schema = new TelegraphSchema({ id, cellId: m.cellId, kind, label, x, y, radius, resolvesAt });
    this.state.telegraphs.set(id, schema);
    this.telegraphs.set(id, { id, monsterId: m.id, cellId: m.cellId, kind, label, x, y, radius, resolvesAt, schema });
    for (const p of this.playerRuntimes.values()) {
      if (p.schema.cellId === m.cellId) p.client.view?.add(schema);
    }
  }

  private resolveTelegraph(tg: ActiveTelegraph, now: number): void {
    const m = this.monsterRuntimes.get(tg.monsterId);
    if (!m || m.schema.dead) return;

    if (tg.kind === 'ground_aoe') {
      for (const p of this.playerRuntimes.values()) {
        if (p.schema.cellId !== tg.cellId || p.schema.vitals.dead) continue;
        if (Math.hypot(p.schema.x - tg.x, p.schema.y - tg.y) <= tg.radius) {
          this.applyMonsterHitToPlayer(m, p, 2.2, true, now);
        }
      }
      return;
    }

    // Oblivion Cleave nuke: if Taunted, focuses only the Taunt holder (survivable by Tank DR / Rogue Dodge);
    // if untaunted, splashes massive 3.0x raid wipe damage to everyone in cell!
    const taunt = hasAuraKind(m.auras, 'TAUNT', now);
    if (taunt) {
      const tank = this.playerRuntimes.get(taunt.sourceId);
      if (tank && !tank.schema.vitals.dead && tank.schema.cellId === tg.cellId) {
        this.applyMonsterHitToPlayer(m, tank, 2.8, false, now);
        return;
      }
    }
    for (const p of this.playerRuntimes.values()) {
      if (p.schema.cellId === tg.cellId && !p.schema.vitals.dead) {
        this.applyMonsterHitToPlayer(m, p, 3.0, false, now);
      }
    }
  }

  private applyMonsterHitToPlayer(
    m: MonsterRuntime,
    rt: PlayerRuntime,
    skillMult: number,
    unavoidable: boolean,
    now: number,
  ): void {
    const mStats = monsterDerivedStats(m.def, m.auras, now);
    const res = resolveHit(
      {
        attackerStats: mStats,
        targetStats: rt.derived,
        weaponMinDmg: m.def.minDmg,
        weaponMaxDmg: m.def.maxDmg,
        damageType: 'physical',
        skillMult,
        unavoidable,
      },
      rt.schema.vitals.mp,
    );

    rt.inCombatUntil = now + COMBAT_TIMEOUT_MS;
    rt.schema.vitals.inCombat = true;
    const classDef = CLASSES[rt.snapshot.activeClassId] ?? CLASSES.vanguard!;
    this.deps.metrics.totalCombatEvents += 1;

    if (res.dodged) {
      const dodgeGain = computeManaModelGain(classDef.manaModel, 'dodge', 0, rt.schema.vitals.maxHp);
      rt.schema.vitals.mp = clampMana(rt.schema.vitals.mp + dodgeGain.manaDelta);
      if (dodgeGain.hpDelta > 0) {
        rt.schema.vitals.hp = Math.min(rt.schema.vitals.maxHp, rt.schema.vitals.hp + dodgeGain.hpDelta);
      }
      this.sendToCell(rt.schema.cellId, 'combat_event', {
        kind: 'dodge',
        sourceId: m.id,
        targetId: rt.sessionId,
        amount: 0,
      });
      return;
    }

    if (res.manaSpentByShield > 0) {
      rt.schema.vitals.mp = clampMana(rt.schema.vitals.mp - res.manaSpentByShield);
    }

    rt.schema.vitals.hp = Math.max(0, rt.schema.vitals.hp - res.finalDamage);
    const hitGain = computeManaModelGain(classDef.manaModel, 'damaged', res.finalDamage, rt.schema.vitals.maxHp);
    rt.schema.vitals.mp = clampMana(rt.schema.vitals.mp + hitGain.manaDelta);

    this.triggerForgePerks(rt, 'damaged', res.finalDamage, now);

    this.sendToCell(rt.schema.cellId, 'combat_event', {
      kind: res.crit ? 'crit' : 'damage',
      sourceId: m.id,
      targetId: rt.sessionId,
      amount: res.finalDamage,
      crit: res.crit,
    });

    if (rt.schema.vitals.hp <= 0) {
      rt.schema.vitals.dead = true;
      rt.schema.anim = 'death';
      rt.moveTarget = null;
      rt.respawnAt = now + PLAYER_RESPAWN_MS;
    }
  }
}
