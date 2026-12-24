import { Client as ColyseusClient, type Room } from '@colyseus/sdk';
import type { ClientIntent, HeroAppearance } from '@aethelore/shared';
import {
  useGameStore,
  type InspectResultData,
  type PrivateSyncPayload,
  type SyncedAura,
  type SyncedMonster,
  type SyncedPlayer,
  type SyncedTelegraph,
} from '../store/game-store.js';

export interface CombatEventPayload {
  kind: 'damage' | 'crit' | 'dodge' | 'heal' | 'dot' | 'mana' | 'buff';
  sourceId: string;
  targetId: string;
  amount?: number;
  crit?: boolean;
  vfx?: string;
  anim?: string;
  skillName?: string;
  label?: string;
}

type CombatListener = (ev: CombatEventPayload) => void;

function defaultServerBase(): string {
  const envUrl = (import.meta as unknown as { env?: Record<string, string> }).env?.VITE_SERVER_URL;
  if (envUrl) return envUrl.replace(/\/$/, '');
  const queryUrl = new URLSearchParams(window.location.search).get('server');
  if (queryUrl) return queryUrl.replace(/\/$/, '');
  const proto = window.location.protocol === 'https:' ? 'https:' : 'http:';
  const host = window.location.hostname || '127.0.0.1';
  return `${proto}//${host}:2567`;
}

function toWsUrl(httpUrl: string): string {
  return httpUrl.replace(/^http:/i, 'ws:').replace(/^https:/i, 'wss:');
}

function extractAuras(mapLike: any): SyncedAura[] {
  const out: SyncedAura[] = [];
  if (!mapLike || typeof mapLike.forEach !== 'function') return out;
  mapLike.forEach((a: any) => {
    out.push({
      id: String(a.id ?? ''),
      name: String(a.name ?? ''),
      kind: String(a.kind ?? 'BUFF'),
      stacks: Number(a.stacks ?? 1),
      expiresAt: Number(a.expiresAt ?? 0),
    });
  });
  return out;
}

class GameNetworkClient {
  private room: Room | null = null;
  private readonly combatListeners = new Set<CombatListener>();
  private joining = false;

  get serverUrl(): string {
    return defaultServerBase();
  }

  onCombatEvent(listener: CombatListener): () => void {
    this.combatListeners.add(listener);
    return () => this.combatListeners.delete(listener);
  }

