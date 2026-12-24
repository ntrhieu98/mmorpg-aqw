import { create } from 'zustand';
import type { DerivedCombatStats, EnhancementConfig, EnhancementSlot, HeroAppearance } from '@aethelore/shared';

export type ModalId =
  | null
  | 'world_map'
  | 'inventory_bank'
  | 'classes'
  | 'merge_forge'
  | 'salon'
  | 'quests'
  | 'inspect'
  | 'account';

export interface SyncedAura {
  id: string;
  name: string;
  kind: string;
  stacks: number;
  expiresAt: number;
}

export interface SyncedPlayer {
  sessionId: string;
  characterId: string;
  name: string;
  cellId: string;
  x: number;
  y: number;
  facing: 1 | -1;
  anim: string;
  targetId: string;
  partyId: string;
  guildTag: string;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  level: number;
  classRank: number;
  inCombat: boolean;
  dead: boolean;
  classId: string;
  appearance: HeroAppearance;
  auras: SyncedAura[];
}

export interface SyncedMonster {
  id: string;
  defId: string;
  name: string;
  cellId: string;
  level: number;
  hp: number;
  maxHp: number;
  x: number;
  y: number;
  facing: 1 | -1;
  dead: boolean;
  phase: number;
  targetSessionId: string;
  isBoss: boolean;
  isRaidBoss: boolean;
  auras: SyncedAura[];
}

export interface SyncedTelegraph {
  id: string;
  cellId: string;
  kind: string;
  label: string;
  x: number;
  y: number;
  radius: number;
  resolvesAt: number;
}

export interface PendingDropEntry {
  dropId: string;
  itemId: string;
  name: string;
  rarity: string;
  qty: number;
  expiresAt: number;
}

export interface InventoryItemView {
  itemId: string;
  location: 'bag' | 'bank';
  storageTag: 'NORMAL' | 'ARCHIVE_FREE';
  qty: number;
  unique: boolean;
  maxStack: number;
}

export interface PrivateSyncPayload {
  characterId: string;
  name: string;
  level: number;
  xp: number;
  xpNext: number;
  gold: number;
  gems: number;
  bagCapacity: number;
  bankCapacity: number;
  activeClassId: string;
  classes: Record<string, { classPoints: number; unlocked: boolean }>;
  inventory: InventoryItemView[];
  equipped: Record<string, string | null>;
  enhancements: Partial<Record<EnhancementSlot, EnhancementConfig>>;
  quests: Record<string, { status: 'active' | 'completed'; progress: Record<string, number>; completedCount: number }>;
  reputations: Record<string, number>;
  pendingDrops: PendingDropEntry[];
  derivedStats: DerivedCombatStats;
  cooldowns: Record<number, number>;
  gcdUntil: number;
  serverTimeMs: number;
}

export interface ChatEntry {
  id: string;
  channel: 'zone' | 'party' | 'guild' | 'whisper' | 'system' | 'emote';
  from: string;
  text: string;
  ts: number;
}

export interface InspectResultData {
  sessionId: string;
  name: string;
  level: number;
  classId: string;
  classRank: number;
  equipped: Record<string, string | null>;
  enhancements: Record<string, EnhancementConfig>;
  derivedStats: DerivedCombatStats;
}

export interface GameStoreState {
  status: 'disconnected' | 'connecting' | 'connected' | 'error';
  errorText: string | null;
  token: string | null;
  accountId: string | null;
  username: string | null;
  isGuest: boolean;
  mySessionId: string | null;

  mapId: string;
  instanceKey: string;
  roomNumber: number;
  isPrivate: boolean;
  cellId: string;
  serverClockOffsetMs: number;

  players: Record<string, SyncedPlayer>;
  monsters: Record<string, SyncedMonster>;
  telegraphs: Record<string, SyncedTelegraph>;
  privateData: PrivateSyncPayload | null;

  chatLog: ChatEntry[];
  bossBanner: { text: string; phase: number; expiresAt: number } | null;
  partyInvite: { from: string; partyId: string } | null;
  inspectData: InspectResultData | null;
  toast: { text: string; tone: 'info' | 'error' | 'gold'; id: number } | null;
  activeModal: ModalId;
  fps: number;
  showPerfOverlay: boolean;
  perfStats: {
    fps: number;
    frameMsP50: number;
    frameMsP95: number;
    drawCalls: number;
    renderedRigs: number;
    vramMb: number;
    idbHits: number;
    httpFetches: number;
    buildHash: string;
  };

  setModal: (m: ModalId) => void;
  togglePerfOverlay: () => void;
  pushChat: (entry: Omit<ChatEntry, 'id' | 'ts'>) => void;
  showToast: (text: string, tone?: 'info' | 'error' | 'gold') => void;
  setBossBanner: (banner: GameStoreState['bossBanner']) => void;
  setPartyInvite: (inv: GameStoreState['partyInvite']) => void;
  setInspectData: (data: InspectResultData | null) => void;
  setPerfStats: (stats: GameStoreState['perfStats']) => void;
}

let chatSeq = 0;
let toastSeq = 0;

export const useGameStore = create<GameStoreState>((set) => ({
  status: 'disconnected',
  errorText: null,
  token: null,
  accountId: null,
  username: null,
  isGuest: true,
  mySessionId: null,

  mapId: 'citadel-hub',
  instanceKey: 'citadel-hub-1',
  roomNumber: 1,
  isPrivate: false,
  cellId: 'Square',
  serverClockOffsetMs: 0,

  players: {},
  monsters: {},
  telegraphs: {},
  privateData: null,

  chatLog: [
    {
      id: 'welcome',
      channel: 'system',
      from: 'System',
      text: 'Welcome to Project Aethelore! Click ground or WASD to move, Tab to target, 1–6 for Skills, /join oakwood-trail to adventure.',
      ts: Date.now(),
    },
  ],
  bossBanner: null,
  partyInvite: null,
  inspectData: null,
  toast: null,
  activeModal: null,
  fps: 60,
  showPerfOverlay: false,
  perfStats: {
    fps: 60,
    frameMsP50: 16.7,
    frameMsP95: 16.7,
    drawCalls: 0,
    renderedRigs: 0,
    vramMb: 0,
    idbHits: 0,
    httpFetches: 0,
    buildHash: 'dev',
  },

  setModal: (activeModal) => set({ activeModal }),
  togglePerfOverlay: () => set((s) => ({ showPerfOverlay: !s.showPerfOverlay })),
  pushChat: (entry) =>
    set((s) => {
      chatSeq += 1;
      const next = [...s.chatLog, { ...entry, id: `c_${chatSeq}`, ts: Date.now() }];
      return { chatLog: next.slice(-80) };
    }),
  showToast: (text, tone = 'info') => {
    toastSeq += 1;
    const id = toastSeq;
    set({ toast: { text, tone, id } });
    window.setTimeout(() => {
      useGameStore.setState((s) => (s.toast?.id === id ? { toast: null } : s));
    }, 3200);
  },
  setBossBanner: (bossBanner) => set({ bossBanner }),
  setPartyInvite: (partyInvite) => set({ partyInvite }),
  setInspectData: (inspectData) => set({ inspectData, activeModal: inspectData ? 'inspect' : null }),
  setPerfStats: (perfStats) => set({ perfStats, fps: perfStats.fps }),
}));
