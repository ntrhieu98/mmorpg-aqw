import crypto from 'node:crypto';
import { performance } from 'node:perf_hooks';
import { Room, type Client } from '@colyseus/core';
import { StateView } from '@colyseus/schema';
import {
  CLASSES,
  ClientIntentSchema,
  ECONOMY_ITEMS,
  FACTIONS,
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
  questTurnInNpcId,
  computeManaModelGain,
  effectiveCooldownMs,
  effectiveGcdMs,
  evaluateForgePerkProc,
  hasAuraKind,
  levelRequiredMessage,
  pruneExpiredAuras,
  questGems,
  questLock,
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
  type QuestDef,
  type SkillDef,
  type WorldMapCellDef,
  type WorldMapDef,
  type ChatMessagePayload,
} from '@aethelore/shared';
import { EconomyError, type CharacterProgressPatch, type CharacterSnapshot, type GameRepository, type ItemSpec } from '@aethelore/db';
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
import { CharacterSession } from '../services/character-session.js';
import { chatEvidence } from '../services/chat-evidence.js';
import type { StructuredLogger } from '../services/logger.js';
import { PublicError, internalCause, publicMessage } from '../services/public-error.js';
import { PRIVATE_ROOM_MIN, type CrossRoomMessage, type PlayerPresenceEntry, type RedisBus } from '../services/redis-bus.js';
import { SocialService, type SocialPlayer } from '../services/social.js';

export interface ZoneRoomDeps {
  repo: GameRepository;
  auth: AuthService;
  redis: RedisBus;
  metrics: MetricsCollector;
  logger: StructuredLogger;
  /** Enables chat commands that create currency; never turn on for a public server. */
  devCommands: boolean;
  autosaveMs?: number;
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
}