  async bootstrapGuestAndJoin(characterName?: string, initialTarget = 'citadel-hub'): Promise<void> {
    if (this.joining) return;
    this.joining = true;
    useGameStore.setState({ status: 'connecting', errorText: null });

    try {
      const savedToken = sessionStorage.getItem('aethelore_token');
      let token = savedToken;
      let accountId = sessionStorage.getItem('aethelore_account_id');
      let username = sessionStorage.getItem('aethelore_username');
      let isGuest = sessionStorage.getItem('aethelore_is_guest') !== 'false';

      // Verify saved token if present
      if (token) {
        const meRes = await fetch(`${this.serverUrl}/api/auth/me`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        if (meRes.ok) {
          const me = (await meRes.json()) as { account: { id: string; username: string | null; isGuest: boolean } };
          accountId = me.account.id;
          username = me.account.username;
          isGuest = me.account.isGuest;
        } else {
          token = null;
        }
      }

      if (!token) {
        const guestRes = await fetch(`${this.serverUrl}/api/auth/guest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(characterName ? { characterName } : {}),
        });
        if (!guestRes.ok) throw new Error(`Auth server returned ${guestRes.status}`);
        const data = (await guestRes.json()) as {
          token: string;
          account: { id: string; username: string | null; isGuest: boolean };
        };
        token = data.token;
        accountId = data.account.id;
        username = data.account.username;
        isGuest = data.account.isGuest;
        this.persistSession(token, accountId, username, isGuest);
      }

      useGameStore.setState({ token, accountId, username, isGuest });
      this.joining = false;

      const urlMap = new URLSearchParams(window.location.search).get('join');
      await this.joinZone(urlMap || initialTarget);
    } catch (err) {
      this.joining = false;
      useGameStore.setState({
        status: 'error',
        errorText: err instanceof Error ? err.message : 'Unable to connect to game server',
      });
    }
  }

  private persistSession(token: string, accountId: string, username: string | null, isGuest: boolean): void {
    sessionStorage.setItem('aethelore_token', token);
    sessionStorage.setItem('aethelore_account_id', accountId);
    if (username) sessionStorage.setItem('aethelore_username', username);
    else sessionStorage.removeItem('aethelore_username');
    sessionStorage.setItem('aethelore_is_guest', String(isGuest));
  }

  async upgradeGuest(username: string, password: string, email?: string): Promise<void> {
    const token = useGameStore.getState().token;
    if (!token) throw new Error('Not signed in');
    const res = await fetch(`${this.serverUrl}/api/auth/upgrade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ username, password, email: email || undefined }),
    });
    const data = (await res.json()) as { token?: string; account?: { id: string; username: string; isGuest: boolean }; error?: string };
    if (!res.ok || !data.token || !data.account) throw new Error(data.error || 'Upgrade failed');
    this.persistSession(data.token, data.account.id, data.account.username, data.account.isGuest);
    useGameStore.setState({
      token: data.token,
      accountId: data.account.id,
      username: data.account.username,
      isGuest: false,
    });
    useGameStore.getState().showToast(`Account upgraded to ${data.account.username}!`, 'gold');
  }

