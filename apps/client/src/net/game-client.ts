import { Client as ColyseusClient, type Room } from '@colyseus/sdk';
import { WORLD_MAPS, levelRequiredMessage, npcHasDialogue, type ClientIntent, type HeroAppearance, type SocialSyncPayload, type ChatMessagePayload } from '@aethelore/shared';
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

/** Sent by the server's ZoneRoom when the same character joins somewhere else. */
const CLOSE_CODE_SESSION_REPLACED = 4100;

type CombatListener = (ev: CombatEventPayload) => void;

function defaultServerBase(): string {
  const env = (import.meta as unknown as { env?: { VITE_SERVER_URL?: string; PROD?: boolean } }).env;
  if (env?.VITE_SERVER_URL) return env.VITE_SERVER_URL.replace(/\/$/, '');
  // The game server serves the built client itself
  if (env?.PROD) return window.location.origin;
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

/** Where the player goes on a retry or a page reload: the room they are in, or the map they could not get into. */
interface ReturnPoint {
  target: string;
  targetCell?: string;
  targetPad?: string;
}

/** The place saved before the page was loaded, unless the player just opened a ?join= link to go somewhere else. */
function loadReturnPoint(): ReturnPoint | null {
  const target = sessionStorage.getItem('aethelore_return_target');
  if (!target) return null;
  const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
  if (new URLSearchParams(window.location.search).has('join') && nav?.type !== 'reload') return null;
  return { target, targetCell: sessionStorage.getItem('aethelore_return_cell') ?? undefined };
}

class GameNetworkClient {
  private room: Room | null = null;
  private readonly combatListeners = new Set<CombatListener>();
  private joining = false;
  private returnPoint: ReturnPoint | null = null;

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
        } else if (meRes.status === 401 || meRes.status === 404) {
          token = null;
        } else {
          // Starting over as a new guest would lose this character, so keep the token and let the player retry
          throw new Error(`Game server returned ${meRes.status}`);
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

      this.returnPoint ??= loadReturnPoint();
      if (this.returnPoint) {
        await this.joinZone(this.returnPoint.target, this.returnPoint);
        return;
      }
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

  private setReturnPoint(point: ReturnPoint | null): void {
    this.returnPoint = point;
    if (point) sessionStorage.setItem('aethelore_return_target', point.target);
    else sessionStorage.removeItem('aethelore_return_target');
    if (point?.targetCell) sessionStorage.setItem('aethelore_return_cell', point.targetCell);
    else sessionStorage.removeItem('aethelore_return_cell');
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
    // Otherwise a failed join would keep playing the previous character under the new account's name
    this.disconnect();
    useGameStore.setState({ social: null, whisperTo: null });
    await this.joinZone(useGameStore.getState().instanceKey || 'citadel-hub');
    if (useGameStore.getState().status === 'connected') {
      useGameStore.getState().showToast(`Signed in as ${data.account.username}`, 'gold');
    }
  }

  async joinZone(target: string, extra?: { targetCell?: string; targetPad?: string }): Promise<void> {
    const token = useGameStore.getState().token;
    if (!token) return;

    useGameStore.setState({ status: 'connecting', errorText: null });
    let resolved: { mapId?: string; roomNumber?: number; instanceKey?: string; isPrivate?: boolean; error?: string };
    try {
      const res = await fetch(`${this.serverUrl}/api/rooms/resolve`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ target }),
      });
      // The map is gone, for example after an update: do not send the player back to it forever
      if (res.status === 404 && target === this.returnPoint?.target) this.setReturnPoint(null);
      resolved = await res.json();
      if (!res.ok || !resolved.mapId || !resolved.instanceKey) throw new Error(resolved.error || `Unknown zone: ${target}`);
    } catch (err) {
      this.showJoinFailure(err);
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

  /** Keeps playing in the current room if there still is one; otherwise shows the screen with the retry button. */
  private showJoinFailure(err: unknown): void {
    const errorText = err instanceof Error && err.message ? err.message : 'Unable to join the zone';
    if (this.room) {
      useGameStore.setState({ status: 'connected' });
      useGameStore.getState().showToast(errorText, 'error');
    } else {
      useGameStore.setState({ status: 'error', errorText });
    }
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

    const minLevel = WORLD_MAPS[target.mapId]?.minLevel ?? 1;
    // The server refuses the join too, but by then the player has already left their room
    if (this.room && (useGameStore.getState().privateData?.level ?? minLevel) < minLevel) {
      this.showJoinFailure(new Error(levelRequiredMessage(minLevel)));
      return;
    }

    useGameStore.setState({ status: 'connecting', errorText: null });
    if (this.room) {
      const prev = this.room;
      this.room = null;
      await prev.leave().catch(() => {});
    }

    let room: Room;
    try {
      room = await new ColyseusClient(toWsUrl(this.serverUrl)).joinOrCreate('zone', {
        token,
        mapId: target.mapId,
        instanceKey: target.instanceKey,
        roomNumber: target.roomNumber,
        targetCell: target.targetCell,
        targetPad: target.targetPad,
      });
    } catch (err) {
      if (err instanceof Error && err.message === levelRequiredMessage(minLevel)) {
        // Every retry would be refused as well
        this.setReturnPoint({ target: 'citadel-hub' });
      } else {
        // By map, not by room: a full private room would refuse every retry
        this.setReturnPoint({ target: target.mapId, targetCell: target.targetCell, targetPad: target.targetPad });
      }
      this.showJoinFailure(err);
      return;
    }
    this.setReturnPoint({ target: target.instanceKey, targetCell: target.targetCell });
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
      npcDialog: null,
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
        if (sid === room.sessionId && p.cellId) {
          myCellId = p.cellId;
          // A late update from a room the player has left must not replace the new place
          if (this.room === room && this.returnPoint?.targetCell !== p.cellId) {
            this.setReturnPoint({ target: target.instanceKey, targetCell: p.cellId });
          }
        }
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

      if (useGameStore.getState().cellId !== myCellId) useGameStore.setState({ npcDialog: null });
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

    room.onMessage('chat_message', (msg: ChatMessagePayload) => {
      useGameStore.getState().pushChat({
        channel: msg.channel || 'zone',
        from: msg.from || 'System',
        fromId: msg.fromId,
        text: msg.text || '',
      });
    });

    room.onMessage('system_notice', (msg: { text: string }) => {
      useGameStore.getState().pushChat({ channel: 'system', from: 'Zone', text: msg.text });
    });

    room.onMessage('boss_phase', (msg: { from: string; phase: number; banner: string }) => {
      useGameStore.getState().setBossBanner({ text: msg.banner, phase: msg.phase, expiresAt: Date.now() + 5500 });
      useGameStore.getState().pushChat({ channel: 'system', from: msg.from, text: msg.banner });
    });

    room.onMessage('npc_dialog', (msg: { npcId: string; role: string; name: string }) => {
      if (npcHasDialogue(msg.npcId)) {
        useGameStore.getState().setNpcDialog({ npcId: msg.npcId, name: msg.name });
        return;
      }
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

    room.onMessage('social_sync', (social: SocialSyncPayload) => {
      useGameStore.setState({ social });
    });

    room.onMessage('party_invite', (inv: { from: string; partyId: string }) => {
      useGameStore.getState().setPartyInvite(inv);
    });

    room.onMessage('party_invite_cancelled', ({ partyId }: { partyId: string }) => {
      if (useGameStore.getState().partyInvite?.partyId === partyId) useGameStore.getState().setPartyInvite(null);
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
      // Leaving on purpose clears this.room first, so here the server or the network ended the connection
      if (this.room === room) {
        this.room = null;
        useGameStore.setState({
          status: 'error',
          errorText: code === CLOSE_CODE_SESSION_REPLACED ? 'This character signed in from another session' : 'Connection to the game server was lost',
        });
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