export interface ZoneJoinOptions {
  token?: string;
  targetCell?: string;
  targetPad?: string;
  mapId?: string;
  instanceKey?: string;
  roomNumber?: number;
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
  /**
   * The monster the server keeps swinging at, or '' when the loop is off. The timer is slot 1 of skillCooldowns.
   * While it is set, moveTarget is the loop's own run to that monster: a move by hand turns the loop off.
   */
  autoAttackTargetId: string;
  inCombatUntil: number;
  respawnAt: number;
  perkIcds: Map<ForgePerkId, number>;
  pendingDrops: Map<string, PendingDrop>;
  moveTarget: { x: number; y: number } | null;
  lastDotHotTickAt: number;
  partyInviteFrom: { partyId: string; inviterId: string } | null;
  session: CharacterSession;
  /** Tail of this player's save queue: saves and quest payouts run one at a time, in order. */
  saveQueue: Promise<unknown>;
  /** Kill gold not yet confirmed by the database, by idempotency key. */
  unpaidGold: Map<string, { gold: number; monsterId: string }>;
  ending: Promise<void> | null;
  guildId: SocialPlayer['guildId'];
  socialSeq: SocialPlayer['socialSeq'];
  socialApplied: SocialPlayer['socialApplied'];
  blocked: SocialPlayer['blocked'];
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
const AUTOSAVE_MS = 30_000;
const CLOSE_CODE_SESSION_REPLACED = 4100;
// Second phase of a solo boss: one dodgeable ground slam on a fixed beat
const SOLO_SLAM_HP_RATIO = 0.5;
const SOLO_SLAM_FIRST_MS = 500;
const SOLO_SLAM_EVERY_MS = 2200;
const SOLO_SLAM_WARNING_MS = 1900;
const SOLO_SLAM_RADIUS = 145;
const SOLO_SLAM_DAMAGE_MULT = 7;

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

function clampToWalkBounds(cell: WorldMapCellDef, x: number, y: number): { x: number; y: number } {
  const bounds = getWalkBounds(cell);
  return { x: clamp(x, bounds.minX, bounds.maxX), y: clamp(y, bounds.minY, bounds.maxY) };
}

function distanceTo(from: { x: number; y: number }, target: MonsterRuntime): number {
  return Math.hypot(target.schema.x - from.x, target.schema.y - from.y);
}

function inSkillRange(from: { x: number; y: number }, target: MonsterRuntime, skill: SkillDef): boolean {
  return distanceTo(from, target) <= skill.range + 45;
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

const GEAR_SLOTS = ['weapon', 'armor', 'helm', 'cape', 'pet'] as const;
type GearSlot = (typeof GEAR_SLOTS)[number];

/** Empties the slots whose item is not in the bag, and returns them. */
function unequipMissing(snapshot: CharacterSnapshot): GearSlot[] {
  const missing = GEAR_SLOTS.filter((slot) => {
    const itemId = snapshot.equipped[slot];
    return itemId && !snapshot.inventory.some((i) => i.itemId === itemId && i.location === 'bag' && i.qty > 0);
  });
  for (const slot of missing) snapshot.equipped[slot] = null;
  return missing;
}

function unlockClassFromToken(snapshot: CharacterSnapshot, itemId: string): void {
  const classId = ECONOMY_ITEMS[itemId]?.unlockClassId;
  if (classId) snapshot.classes[classId] = { classPoints: 0, ...snapshot.classes[classId], unlocked: true };
}

/** Returns whether the level went up. */
function addXp(snapshot: CharacterSnapshot, xp: number): boolean {
  const before = snapshot.level;
  if (before >= LEVEL_CAP) return false;
  snapshot.xp += xp;
  while (snapshot.level < LEVEL_CAP && snapshot.xp >= xpToNextLevel(snapshot.level)) {
    snapshot.xp -= xpToNextLevel(snapshot.level);
    snapshot.level += 1;
  }
  if (snapshot.level >= LEVEL_CAP) snapshot.xp = 0;
  return snapshot.level > before;
}

/**
 * Applied to a copy when saving the payout, then to the live snapshot once the payout is committed.
 * Returns whether the level went up.
 */
function applyQuestCompletion(snapshot: CharacterSnapshot, def: QuestDef, classId: string, completed: CharacterSnapshot['quests'][string]): boolean {
  snapshot.quests[def.id] = completed;
  const cls = snapshot.classes[classId] ?? { classPoints: 0, unlocked: true };
  cls.classPoints += def.rewards.cp;
  snapshot.classes[classId] = cls;
  if (def.rewards.factionRep) {
    const { factionId, amount } = def.rewards.factionRep;
    snapshot.reputations[factionId] = (snapshot.reputations[factionId] ?? 0) + amount;
  }
  return addXp(snapshot, def.rewards.xp);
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
  private social!: SocialService<PlayerRuntime>;
  private monsterSeq = 0;
  private autosaving = false;

  /**
   * Keys of the rooms that are open. Colyseus opens another room when the matching one is full, or when a client asks for one.
   * shortcut: per process, move to a shared store before running several game servers.
   */
  private static readonly openKeys = new Set<string>();

  override onCreate(options: ZoneCreateOptions): void {
    if (!globalDeps) throw new Error('ZoneRoom dependencies not configured');
    this.deps = globalDeps;

    // The first player to join sends these. Players are matched by instanceKey, so a key that does not
    // belong to its map and number would send everyone after them to the wrong place.
    const { mapId = '', roomNumber = 0, instanceKey } = options;
    if (
      !Object.hasOwn(WORLD_MAPS, mapId) ||
      !Number.isSafeInteger(roomNumber) ||
      roomNumber < 1 ||
      instanceKey !== `${mapId}-${roomNumber}`
    ) {
      throw new PublicError('Unknown room');
    }
    if (ZoneRoom.openKeys.has(instanceKey)) throw new PublicError('This room is full');
    this.mapDef = WORLD_MAPS[mapId]!;
    this.roomNumber = roomNumber;
    this.isPrivate = roomNumber >= PRIVATE_ROOM_MIN;
    this.instanceKey = instanceKey;
    // Public directory uses mapDef.publicCap for overflow routing; allow up to 40 for private/load-test rooms
    this.maxClients = this.isPrivate ? Math.max(this.mapDef.publicCap, 40) : this.mapDef.publicCap;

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

    this.social = new SocialService<PlayerRuntime>(this.deps, {
      players: () => this.playerRuntimes.values(),
      isPresent: (rt) => this.playerRuntimes.get(rt.sessionId) === rt,
      presenceChanged: (rt) => this.updateDirectoryAndPresence(rt),
      hasLevel: (rt, level) => this.hasLevel(rt, level),
      enqueueSave: (rt, task) => this.enqueueSave(rt, task),
      goldChanged: (rt) => {
        if (!rt.ending) this.sendPrivateSync(rt);
      },
      transfer: (rt, to) => this.transferToPlayer(rt, to),
      cancelPartyInvites: (characterId, otherId) => this.cancelPartyInvites(characterId, otherId),
    });
    this.unsubscribeChat = this.deps.redis.onChat((msg) => this.handleCrossRoomChat(msg));
    ZoneRoom.openKeys.add(this.instanceKey);

    this.onMessage('intent', (client, raw) => {
      void this.handleClientIntent(client, raw);
    });

    // 10 Hz authoritative simulation loop
    this.setTimestep((dtMs) => this.simulationTick(dtMs), 100);
    this.clock.setInterval(() => void this.autosave(), this.deps.autosaveMs ?? AUTOSAVE_MS);
    this.deps.logger.info('room_created', { instanceKey: this.instanceKey, mapId: this.mapDef.id, isPrivate: this.isPrivate });
  }

  override async onAuth(_client: Client, options: ZoneJoinOptions): Promise<AuthResult> {
    try {
      // Guests are created only by the REST route, which limits them per address
      const payload = options.token ? this.deps.auth.verifyToken(options.token) : null;
      if (!payload) throw new PublicError('Invalid auth token');
      const existing = await this.deps.repo.loadCharacter(payload.characterId);
      if (!existing) throw new PublicError('Character not found');
      return { accountId: payload.accountId, characterId: payload.characterId };
    } catch (err) {
      throw this.toJoinError(err);
    }
  }

  override async onJoin(client: Client, options: ZoneJoinOptions, auth: AuthResult): Promise<void> {
    const session = new CharacterSession(auth.characterId);
    try {
      await session.claim();
      const snapshot = await this.deps.repo.loadCharacter(auth.characterId);
      if (!snapshot) throw new PublicError('Failed to load character');
      if (snapshot.level < this.mapDef.minLevel) throw new PublicError(levelRequiredMessage(this.mapDef.minLevel));
      // The token is saved when crafted, the unlock only with the next progress save
      for (const { itemId } of snapshot.inventory) unlockClassFromToken(snapshot, itemId);
      unequipMissing(snapshot);
      // Before the player is registered, so no blocked chat gets through while the friend list still loads
      const blocked = new Set(await this.deps.repo.social.blockedIds(auth.characterId));
      session.assertCurrent();
      this.enterZone(client, options, auth, snapshot, session, blocked);
    } catch (err) {
      // Once userData is set, onLeave ends the session instead, after saving
      if (!client.userData) session.release();
      throw this.toJoinError(err);
    }
  }

  /** Colyseus sends the message of an error thrown while joining to the client. */
  private toJoinError(err: unknown): Error {
    const message = publicMessage(err);
    if (!message) this.deps.logger.error('join_failed', { instanceKey: this.instanceKey, error: internalCause(err) });
    return new Error(message ?? 'Could not join the room, please try again');
  }

  private enterZone(
    client: Client,
    options: ZoneJoinOptions,
    auth: AuthResult,
    snapshot: CharacterSnapshot,
    session: CharacterSession,
    blocked: Set<string>,
  ): void {
    const cellId =
      options.targetCell && Object.hasOwn(this.mapDef.cells, options.targetCell) ? options.targetCell : this.mapDef.startCell;
    const cellDef = this.mapDef.cells[cellId]!;
    const pad =
      (options.targetPad && Object.hasOwn(cellDef.pads, options.targetPad) && cellDef.pads[options.targetPad]) ||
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
      autoAttackTargetId: '',
      inCombatUntil: 0,
      respawnAt: 0,
      perkIcds: new Map(),
      pendingDrops: new Map(),
      moveTarget: null,
      lastDotHotTickAt: Date.now(),
      partyInviteFrom: null,
      session,
      saveQueue: Promise.resolve(),
      unpaidGold: new Map(),
      ending: null,
      guildId: '',
      socialSeq: 0,
      socialApplied: 0,
      blocked,
    };

    this.recomputePlayerStats(rt, Date.now(), true);
    this.state.players.set(client.sessionId, playerSchema);
    this.playerRuntimes.set(client.sessionId, rt);
    client.userData = rt;
    session.onEvicted = () => {
      client.send('chat_message', { channel: 'system', from: 'System', text: 'This character signed in from another session.' });
      void this.endSession(rt);
      client.leave(CLOSE_CODE_SESSION_REPLACED, 'Signed in from another session');
    };

    // Initialize Colyseus 0.18 Cell-scoped StateView AoI
    client.view = new StateView();
    this.attachPlayerToCellAoI(rt, cellId);

    this.updateDirectoryAndPresence(rt);
    this.sendPrivateSync(rt);
    // Only now that the runtime is registered, so a kick during a map change is not missed
    void this.social.reload(rt);
    this.sendToCell(cellId, 'system_notice', {
      text: `${snapshot.name} entered ${cellDef.title}.`,
    });
  }

  override async onLeave(client: Client): Promise<void> {
    // Not looked up in playerRuntimes: an evicted player is already gone from there but may still be saving
    const rt = client.userData as PlayerRuntime | undefined;
    if (rt) await this.endSession(rt);
  }

  private endSession(rt: PlayerRuntime): Promise<void> {
    return (rt.ending ??= this.removeAndSave(rt));
  }

  private async removeAndSave(rt: PlayerRuntime): Promise<void> {
    this.playerRuntimes.delete(rt.sessionId);
    this.state.players.delete(rt.sessionId);
    try {
      this.detachPlayerFromCellAoI(rt, rt.schema.cellId);
      this.leaveParty(rt);
      this.deps.redis.clearRateLimit(rt.sessionId);
      this.deps.redis.removePlayerPresence(rt.snapshot.name, rt.sessionId);
      this.deps.redis.updateRoomDirectory({
        instanceKey: this.instanceKey,
        mapId: this.mapDef.id,
        roomNumber: this.roomNumber,
        isPrivate: this.isPrivate,
        clients: this.playerRuntimes.size,
        publicCap: this.mapDef.publicCap,
      });
    } catch (err) {
      // Must not stop the save and release below, or the character could not join again
      this.deps.logger.error('player_cleanup_failed', {
        characterId: rt.characterId,
        instanceKey: this.instanceKey,
        error: internalCause(err),
      });
    }

    await this.persistPlayer(rt);
    await this.payKillGold(rt);
    // shortcut: gold still unconfirmed here is only logged (at a crash not even that); store it durably if outages outlast a session
    for (const [idempotencyKey, { gold, monsterId }] of rt.unpaidGold) {
      this.deps.logger.error('kill_gold_unconfirmed', { characterId: rt.characterId, monsterId, gold, idempotencyKey });
    }
    rt.session.release();
  }

  override onDispose(): void {
    // Also runs when onCreate refused the room, which must not unlist a real one or free its key
    if (!this.unsubscribeChat) return;
    this.unsubscribeChat();
    ZoneRoom.openKeys.delete(this.instanceKey);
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

  /** The one way a line written by a player reaches another, so the block list and report evidence cannot be skipped. */
  private deliverChat(rt: PlayerRuntime, msg: ChatMessagePayload & { fromId: string }): void {
    if (rt.blocked.has(msg.fromId)) return;
    rt.client.send('chat_message', msg);
    if (msg.fromId === rt.characterId) return;
    chatEvidence.record(rt.characterId, msg.fromId, { channel: msg.channel, text: msg.text, sentAt: msg.sentAt ?? Date.now() });
  }

  private deliverChatToCell(cellId: string, msg: ChatMessagePayload & { fromId: string }): void {
    for (const rt of this.playerRuntimes.values()) {
      if (rt.schema.cellId === cellId) this.deliverChat(rt, msg);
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

  private progressPatch(rt: PlayerRuntime, snapshot: CharacterSnapshot): CharacterProgressPatch {
    return {
      level: snapshot.level,
      xp: snapshot.xp,
      activeClassId: snapshot.activeClassId,
      currentMapId: this.mapDef.id,
      currentCellId: rt.schema.cellId,
      appearance: snapshot.appearance,
      equipped: snapshot.equipped,
      enhancements: snapshot.enhancements,
      classes: snapshot.classes,
      quests: snapshot.quests,
      reputations: snapshot.reputations,
    };
  }

  private enqueueSave<T>(rt: PlayerRuntime, task: () => Promise<T>): Promise<T> {
    const run = rt.saveQueue.then(task);
    rt.saveQueue = run.catch(() => undefined);
    return run;
  }

  private async persistPlayer(rt: PlayerRuntime): Promise<void> {
    try {
      await this.enqueueSave(rt, () => this.deps.repo.saveCharacterProgress(rt.characterId, this.progressPatch(rt, rt.snapshot)));
    } catch (err) {
      this.deps.logger.error('character_save_failed', {
        characterId: rt.characterId,
        instanceKey: this.instanceKey,
        error: internalCause(err),
      });
    }
  }

  /** Never rejects. A failed payment stays owed under the same key, so retrying it cannot pay twice. */
  private async payKillGold(rt: PlayerRuntime): Promise<void> {
    if (rt.unpaidGold.size === 0) return;
    await this.enqueueSave(rt, async () => {
      for (const [key, { gold, monsterId }] of rt.unpaidGold) {
        try {
          const bal = await this.deps.repo.grantCurrency(rt.characterId, { gold }, `kill:${monsterId}`, key);
          rt.unpaidGold.delete(key);
          rt.snapshot.gold = bal.gold;
          rt.snapshot.gems = bal.gems;
          if (!rt.ending) this.sendPrivateSync(rt);
        } catch (err) {
          this.deps.logger.error('kill_gold_failed', { characterId: rt.characterId, monsterId, gold, error: internalCause(err) });
          return;
        }
      }
    });
  }

  private async autosave(): Promise<void> {
    if (this.autosaving) return;
    this.autosaving = true;
    // One player at a time, so a full room does not take every database connection
    for (const rt of [...this.playerRuntimes.values()]) {
      // After the final save another session may own this character
      if (rt.ending) continue;
      await this.persistPlayer(rt);
      await this.payKillGold(rt);
    }
    this.autosaving = false;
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

    const { armor, helm, cape } = rt.snapshot.equipped;
    const gear = [armor, helm, cape].flatMap((itemId) => (itemId && ECONOMY_ITEMS[itemId]) || []);
    rt.derived = computeDerivedStats({
      gear,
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
          this.handleMoveTo(rt, intent.x, intent.y, now);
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
          this.handleCellExit(rt, intent.exitId, now);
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
        case 'social_refresh':
        case 'friend_request':
        case 'friend_action':
        case 'guild_create':
        case 'guild_invite':
        case 'guild_answer':
        case 'guild_member_action':
        case 'guild_leave':
        case 'guild_disband':
        case 'block_player':
        case 'unblock_player':
        case 'report_player':
          await this.social.handle(rt, intent);
          break;
      }
    } catch (err) {
      const code = err instanceof EconomyError ? err.code : 'ACTION_FAILED';
      const message = publicMessage(err);
      if (!message) {
        this.deps.logger.error('intent_failed', { characterId: rt.characterId, intent: intent.type, error: internalCause(err) });
      }
      client.send('action_error', { code, message: message ?? 'Something went wrong, please try again' });
    }
  }

  private handleMoveTo(rt: PlayerRuntime, x: number, y: number, now: number): void {
    // Silent: a held movement key sends this several times a second
    if (rt.schema.vitals.dead || hasAuraKind(rt.auras, 'STUN', now)) return;
    const cell = this.mapDef.cells[rt.schema.cellId];
    if (!cell) return;
    rt.autoAttackTargetId = '';
    this.startRun(rt, clampToWalkBounds(cell, x, y));
  }

  private startRun(rt: PlayerRuntime, spot: { x: number; y: number }): void {
    rt.moveTarget = spot;
    if (Math.abs(spot.x - rt.schema.x) > 4) {
      rt.schema.facing = spot.x >= rt.schema.x ? 1 : -1;
    }
    rt.schema.anim = 'run';
  }

  private stopRun(rt: PlayerRuntime): void {
    rt.moveTarget = null;
    if (rt.schema.anim === 'run') rt.schema.anim = 'idle';
  }

  private stopAutoAttack(rt: PlayerRuntime): void {
    if (!rt.autoAttackTargetId) return;
    rt.autoAttackTargetId = '';
    this.stopRun(rt);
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

  /** Tells the player which level is needed when theirs is too low. */
  private hasLevel(rt: PlayerRuntime, minLevel = 1): boolean {
    if (rt.snapshot.level >= minLevel) return true;
    rt.client.send('action_error', { code: 'LEVEL_REQUIRED', message: levelRequiredMessage(minLevel) });
    return false;
  }

  private handleEquipItem(rt: PlayerRuntime, itemId: string): void {
    const def = ECONOMY_ITEMS[itemId];
    if (!def) return;
    const owned = rt.snapshot.inventory.some((i) => i.itemId === itemId && i.location === 'bag' && i.qty > 0);
    if (!owned) {
      rt.client.send('action_error', { code: 'NOT_OWNED', message: 'Item must be in Bag to equip.' });
      return;
    }
    if (!this.hasLevel(rt, def.minLevel)) return;
    if (def.category === 'weapon' || def.category === 'armor' || def.category === 'helm' || def.category === 'cape' || def.category === 'pet') {
      rt.snapshot.equipped[def.category] = itemId;
      if (def.category === 'weapon') rt.schema.appearance.weaponId = itemId;
      if (def.category === 'armor') rt.schema.appearance.armorId = itemId;
      if (def.category === 'helm') rt.schema.appearance.helmId = itemId;
      if (def.category === 'cape') rt.schema.appearance.capeId = itemId;
      if (def.category === 'pet') rt.schema.appearance.petId = itemId;
      this.recomputePlayerStats(rt, Date.now());
      this.sendPrivateSync(rt);
    }
  }

  private handleUnequipSlot(rt: PlayerRuntime, slot: GearSlot): void {
    rt.snapshot.equipped[slot] = null;
    rt.schema.appearance[`${slot}Id`] = '';
    this.recomputePlayerStats(rt, Date.now());
    this.sendPrivateSync(rt);
  }

  /** Reloads the bag and takes off worn items that are no longer in it (banked, or used up in a recipe). */
  private async refreshInventory(rt: PlayerRuntime): Promise<void> {
    const refreshed = await this.deps.repo.loadCharacter(rt.characterId);
    if (!refreshed) return;
    rt.snapshot.inventory = refreshed.inventory;
    const removed = unequipMissing(rt.snapshot);
    for (const slot of removed) rt.schema.appearance[`${slot}Id`] = '';
    if (removed.length > 0) this.recomputePlayerStats(rt, Date.now());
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
      // Before the await, so a second press cannot drink another one meanwhile
      rt.skillCooldowns.set(6, now + potionDef.potionEffect.cooldownMs);
      let left: number;
      try {
        left = await this.enqueueSave(rt, () => this.deps.repo.consumeItem(rt.characterId, potionDef.id, 1));
      } catch (err) {
        rt.skillCooldowns.set(6, cdUntil);
        throw err;
      }
      // Looked up again: another action may have replaced the inventory during the await
      const usedEntry = rt.snapshot.inventory.find((i) => i.itemId === potionDef.id && i.location === 'bag');
      if (usedEntry) usedEntry.qty = left;
      rt.snapshot.inventory = rt.snapshot.inventory.filter((i) => i.qty > 0);
      if (rt.schema.vitals.dead) {
        this.sendPrivateSync(rt);
        return;
      }
      const healHp = Math.round(rt.schema.vitals.maxHp * (potionDef.potionEffect.healHpPct ?? 0.4));
      rt.schema.vitals.hp = Math.min(rt.schema.vitals.maxHp, rt.schema.vitals.hp + healHp);
      rt.schema.vitals.mp = clampMana(rt.schema.vitals.mp + (potionDef.potionEffect.restoreMp ?? 30));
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
    // Before the cooldown check, so a press between two swings is not lost
    if (slot === 1 && !this.mapDef.cells[rt.schema.cellId]?.safeZone) {
      const target = this.pickTarget(rt);
      rt.autoAttackTargetId = target?.id ?? '';
      if (target) {
        this.stopRun(rt);
        if (!this.reachTarget(rt, target, skill)) return;
      }
    }
    const skillReadyAt = rt.skillCooldowns.get(slot) ?? 0;
    if (now < skillReadyAt) return;

    const effectiveCost = Math.round(skill.manaCost * rt.derived.manaCostMult);
    if (rt.schema.vitals.mp < effectiveCost) {
      rt.client.send('action_error', { code: 'LOW_MANA', message: 'Not enough Mana.' });
      return;
    }

    await this.executeSkill(rt, classDef.manaModel, skill, effectiveCost, now);
  }

  /** The selected monster, or else the nearest living one in the cell, which then becomes the selected one. */
  private pickTarget(rt: PlayerRuntime): MonsterRuntime | undefined {
    const selected = this.monsterRuntimes.get(rt.schema.targetId);
    if (selected && !selected.schema.dead && selected.cellId === rt.schema.cellId) return selected;
    const [nearest] = [...this.monsterRuntimes.values()]
      .filter((m) => !m.schema.dead && m.cellId === rt.schema.cellId)
      .sort((a, b) => distanceTo(rt.schema, a) - distanceTo(rt.schema, b));
    if (nearest) rt.schema.targetId = nearest.id;
    return nearest;
  }

  /** Whether a swing reaches the target. If not, the hero runs there, or the loop ends when the floor stops too far away. */
  private reachTarget(rt: PlayerRuntime, target: MonsterRuntime, skill: SkillDef): boolean {
    if (inSkillRange(rt.schema, target, skill)) return true;
    const cell = this.mapDef.cells[rt.schema.cellId];
    const nearest = cell && clampToWalkBounds(cell, target.schema.x, target.schema.y);
    if (nearest && inSkillRange(nearest, target, skill)) {
      this.startRun(rt, nearest);
    } else {
      this.stopAutoAttack(rt);
      rt.client.send('action_error', { code: 'OUT_OF_RANGE', message: 'Target out of range.' });
    }
    return false;
  }

  /** One step of the auto-attack loop. A key press reports why it cannot swing; the loop waits in silence. */
  private tickAutoAttack(rt: PlayerRuntime, now: number): void {
    if (!rt.autoAttackTargetId) return;
    const target = this.monsterRuntimes.get(rt.autoAttackTargetId);
    // Clearing the target, choosing another one and leaving the cell all change the selected target
    if (!target || target.schema.dead || rt.schema.targetId !== target.id) {
      this.stopAutoAttack(rt);
      return;
    }
    // Before any run starts, or the loop would restart it on every stunned tick
    if (hasAuraKind(rt.auras, 'STUN', now)) return;
    const classDef = CLASSES[rt.snapshot.activeClassId] ?? CLASSES.vanguard!;
    const skill = classDef.skills.find((s) => s.slot === 1);
    if (!skill) return;
    if (rt.moveTarget) {
      // The run heads for the monster itself, so it is cut short here
      if (distanceTo(rt.schema, target) > skill.range) return;
      this.stopRun(rt);
    }
    if (!this.reachTarget(rt, target, skill)) return;
    if (now < (rt.skillCooldowns.get(1) ?? 0)) return;
    const cost = Math.round(skill.manaCost * rt.derived.manaCostMult);
    if (rt.schema.vitals.mp < cost) return;

    this.executeSkill(rt, classDef.manaModel, skill, cost, now).catch((err) => {
      this.deps.logger.error('auto_attack_failed', { characterId: rt.characterId, error: internalCause(err) });
    });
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
      const primary = this.pickTarget(rt);
      if (!primary) return;

      if (!inSkillRange(rt.schema, primary, skill)) {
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
      rt.skillCooldowns.set(1, now + effectiveCooldownMs(classDef.baseAutoMs, rt.derived.haste));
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
        if (ally.schema.vitals.hp < ally.schema.vitals.maxHp) {
          // Zero threat shares the kill reward without pulling the monster onto the healer
          for (const m of this.monsterRuntimes.values()) {
            if (m.threatTable.has(ally.sessionId) && !m.threatTable.has(rt.sessionId) && m.cellId === rt.schema.cellId) m.threatTable.set(rt.sessionId, 0);
          }
        }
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
      if (skill.slot === 3) this.triggerForgePerks(rt, 'skill3', 0, now);
      if (skill.slot === 5) this.triggerForgePerks(rt, 'skill5', 0, now);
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

      if (skill.lifestealPct) {
        const drainHeal = Math.round(res.finalDamage * skill.lifestealPct * rt.derived.healOutMult);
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
      // Before the phase and death checks below, so they also see the damage a perk adds
      if (skill.slot === 1 && target.schema.hp > 0) this.triggerForgePerks(rt, 'auto_hit', res.finalDamage, now, target);

      // Check 3-phase Raid Boss transition
      if (target.def.isRaidBoss && target.schema.hp > 0) {
        const nextPhase = resolveBossPhase(target.schema.hp, target.schema.maxHp);
        if (nextPhase !== target.schema.phase) {
          target.schema.phase = nextPhase;
          this.sendToCell(target.cellId, 'boss_phase', {
            from: target.def.name,
            monsterId: target.id,
            phase: nextPhase,
            banner: (nextPhase === 2 ? target.def.raidText?.phase2 : target.def.raidText?.phase3) ?? `PHASE ${nextPhase}`,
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
    target?: MonsterRuntime,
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
      if (proc.bonusDamage && target) {
        target.schema.hp = Math.max(0, target.schema.hp - proc.bonusDamage);
        target.threatTable.set(rt.sessionId, (target.threatTable.get(rt.sessionId) ?? 0) + proc.bonusDamage);
        this.deps.metrics.totalCombatEvents += 1;
        this.sendToCell(rt.schema.cellId, 'combat_event', {
          kind: 'dot',
          sourceId: rt.sessionId,
          targetId: target.id,
          amount: proc.bonusDamage,
          label: 'Emberbrand',
        });
      }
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
          label: 'Wellspring Flow',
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
      // Paid after the loop body; not awaited, so a player cannot leave before the other rewards are applied
      rt.unpaidGold.set(`kill:${crypto.randomUUID()}`, { gold: m.def.gold, monsterId: m.def.id });

      // XP & Level-Up
      if (addXp(rt.snapshot, m.def.xp)) this.recomputePlayerStats(rt, now, true);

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
      void this.payKillGold(rt);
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
    await this.refreshInventory(rt);
    this.sendPrivateSync(rt);
  }

  private handleQuestAccept(rt: PlayerRuntime, questId: string): void {
    const def = QUESTS[questId];
    if (!def) return;
    const prev = rt.snapshot.quests[questId];
    if (prev?.status === 'active') return;
    const lock = questLock(def, rt.snapshot.level, rt.snapshot.quests, Date.now());
    if (lock) {
      rt.client.send('action_error', lock);
      return;
    }
    if (def.viaNpc && !this.atQuestNpc(rt, def.giverNpcId)) return;
    rt.snapshot.quests[questId] = { completedCount: 0, ...prev, status: 'active', progress: {} };
    // The giver who is also the talk target has just been met
    if (def.viaNpc) this.progressTalkObjectives(rt, def.giverNpcId);
    this.sendPrivateSync(rt);
  }

  /** Whether the NPC is in the player's cell; tells the player where to go if not. */
  private atQuestNpc(rt: PlayerRuntime, npcId: string): boolean {
    if (this.mapDef.cells[rt.schema.cellId]?.npcs.some((n) => n.id === npcId)) return true;
    const places = Object.values(WORLD_MAPS).flatMap((map) =>
      Object.values(map.cells).flatMap((cell) => cell.npcs.map((npc) => ({ npc, map }))),
    );
    const place = places.find((p) => p.npc.id === npcId);
    const where = place ? `${place.npc.name} in ${place.map.name}` : npcId;
    rt.client.send('action_error', { code: 'NPC_REQUIRED', message: `Talk to ${where}.` });
    return false;
  }

  private handleQuestAbandon(rt: PlayerRuntime, questId: string): void {
    const prev = rt.snapshot.quests[questId];
    // The count identifies the next payout; losing it would make that payout look like a duplicate
    if (prev?.completedCount) rt.snapshot.quests[questId] = { ...prev, status: 'completed', progress: {} };
    else delete rt.snapshot.quests[questId];
    this.sendPrivateSync(rt);
  }

  private handleQuestTurnIn(rt: PlayerRuntime, questId: string): Promise<void> {
    const def = QUESTS[questId];
    // Checked on arrival only: walking off while the payout saves does not undo it
    if (def?.viaNpc && !this.atQuestNpc(rt, questTurnInNpcId(def))) return Promise.resolve();
    return this.enqueueSave(rt, () => this.completeQuest(rt, questId));
  }

  private async completeQuest(rt: PlayerRuntime, questId: string): Promise<void> {
    const def = QUESTS[questId];
    const qState = rt.snapshot.quests[questId];
    if (!def || !qState || qState.status !== 'active') return;

    for (const obj of def.objectives) {
      if ((qState.progress[obj.targetId] ?? 0) < obj.count) {
        rt.client.send('action_error', { code: 'QUEST_INCOMPLETE', message: `Objective incomplete: ${obj.label}` });
        return;
      }
    }

    const completion = qState.completedCount + 1;
    const classId = rt.snapshot.activeClassId;
    const rewarded = structuredClone(rt.snapshot);
    const completed = {
      status: 'completed' as const,
      progress: {},
      completedCount: completion,
      ...(def.daily && { lastCompletedAt: Date.now() }),
    };
    applyQuestCompletion(rewarded, def, classId, completed);

    const res = await this.deps.repo.completeQuest({
      characterId: rt.characterId,
      questId,
      completion,
      gold: def.rewards.gold,
      gems: questGems(def, qState.completedCount),
      items: (def.rewards.itemIds ?? []).map(toItemSpec).filter((spec) => spec !== null),
      progress: this.progressPatch(rt, rewarded),
    });
    rt.snapshot.gold = res.gold;
    rt.snapshot.gems = res.gems;
    if (res.status === 'duplicate_ignored') {
      rt.snapshot.quests[questId] = completed;
      this.sendPrivateSync(rt);
      rt.client.send('action_error', { code: 'QUEST_ALREADY_REWARDED', message: 'This quest was already rewarded.' });
      return;
    }

    // Kills may have changed the live snapshot during the await, so add the rewards instead of replacing it
    const leveledUp = applyQuestCompletion(rt.snapshot, def, classId, completed);
    if (def.rewards.itemIds) {
      await this.refreshInventory(rt);
    }
    this.recomputePlayerStats(rt, Date.now(), leveledUp);
    this.sendPrivateSync(rt);
  }

  private async handleShopBuy(rt: PlayerRuntime, itemId: string): Promise<void> {
    const def = ECONOMY_ITEMS[itemId];
    const spec = toItemSpec(itemId);
    if (!def || !spec || (def.goldPrice <= 0 && def.gemPrice <= 0)) {
      rt.client.send('action_error', { code: 'NOT_FOR_SALE', message: 'Item is not available for purchase.' });
      return;
    }
    if (!this.hasLevel(rt, def.minLevel)) return;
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
    await this.refreshInventory(rt);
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
          message: `Requires ${FACTIONS[recipe.requiredFaction.factionId]?.name} Rank ${recipe.requiredFaction.rank}.`,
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

    unlockClassFromToken(rt.snapshot, recipe.outputItemId);

    await this.refreshInventory(rt);
    this.sendPrivateSync(rt);
  }

  private async handleBankTransfer(
    rt: PlayerRuntime,
    itemId: string,
    direction: 'to_bank' | 'to_bag',
    qty: number,
  ): Promise<void> {
    await this.deps.repo.transferBankItem(rt.characterId, itemId, direction, qty);
    await this.refreshInventory(rt);
    this.sendPrivateSync(rt);
  }

  private handleCellExit(rt: PlayerRuntime, exitId: string, now: number): void {
    if (rt.schema.vitals.dead || hasAuraKind(rt.auras, 'STUN', now)) return;
    const cell = this.mapDef.cells[rt.schema.cellId];
    const exit = cell?.exits.find((e) => e.id === exitId);
    if (!exit) return;
    this.stopAutoAttack(rt);

    if (exit.targetMap && exit.targetMap !== this.mapDef.id) {
      if (!this.hasLevel(rt, WORLD_MAPS[exit.targetMap]?.minLevel)) return;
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

  /** Returns whether any quest progressed. */
  private progressTalkObjectives(rt: PlayerRuntime, npcId: string): boolean {
    if (rt.schema.vitals.dead) return false;
    let progressed = false;
    for (const [questId, quest] of Object.entries(rt.snapshot.quests)) {
      if (quest.status !== 'active' || quest.progress[npcId]) continue;
      if (!QUESTS[questId]?.objectives.some((o) => o.kind === 'talk' && o.targetId === npcId)) continue;
      quest.progress[npcId] = 1;
      progressed = true;
    }
    return progressed;
  }

  private handleNpcInteract(rt: PlayerRuntime, npcId: string): void {
    const cell = this.mapDef.cells[rt.schema.cellId];
    const npc = cell?.npcs.find((n) => n.id === npcId);
    if (!npc) return;
    if (npc.role === 'inn') {
      rt.schema.vitals.hp = rt.schema.vitals.maxHp;
      rt.schema.vitals.mp = MAX_MANA;
    }
    if (this.progressTalkObjectives(rt, npc.id)) this.sendPrivateSync(rt);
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
    // Handled whatever the channel: unknown commands fall through to zone chat, which would leak guild talk
    const guildCommand = /^\/g(?:\s+([\s\S]*))?$/i.exec(trimmed);
    if (guildCommand) {
      this.sendGuildChat(rt, guildCommand[1] ?? '', now);
      return;
    }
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
        // Names can contain spaces, so the whole rest of the line is the name
        const name = trimmed.slice(cmdRaw!.length).trim();
        const found = this.deps.redis.findPlayerByName(name);
        const hidden = found && (await this.deps.repo.social.blockedIds(found.characterId)).includes(rt.characterId);
        if (this.playerRuntimes.get(rt.sessionId) !== rt) return;
        // Looked up again: the target may have left or moved during the await
        const current = found && !hidden ? this.deps.redis.findPlayerByName(name) : null;
        if (!current || current.characterId !== found!.characterId) {
          rt.client.send('chat_message', { channel: 'system', from: 'System', text: `Player "${name}" not found.` });
          return;
        }
        this.transferToPlayer(rt, current);
        return;
      }
      if (cmd === '/house') {
        // 48 bits of the character id: a room of their own, above the numbers players type or overflow uses
        const houseRoom = 10_000 + Number.parseInt(rt.characterId.replaceAll('-', '').slice(0, 12), 16);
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
        this.deliverChatToCell(rt.schema.cellId, {
          channel: 'emote',
          from: rt.snapshot.name,
          fromId: rt.characterId,
          text: cmd === '/dance' ? 'breaks into a victory dance!' : 'waves warmly!',
        });
        return;
      }
      if (cmd === '/grantgems') {
        if (!this.deps.devCommands) {
          rt.client.send('chat_message', { channel: 'system', from: 'System', text: 'Dev commands are disabled on this server.' });
          return;
        }
        const amt = clamp(Number.parseInt(rest[0] ?? '500', 10) || 500, 1, 5000);
        const bal = await this.deps.repo.grantCurrency(rt.characterId, { gems: amt }, 'demo_cmd');
        rt.snapshot.gems = bal.gems;
        this.sendPrivateSync(rt);
        rt.client.send('chat_message', { channel: 'system', from: 'System', text: `Granted ${amt} Gems for testing.` });
        return;
      }
      if (cmd === '/w' && rest.length >= 2) {
        const [to, ...msgParts] = rest;
        this.sendWhisper(rt, to!, msgParts.join(' '), now);
        return;
      }
    }

    if (channel === 'zone') {
      this.deliverChatToCell(rt.schema.cellId, {
        channel: 'zone',
        from: rt.snapshot.name,
        fromId: rt.characterId,
        text: trimmed,
        sentAt: now,
      });
    } else if (channel === 'guild') {
      this.sendGuildChat(rt, trimmed, now);
    } else if (channel === 'whisper') {
      if (targetName) this.sendWhisper(rt, targetName, trimmed, now);
    } else {
      this.deps.redis.publishChat({
        channel,
        fromName: rt.snapshot.name,
        fromId: rt.characterId,
        partyId: rt.schema.partyId || undefined,
        text: trimmed,
        sentAt: now,
      });
    }
  }

  private sendWhisper(rt: PlayerRuntime, to: string, text: string, now: number): void {
    this.deps.redis.publishChat({ channel: 'whisper', fromName: rt.snapshot.name, fromId: rt.characterId, targetName: to, text, sentAt: now });
    rt.client.send('chat_message', { channel: 'whisper', from: `To ${to}`, text });
  }

  private sendGuildChat(rt: PlayerRuntime, text: string, now: number): void {
    if (!rt.guildId) {
      rt.client.send('action_error', { code: 'NOT_IN_GUILD', message: 'You are not in a guild.' });
    } else if (!text) {
      rt.client.send('chat_message', { channel: 'system', from: 'System', text: 'Usage: /g <message>' });
    } else {
      this.deps.redis.publishChat({ channel: 'guild', fromName: rt.snapshot.name, fromId: rt.characterId, guildId: rt.guildId, text, sentAt: now });
    }
  }

  private transferToPlayer(rt: PlayerRuntime, found: PlayerPresenceEntry): void {
    const numMatch = found.instanceKey.match(/-(\d+)$/);
    const roomNumber = numMatch ? Number.parseInt(numMatch[1]!, 10) : 1;
    rt.client.send('room_transfer', {
      mapId: found.mapId,
      roomNumber,
      instanceKey: found.instanceKey,
      isPrivate: roomNumber >= 1000,
      targetCell: found.cellId,
    });
  }

  private handleCrossRoomChat(msg: CrossRoomMessage): void {
    if (msg.channel === 'social') {
      this.social.onUpdate(msg);
      return;
    }
    for (const rt of this.playerRuntimes.values()) {
      const heard =
        (msg.channel === 'whisper' && msg.targetName?.toLowerCase() === rt.snapshot.name.toLowerCase()) ||
        (msg.channel === 'party' && msg.partyId && rt.schema.partyId === msg.partyId) ||
        (msg.channel === 'guild' && msg.guildId && rt.guildId === msg.guildId);
      if (heard) {
        this.deliverChat(rt, { channel: msg.channel, from: msg.fromName, fromId: msg.fromId, text: msg.text, sentAt: msg.sentAt });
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
      if (target === rt) return;
      // All checked before a party exists: its id is visible to others
      if (target && rt.blocked.has(target.characterId)) {
        rt.client.send('action_error', { code: 'TARGET_BLOCKED', message: 'Unblock this player first.' });
        return;
      }
      // One answer for both, so a blocked player cannot tell
      if (!target || target.blocked.has(rt.characterId)) {
        rt.client.send('action_error', { code: 'CANNOT_INVITE', message: 'You cannot invite that player right now.' });
        return;
      }
      if (!rt.schema.partyId) {
        const pid = `party_${crypto.randomUUID().slice(0, 8)}`;
        rt.schema.partyId = pid;
        this.parties.set(pid, new Set([rt.sessionId]));
      }
      target.partyInviteFrom = { partyId: rt.schema.partyId, inviterId: rt.characterId };
      target.client.send('party_invite', { from: rt.snapshot.name, partyId: rt.schema.partyId });
      return;
    }
    if (action === 'accept' && rt.partyInviteFrom) {
      const { partyId } = rt.partyInviteFrom;
      const members = this.parties.get(partyId);
      if (!members || members.size >= MAX_PARTY_SIZE) return;
      this.leaveParty(rt);
      members.add(rt.sessionId);
      rt.schema.partyId = partyId;
      rt.partyInviteFrom = null;
      this.updateDirectoryAndPresence(rt);
    }
  }

  private cancelPartyInvites(characterId: string, otherId: string): void {
    for (const rt of this.playerRuntimes.values()) {
      const invite = rt.partyInviteFrom;
      if (!invite) continue;
      const between =
        (rt.characterId === characterId && invite.inviterId === otherId) ||
        (rt.characterId === otherId && invite.inviterId === characterId);
      if (!between) continue;
      rt.partyInviteFrom = null;
      rt.client.send('party_invite_cancelled', { partyId: invite.partyId });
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
      characterId: target.characterId,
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
        this.stopAutoAttack(rt);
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
      if (rt.moveTarget && hasAuraKind(rt.auras, 'STUN', now)) {
        this.stopRun(rt);
      } else if (rt.moveTarget) {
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

      this.tickAutoAttack(rt, now);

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
      this.removeTelegraph(tid, tg);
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

      const soloBoss = m.def.isRaidBoss ? undefined : m.def.phaseTwo;
      if (soloBoss && m.schema.phase === 1 && m.schema.hp <= m.def.maxHp * SOLO_SLAM_HP_RATIO) {
        m.schema.phase = 2;
        m.nextTelegraphAt = now + SOLO_SLAM_FIRST_MS;
        this.sendToCell(m.cellId, 'boss_phase', { from: m.def.name, monsterId: m.id, phase: 2, banner: soloBoss.banner });
      }

      // Select target (TAUNT/FOCUS overrides threat table!)
      const livingInCell = new Set<string>();
      for (const p of this.playerRuntimes.values()) {
        if (!p.schema.vitals.dead && p.schema.cellId === m.cellId) livingInCell.add(p.sessionId);
      }
      const targetSid = resolveMonsterTarget(m.auras, m.threatTable, livingInCell, now);
      m.schema.targetSessionId = targetSid ?? '';
      if (!targetSid) {
        // Otherwise dying and walking back would finish a half-dead boss
        if (soloBoss && (m.schema.hp < m.def.maxHp || m.schema.phase !== 1)) this.resetSoloBoss(m);
        continue;
      }

      const targetPlayer = this.playerRuntimes.get(targetSid);
      if (!targetPlayer) continue;
      if (hasAuraKind(m.auras, 'STUN', now)) continue;

      // Raid Boss Telegraph & Nuke Mechanics
      if (m.def.isRaidBoss) {
        if (now >= m.nextTelegraphAt) {
          m.nextTelegraphAt = now + (m.schema.phase >= 3 ? 5500 : 7500);
          this.spawnTelegraph(m, 'ground_aoe', m.def.raidText?.groundAoe ?? 'MOVE!', targetPlayer.schema.x, targetPlayer.schema.y, 145, now + 2200);
        }
        if (m.schema.phase >= 2 && now >= m.nextNukeAt) {
          m.nextNukeAt = now + (m.schema.phase >= 3 ? 11000 : 15000);
          this.spawnTelegraph(m, 'nuke_cleave', m.def.raidText?.nukeCleave ?? 'TAUNT or DODGE!', m.schema.x, m.schema.y, 999, now + 2500);
        }
      }

      if (soloBoss && m.schema.phase === 2 && now >= m.nextTelegraphAt) {
        m.nextTelegraphAt = now + SOLO_SLAM_EVERY_MS;
        const { x, y } = targetPlayer.schema;
        this.spawnTelegraph(m, 'ground_aoe', soloBoss.telegraphLabel, x, y, SOLO_SLAM_RADIUS, now + SOLO_SLAM_WARNING_MS);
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

  private removeTelegraph(tid: string, tg: ActiveTelegraph): void {
    this.telegraphs.delete(tid);
    this.state.telegraphs.delete(tid);
    for (const p of this.playerRuntimes.values()) {
      if (p.schema.cellId === tg.cellId) p.client.view?.remove(tg.schema);
    }
  }

  private resetSoloBoss(m: MonsterRuntime): void {
    m.schema.hp = m.def.maxHp;
    m.schema.phase = 1;
    m.threatTable.clear();
    m.auras.clear();
    syncSchemaAuras(m.schema.auras, m.auras, Date.now());
    for (const [tid, tg] of this.telegraphs) {
      if (tg.monsterId === m.id) this.removeTelegraph(tid, tg);
    }
  }

  private resolveTelegraph(tg: ActiveTelegraph, now: number): void {
    const m = this.monsterRuntimes.get(tg.monsterId);
    if (!m || m.schema.dead) return;

    if (tg.kind === 'ground_aoe') {
      for (const p of this.playerRuntimes.values()) {
        if (p.schema.cellId !== tg.cellId || p.schema.vitals.dead) continue;
        if (Math.hypot(p.schema.x - tg.x, p.schema.y - tg.y) <= tg.radius) {
          this.applyMonsterHitToPlayer(m, p, m.def.isRaidBoss ? 2.2 : SOLO_SLAM_DAMAGE_MULT, true, now);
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