  async login(username: string, password: string): Promise<void> {
    const res = await fetch(`${this.serverUrl}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, password }),
    });
    const data = (await res.json()) as { token?: string; account?: { id: string; username: string; isGuest: boolean }; error?: string };
    if (!res.ok || !data.token || !data.account) throw new Error(data.error || 'Invalid credentials');
    this.persistSession(data.token, data.account.id, data.account.username, false);
    useGameStore.setState({
      token: data.token,
      accountId: data.account.id,
      username: data.account.username,
      isGuest: false,
    });
    await this.joinZone(useGameStore.getState().instanceKey || 'citadel-hub');
    useGameStore.getState().showToast(`Signed in as ${data.account.username}`, 'gold');
  }

  async joinZone(target: string, extra?: { targetCell?: string; targetPad?: string }): Promise<void> {
    const token = useGameStore.getState().token;
    if (!token) return;

    useGameStore.setState({ status: 'connecting', errorText: null });
    const res = await fetch(`${this.serverUrl}/api/rooms/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target }),
    });
    const resolved = (await res.json()) as {
      mapId?: string;
      roomNumber?: number;
      instanceKey?: string;
      isPrivate?: boolean;
      error?: string;
    };
    if (!res.ok || !resolved.mapId || !resolved.instanceKey) {
      useGameStore.getState().showToast(resolved.error || `Unknown zone: ${target}`, 'error');
      useGameStore.setState({ status: this.room ? 'connected' : 'error' });
      return;
    }

    await this.connectToResolvedRoom({
      mapId: resolved.mapId,
      roomNumber: resolved.roomNumber ?? 1,
      instanceKey: resolved.instanceKey,
      isPrivate: Boolean(resolved.isPrivate),
      targetCell: extra?.targetCell,
      targetPad: extra?.targetPad,
    });
  }

  async connectToResolvedRoom(target: {
    mapId: string;
    roomNumber: number;
    instanceKey: string;
    isPrivate: boolean;
    targetCell?: string;
    targetPad?: string;
  }): Promise<void> {
    const token = useGameStore.getState().token;
    if (!token) return;

    if (this.room) {
      const prev = this.room;
      this.room = null;
      await prev.leave().catch(() => {});
    }

    const sdk = new ColyseusClient(toWsUrl(this.serverUrl));
    const room = await sdk.joinOrCreate('zone', {
      token,
      mapId: target.mapId,
      instanceKey: target.instanceKey,
      roomNumber: target.roomNumber,
      isPrivate: target.isPrivate,
      targetCell: target.targetCell,
      targetPad: target.targetPad,
    });
    this.room = room;

    useGameStore.setState({
      status: 'connected',
      mySessionId: room.sessionId,
      mapId: target.mapId,
      instanceKey: target.instanceKey,
      roomNumber: target.roomNumber,
      isPrivate: target.isPrivate,
      players: {},
      monsters: {},
      telegraphs: {},
    });

    room.onStateChange((state: any) => {
      const players: Record<string, SyncedPlayer> = {};
      let myCellId = useGameStore.getState().cellId;

      state.players?.forEach((p: any, sid: string) => {
        const appearance: HeroAppearance = {
          bodyType: p.appearance?.bodyType === 'B' ? 'B' : 'A',
          armorId: p.appearance?.armorId || 'armor_vanguard',
          weaponId: p.appearance?.weaponId || 'weapon_vanguard_greatsword',
          helmId: p.appearance?.helmId || null,
          capeId: p.appearance?.capeId || null,
          petId: p.appearance?.petId || null,
          showHelm: Boolean(p.appearance?.showHelm),
          showCape: Boolean(p.appearance?.showCape),
          showPet: Boolean(p.appearance?.showPet),
          colors: {
            base: p.appearance?.colorBase || '#b8293d',
            trim: p.appearance?.colorTrim || '#e2b548',
            acc: p.appearance?.colorAcc || '#3ec6ff',
            hair: p.appearance?.colorHair || '#2a1d17',
            skin: p.appearance?.colorSkin || '#f2c7a4',
            eye: p.appearance?.colorEye || '#38bdf8',
          },
        };
        if (sid === room.sessionId && p.cellId) myCellId = p.cellId;
        players[sid] = {
          sessionId: sid,
          characterId: String(p.characterId ?? ''),
          name: String(p.name ?? 'Hero'),
          cellId: String(p.cellId ?? 'Square'),
          x: Number(p.x ?? 800),
          y: Number(p.y ?? 610),
          facing: p.facing === -1 ? -1 : 1,
          anim: String(p.anim ?? 'idle'),
          targetId: String(p.targetId ?? ''),
          partyId: String(p.partyId ?? ''),
          guildTag: String(p.guildTag ?? ''),
          hp: Number(p.vitals?.hp ?? 500),
          maxHp: Number(p.vitals?.maxHp ?? 500),
          mp: Number(p.vitals?.mp ?? 100),
          maxMp: Number(p.vitals?.maxMp ?? 100),
          level: Number(p.vitals?.level ?? 1),
          classRank: Number(p.vitals?.classRank ?? 1),
          inCombat: Boolean(p.vitals?.inCombat),
          dead: Boolean(p.vitals?.dead),
          classId: String(p.appearance?.classId ?? 'vanguard'),
          appearance,
          auras: extractAuras(p.auras),
        };
      });

      const monsters: Record<string, SyncedMonster> = {};
      state.monsters?.forEach((m: any, mid: string) => {
        monsters[mid] = {
          id: mid,
          defId: String(m.defId ?? ''),
          name: String(m.name ?? 'Monster'),
          cellId: String(m.cellId ?? ''),
          level: Number(m.level ?? 1),
          hp: Number(m.hp ?? 100),
          maxHp: Number(m.maxHp ?? 100),
          x: Number(m.x ?? 1000),
          y: Number(m.y ?? 600),
          facing: m.facing === 1 ? 1 : -1,
          dead: Boolean(m.dead),
          phase: Number(m.phase ?? 1),
          targetSessionId: String(m.targetSessionId ?? ''),
          isBoss: Boolean(m.isBoss),
          isRaidBoss: Boolean(m.isRaidBoss),
          auras: extractAuras(m.auras),
        };
      });

      const telegraphs: Record<string, SyncedTelegraph> = {};
      state.telegraphs?.forEach((tg: any, tid: string) => {
        telegraphs[tid] = {
          id: tid,
          cellId: String(tg.cellId ?? ''),
          kind: String(tg.kind ?? 'ground_aoe'),
          label: String(tg.label ?? 'Danger!'),
          x: Number(tg.x ?? 800),
          y: Number(tg.y ?? 600),
          radius: Number(tg.radius ?? 140),
          resolvesAt: Number(tg.resolvesAt ?? 0),
        };
      });

      useGameStore.setState({
        mapId: String(state.mapId || target.mapId),
        instanceKey: String(state.instanceKey || target.instanceKey),
        roomNumber: Number(state.roomNumber || target.roomNumber),
        isPrivate: Boolean(state.isPrivate),
        cellId: myCellId,
        serverClockOffsetMs: state.serverTimeMs ? Number(state.serverTimeMs) - Date.now() : 0,
        players,
        monsters,
        telegraphs,
      });
    });

    room.onMessage('private_sync', (data: PrivateSyncPayload) => {
      useGameStore.setState({
        privateData: data,
        serverClockOffsetMs: data.serverTimeMs ? data.serverTimeMs - Date.now() : useGameStore.getState().serverClockOffsetMs,
      });
    });

    room.onMessage('combat_event', (ev: CombatEventPayload) => {
      for (const listener of this.combatListeners) listener(ev);
    });

    room.onMessage('chat_message', (msg: { channel: any; from: string; text: string }) => {
      useGameStore.getState().pushChat({
        channel: msg.channel || 'zone',
        from: msg.from || 'System',
        text: msg.text || '',
      });
    });

    room.onMessage('system_notice', (msg: { text: string }) => {
      useGameStore.getState().pushChat({ channel: 'system', from: 'Zone', text: msg.text });
    });

    room.onMessage('boss_phase', (msg: { phase: number; banner: string }) => {
      useGameStore.getState().setBossBanner({ text: msg.banner, phase: msg.phase, expiresAt: Date.now() + 5500 });
      useGameStore.getState().pushChat({ channel: 'system', from: 'RAID BOSS', text: msg.banner });
    });

    room.onMessage('npc_dialog', (msg: { role: string; name: string }) => {
      const modalMap: Record<string, any> = {
        quest: 'quests',
        salon: 'salon',
        bank: 'inventory_bank',
        merge: 'merge_forge',
        travel: 'world_map',
        shop: 'inventory_bank',
      };
      const targetModal = modalMap[msg.role];
      if (targetModal) useGameStore.getState().setModal(targetModal);
      else useGameStore.getState().showToast(`${msg.name}: Restored to full HP & MP!`, 'gold');
    });

    room.onMessage('party_invite', (inv: { from: string; partyId: string }) => {
      useGameStore.getState().setPartyInvite(inv);
    });

    room.onMessage('inspect_result', (data: InspectResultData) => {
      useGameStore.getState().setInspectData(data);
    });

    room.onMessage('room_transfer', (dest: { mapId: string; roomNumber: number; instanceKey: string; isPrivate: boolean; targetCell?: string; targetPad?: string }) => {
      void this.connectToResolvedRoom(dest);
    });

    room.onMessage('action_error', (err: { code?: string; message?: string }) => {
      if (err?.message) useGameStore.getState().showToast(err.message, 'error');
    });

    room.onLeave((code) => {
      if (this.room === room) {
        this.room = null;
        if (code !== 1000) {
          useGameStore.setState({ status: 'disconnected' });
        }
      }
    });
  }

  sendIntent(intent: ClientIntent): void {
    if (!this.room) return;
    this.room.send('intent', intent);
  }

  disconnect(): void {
    const r = this.room;
    this.room = null;
    void r?.leave().catch(() => {});
  }
}

export const gameClient = new GameNetworkClient();
