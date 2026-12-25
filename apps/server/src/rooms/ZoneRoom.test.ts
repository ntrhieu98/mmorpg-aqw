import { matchMaker } from '@colyseus/core';
import { Client as ColyseusClient, type Room } from '@colyseus/sdk';
import type { CharacterSnapshot } from '@aethelore/db';
import {
  CLASSES,
  ECONOMY_ITEMS,
  MERGE_RECIPES,
  MONSTERS,
  QUESTS,
  REP_RANK_THRESHOLDS,
  WORLD_MAPS,
  levelRequiredMessage,
  xpToNextLevel,
  type WorldMapCellDef,
} from '@aethelore/shared';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { createGameServer, type RunningGameServer } from '../index.js';
import { StructuredLogger } from '../services/logger.js';
import { configureZoneRoomDeps, type ZoneRoomDeps } from './ZoneRoom.js';

// Fixtures, so these tests do not depend on game content
const QUEST = 'q_test_trial';
const QUEST_GOLD = 240;
const DAILY = 'q_test_daily';
const ERRAND = 'q_test_errand';
const TALK = 'q_test_talk';
const WOODS = 'test-woods';
const PLATE = 'armor_test_plate';

MONSTERS.test_slime = { id: 'test_slime', name: 'Test Slime', level: 2, maxHp: 320, minDmg: 14, maxDmg: 22, attackMs: 2200, xp: 65, cp: 45, gold: 28, respawnMs: 4000, spriteHeight: 100, drops: [] };
MONSTERS.test_warden = { id: 'test_warden', name: 'Test Warden', level: 8, maxHp: 2200, minDmg: 38, maxDmg: 54, attackMs: 2100, xp: 340, cp: 190, gold: 185, respawnMs: 600, spriteHeight: 200, isBoss: true, drops: [], phaseTwo: { banner: 'The Test Warden wakes!', telegraphLabel: 'ROOTS!' } };

const cell = (id: string, extra: Partial<WorldMapCellDef> = {}): WorldMapCellDef => ({
  id,
  title: id,
  walkmesh: [[100, 500], [1500, 500], [1500, 700], [100, 700]],
  pads: { Spawn: { x: 400, y: 600, facing: 1 } },
  exits: ['Camp', 'Post'].map((to) => ({ id: `to_${to}`, label: to, x: 100, y: 600, targetCell: to, targetPad: 'Spawn' })),
  npcs: [],
  spawns: [],
  ...extra,
});
const npc = (id: string, name: string) => ({ id, name, role: 'quest' as const, x: 500, y: 600 });
WORLD_MAPS[WOODS] = {
  ...WORLD_MAPS['citadel-hub']!,
  id: WOODS,
  name: 'Test Woods',
  minLevel: 1,
  startCell: 'Enter',
  startPad: 'Spawn',
  cells: {
    Enter: cell('Enter', { spawns: [{ monsterId: 'test_slime', x: 900, y: 600 }] }),
    Camp: cell('Camp', { safeZone: true, npcs: [npc('npc_test_giver', 'Gil Giver')] }),
    Post: cell('Post', { safeZone: true, npcs: [npc('npc_test_taker', 'Tam Taker')] }),
    Lair: cell('Lair', { spawns: [{ monsterId: 'test_warden', x: 900, y: 600 }] }),
  },
};

ECONOMY_ITEMS[PLATE] = { id: PLATE, name: 'Test Plate', category: 'armor', rarity: 'common', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, hpPct: 0.1, damageReduction: 0.25, desc: '' };

const base = { giverNpcId: 'npc_test_giver', mapId: WOODS, minLevel: 1 };
QUESTS[QUEST] = {
  ...base,
  id: QUEST,
  name: 'Test Trial',
  objectives: [
    { kind: 'kill', targetId: 'test_slime', count: 3, label: 'Slimes' },
    { kind: 'collect_temp', targetId: 'temp_test_badge', count: 2, label: 'Badges' },
  ],
  rewards: { xp: 350, cp: 160, gold: QUEST_GOLD, gems: 25, factionRep: { factionId: 'order_of_light', amount: 200 }, itemIds: ['token_oak_essence'] },
};
QUESTS[DAILY] = {
  ...base,
  id: DAILY,
  name: 'Test Daily',
  daily: true,
  objectives: [{ kind: 'kill', targetId: 'test_slime', count: 2, label: 'Slimes' }],
  rewards: { xp: 50, cp: 20, gold: 60, gems: 5 },
};
QUESTS[ERRAND] = {
  ...base,
  id: ERRAND,
  name: 'Test Errand',
  viaNpc: true,
  turnInNpcId: 'npc_test_taker',
  objectives: [{ kind: 'kill', targetId: 'test_slime', count: 1, label: 'Slime' }],
  rewards: { xp: 10, cp: 5, gold: 70 },
};
QUESTS[TALK] = {
  ...base,
  id: TALK,
  name: 'Test Talk',
  viaNpc: true,
  objectives: [{ kind: 'talk', targetId: 'npc_test_taker', count: 1, label: 'Talk to Tam' }],
  rewards: { xp: 10, cp: 5, gold: 10 },
};
const questReady = (completedCount = 0): CharacterSnapshot['quests'] => ({
  [QUEST]: { status: 'active', progress: { test_slime: 3, temp_test_badge: 2 }, completedCount },
});

interface Session {
  room: Room;
  /** Resolves with the close code once the server or the client ends the connection. */
  left: Promise<number>;
  messages: Array<{ type: string; body: any }>;
  last: (type: string) => any;
  intent: (intent: Record<string, unknown>) => void;
}

let game: RunningGameServer;
let logger: StructuredLogger;
let roomSeq = 100;

/** Applies to rooms created afterwards; every join() below opens a new room unless told otherwise. */
function configure(overrides: Partial<ZoneRoomDeps> = {}): void {
  const { repo, auth, redis, metrics } = game;
  configureZoneRoomDeps({ repo, auth, redis, metrics, logger, devCommands: false, ...overrides });
}

async function join(token: string, roomNumber = roomSeq++, options: Record<string, unknown> = {}): Promise<Session> {
  const room = await new ColyseusClient(`ws://127.0.0.1:${game.port}`).joinOrCreate('zone', {
    token,
    mapId: 'citadel-hub',
    instanceKey: `citadel-hub-${roomNumber}`,
    roomNumber,
    ...options,
  });
  const messages: Session['messages'] = [];
  room.onMessage('*', (type: any, body: any) => messages.push({ type: String(type), body }));
  const left = new Promise<number>((resolve) => room.onLeave((code) => resolve(code)));
  const session: Session = {
    room,
    left,
    messages,
    last: (type) => messages.filter((m) => m.type === type).at(-1)?.body,
    intent: (intent) => room.send('intent', intent),
  };
  await vi.waitFor(() => expect(session.last('private_sync')).toBeDefined());
  return session;
}

const guest = async () => {
  const { token, character } = await game.auth.createGuest();
  return { token, id: character.id };
};
const load = async (id: string) => (await game.repo.loadCharacter(id))!;

beforeAll(async () => {
  game = await createGameServer({ port: 0, host: '127.0.0.1', silent: true });
  logger = new StructuredLogger('test', true);
  configure();
});
afterEach(() => {
  vi.restoreAllMocks();
  configure();
});
afterAll(async () => {
  await game.shutdown();
});

describe('/grantgems', () => {
  it('grants nothing and is not broadcast as chat unless dev commands are enabled', async () => {
    const { token, id } = await guest();
    const s = await join(token);

    s.intent({ type: 'chat_send', channel: 'zone', text: '/grantgems 5000' });
    await vi.waitFor(() => expect(s.last('chat_message')).toBeDefined());

    expect(s.last('chat_message').channel).toBe('system');
    expect((await load(id)).gems).toBe(50);
    await s.room.leave();
  });

  it('grants gems when dev commands are enabled', async () => {
    configure({ devCommands: true });
    const { token, id } = await guest();
    const s = await join(token);

    s.intent({ type: 'chat_send', channel: 'zone', text: '/grantgems 500' });

    await vi.waitFor(async () => expect((await load(id)).gems).toBe(550));
    await s.room.leave();
  });
});

describe('one session per character', () => {
  it('closes the older session and hands its unsaved progress to the new one', async () => {
    const { token } = await guest();
    const first = await join(token);
    first.intent({ type: 'quest_accept', questId: QUEST });
    await vi.waitFor(() => expect(first.last('private_sync').quests[QUEST]).toBeDefined());

    const second = await join(token);

    expect(await first.left).toBe(4100);
    expect(second.last('private_sync').quests[QUEST].status).toBe('active');
    await second.room.leave();
  });

  it('leaves exactly one session alive after simultaneous joins', async () => {
    const { token } = await guest();
    const alive = new Set<string>();

    const joins = await Promise.allSettled([join(token), join(token), join(token)]);
    const sessions = joins.flatMap((j) => (j.status === 'fulfilled' ? [j.value] : []));
    for (const s of sessions) {
      alive.add(s.room.sessionId);
      void s.left.then(() => alive.delete(s.room.sessionId));
    }

    await vi.waitFor(() => expect(alive.size).toBe(1));
    // The survivor is not evicted later and the character is not locked for the next login
    const next = await join(token);
    await vi.waitFor(() => expect(alive.size).toBe(0));
    await next.room.leave();
  });

  it('lets a character back in after a join that failed', async () => {
    const { token } = await guest();
    // onAuth loads once, onJoin loads again: fail the second one
    const real = game.repo.loadCharacter.bind(game.repo);
    let calls = 0;
    vi.spyOn(game.repo, 'loadCharacter').mockImplementation(async (id) => {
      calls += 1;
      if (calls === 2) throw new Error('db down');
      return real(id);
    });
    await expect(join(token)).rejects.toThrow();

    const s = await join(token);
    await s.room.leave();
  });

  it('still saves and unlocks the character when leaving the zone fails halfway', async () => {
    const { token } = await guest();
    const first = await join(token);
    first.intent({ type: 'quest_accept', questId: QUEST });
    await vi.waitFor(() => expect(first.last('private_sync').quests[QUEST]).toBeDefined());
    vi.spyOn(game.redis, 'removePlayerPresence').mockImplementationOnce(() => {
      throw new Error('redis down');
    });
    await first.room.leave();

    const second = await join(token);

    expect(second.last('private_sync').quests[QUEST].status).toBe('active');
    await second.room.leave();
  });
});

describe('quest requirements', () => {
  const done = { status: 'completed' as const, progress: {}, completedCount: 1 };
  const guestWith = async (patch: Parameters<typeof game.repo.saveCharacterProgress>[1]) => {
    const g = await guest();
    await game.repo.saveCharacterProgress(g.id, patch);
    return { ...g, s: await join(g.token) };
  };

  it('refuses a quest above the level of the character', async () => {
    const { s } = await guestWith({ level: 4 });
    s.intent({ type: 'quest_accept', questId: 'q_harbor_slick' });
    await vi.waitFor(() => expect(s.last('action_error')?.code).toBe('LEVEL_REQUIRED'));
    expect(s.last('private_sync').quests).toEqual({});
    await s.room.leave();
  });

  it('opens the next quest of a chain only after the one before it', async () => {
    const locked = await guestWith({ level: 30 });
    locked.s.intent({ type: 'quest_accept', questId: 'q_harbor_ledgers' });
    await vi.waitFor(() => expect(locked.s.last('action_error')?.code).toBe('QUEST_LOCKED'));
    await locked.s.room.leave();

    const open = await guestWith({ level: 30, quests: { q_harbor_slick: done } });
    open.s.intent({ type: 'quest_accept', questId: 'q_harbor_ledgers' });
    await vi.waitFor(() => expect(open.s.last('private_sync').quests.q_harbor_ledgers?.status).toBe('active'));
    await open.s.room.leave();
  });

  it('gives a daily quest once per day, also after rejoining', async () => {
    const goals = Object.fromEntries(QUESTS[DAILY]!.objectives.map((o) => [o.targetId, o.count]));
    const { s, token } = await guestWith({ quests: { [DAILY]: { status: 'active', progress: goals, completedCount: 0 } } });
    s.intent({ type: 'quest_turnin', questId: DAILY });
    await vi.waitFor(() => expect(s.last('private_sync').quests[DAILY].status).toBe('completed'));
    await s.room.leave();

    const again = await join(token);
    again.intent({ type: 'quest_accept', questId: DAILY });
    await vi.waitFor(() => expect(again.last('action_error')?.code).toBe('DAILY_DONE'));
    await again.room.leave();
  });

  it('pays a daily quest again the next day', async () => {
    const goals = Object.fromEntries(QUESTS[DAILY]!.objectives.map((o) => [o.targetId, o.count]));
    const { s, id, token } = await guestWith({ quests: { [DAILY]: { status: 'active', progress: goals, completedCount: 0 } } });
    s.intent({ type: 'quest_turnin', questId: DAILY });
    await vi.waitFor(() => expect(s.last('private_sync').quests[DAILY].status).toBe('completed'));
    await s.room.leave();
    const { gold, gems, quests } = await load(id);

    await game.repo.saveCharacterProgress(id, {
      quests: { ...quests, [DAILY]: { ...quests[DAILY]!, lastCompletedAt: Date.now() - 86_400_000 } },
    });
    const accepted = await join(token);
    accepted.intent({ type: 'quest_accept', questId: DAILY });
    await vi.waitFor(() => expect(accepted.last('private_sync').quests[DAILY].status).toBe('active'));
    await accepted.room.leave();

    const active = (await load(id)).quests[DAILY]!;
    await game.repo.saveCharacterProgress(id, { quests: { [DAILY]: { ...active, progress: goals } } });
    const again = await join(token);
    again.intent({ type: 'quest_turnin', questId: DAILY });
    await vi.waitFor(() => expect(again.last('private_sync').quests[DAILY]).toMatchObject({ status: 'completed', completedCount: 2 }));
    const paid = await load(id);
    expect(paid.gold).toBe(gold + QUESTS[DAILY]!.rewards.gold);
    expect(paid.gems).toBe(gems + QUESTS[DAILY]!.rewards.gems!);
    await again.room.leave();
  });

  it('does not reopen a daily quest that was accepted the next day and abandoned', async () => {
    const lastCompletedAt = Date.now();
    const { s } = await guestWith({ quests: { [DAILY]: { status: 'active', progress: {}, completedCount: 1, lastCompletedAt } } });
    s.intent({ type: 'quest_abandon', questId: DAILY });
    await vi.waitFor(() => expect(s.last('private_sync').quests[DAILY]).toEqual({ ...done, lastCompletedAt }));
    await s.room.leave();
  });

  it('keeps the progress when an active quest is accepted again', async () => {
    const { s } = await guestWith({ quests: questReady() });
    s.intent({ type: 'quest_accept', questId: QUEST });
    s.intent({ type: 'quest_accept', questId: 'q_harbor_slick' });
    await vi.waitFor(() => expect(s.last('action_error')?.code).toBe('LEVEL_REQUIRED'));
    expect(s.last('private_sync').quests[QUEST].progress).toEqual(questReady()[QUEST]!.progress);
    await s.room.leave();
  });
});

describe('level requirements', () => {
  const HARBOR = { mapId: 'saltwind-harbor', instanceKey: 'saltwind-harbor-61' };

  it('keeps characters below the required level out of a map', async () => {
    const low = await guest();
    await expect(join(low.token, 61, HARBOR)).rejects.toThrow(levelRequiredMessage(5));
    // The refused join must not keep the character locked
    await (await join(low.token)).room.leave();

    const high = await guest();
    await game.repo.saveCharacterProgress(high.id, { level: 5 });
    await (await join(high.token, 61, HARBOR)).room.leave();
  });

  it('does not transfer through a portal to a map above the level', async () => {
    const { token, id } = await guest();
    await game.repo.saveCharacterProgress(id, { level: 5 });
    const s = await join(token, 62, { mapId: 'saltwind-harbor', instanceKey: 'saltwind-harbor-62', targetCell: 'Wreck' });
    s.intent({ type: 'cell_exit', exitId: 'to_dunes' });
    await vi.waitFor(() => expect(s.last('action_error')).toEqual({ code: 'LEVEL_REQUIRED', message: levelRequiredMessage(11) }));
    expect(s.last('room_transfer')).toBeUndefined();
    await s.room.leave();
  });

  it('refuses to sell or equip gear above the level, before taking any money', async () => {
    const { token, id } = await guest();
    await game.repo.grantCurrency(id, { gold: 1000 }, 'test');
    await game.repo.acceptDrop({
      characterId: id,
      dropId: `level-${id}`,
      spec: { itemId: 'armor_sunward', storageTag: 'NORMAL', unique: true, maxStack: 1 },
      qty: 1,
    });
    const gold = (await load(id)).gold;
    const s = await join(token);
    for (const intent of [
      { type: 'shop_buy', shopId: 'citadel_general', itemId: 'armor_gravebound' },
      { type: 'equip_item', itemId: 'armor_sunward' },
    ]) {
      const before = s.messages.length;
      s.intent(intent);
      await vi.waitFor(() =>
        expect(s.messages.slice(before).find((m) => m.type === 'action_error')?.body.code).toBe('LEVEL_REQUIRED'),
      );
    }
    expect((await load(id)).gold).toBe(gold);
    expect(s.last('private_sync').equipped.armor).toBe('armor_vanguard');
    await s.room.leave();
  });
});

describe('quest turn-in', () => {
  it('pays once when two sessions of one character turn in the same quest', async () => {
    const { token, id } = await guest();
    await game.repo.saveCharacterProgress(id, { quests: questReady() });
    const before = (await load(id)).gold;
    const a = await join(token);
    const b = await join(token);

    for (const s of [a, b]) s.intent({ type: 'quest_turnin', questId: QUEST });

    await vi.waitFor(() => expect(b.last('private_sync').quests[QUEST].status).toBe('completed'));
    await b.room.leave();
    expect((await load(id)).gold - before).toBe(QUEST_GOLD);
  });

  it('pays once when one session sends the turn-in twice, and saves the whole reward at once', async () => {
    const { token, id } = await guest();
    await game.repo.saveCharacterProgress(id, { quests: questReady() });
    const before = (await load(id)).gold;
    const s = await join(token);

    s.intent({ type: 'quest_turnin', questId: QUEST });
    s.intent({ type: 'quest_turnin', questId: QUEST });
    await vi.waitFor(() => expect(s.last('private_sync').quests[QUEST].status).toBe('completed'));

    // Still connected: nothing here relies on the save made when leaving
    const saved = await load(id);
    expect(saved.gold - before).toBe(QUEST_GOLD);
    // 350 XP is one level (120) and 230 left over
    expect(saved).toMatchObject({ level: 2, xp: 230, reputations: { order_of_light: 200 } });
    expect(saved.classes[saved.activeClassId]?.classPoints).toBe(160);
    expect(saved.quests[QUEST]).toEqual({ status: 'completed', progress: {}, completedCount: 1 });
    expect(saved.inventory.find((i) => i.itemId === 'token_oak_essence')?.qty).toBe(1);
    expect(s.last('private_sync')).toMatchObject({ gold: saved.gold, level: 2, xp: 230, quests: saved.quests });
    await s.room.leave();
    expect((await load(id)).xp).toBe(230);
  });

  it('keeps the quest ready when the payout fails, so the player can retry', async () => {
    const { token, id } = await guest();
    await game.repo.saveCharacterProgress(id, { quests: questReady() });
    const before = (await load(id)).gold;
    const s = await join(token);
    vi.spyOn(game.repo, 'completeQuest').mockRejectedValueOnce(new Error('db down'));

    s.intent({ type: 'quest_turnin', questId: QUEST });
    await vi.waitFor(() => expect(s.last('action_error')).toBeDefined());
    s.intent({ type: 'quest_turnin', questId: QUEST });
    await vi.waitFor(() => expect(s.last('private_sync').quests[QUEST].status).toBe('completed'));

    expect((await load(id)).gold - before).toBe(QUEST_GOLD);
    await s.room.leave();
  });

  it('gives nothing and closes the quest when that completion was already paid', async () => {
    const { token, id } = await guest();
    await game.repo.completeQuest({ characterId: id, questId: QUEST, completion: 1, gold: 240, gems: 25, items: [], progress: {} });
    await game.repo.saveCharacterProgress(id, { quests: questReady() });
    const before = await load(id);
    const s = await join(token);

    s.intent({ type: 'quest_turnin', questId: QUEST });
    await vi.waitFor(() => expect(s.last('action_error')?.code).toBe('QUEST_ALREADY_REWARDED'));

    expect(s.last('private_sync').quests[QUEST]).toMatchObject({ status: 'completed', completedCount: 1 });
    await s.room.leave();
    expect(await load(id)).toMatchObject({ gold: before.gold, gems: before.gems, xp: before.xp });
  });

  it('pays the gems of a story quest only the first time', async () => {
    const { token, id } = await guest();
    const before = await load(id);
    await game.repo.saveCharacterProgress(id, { quests: questReady(0) });
    const first = await join(token);
    first.intent({ type: 'quest_turnin', questId: QUEST });
    await vi.waitFor(() => expect(first.last('private_sync').quests[QUEST].status).toBe('completed'));
    await first.room.leave();
    expect((await load(id)).gems - before.gems).toBe(QUESTS[QUEST]!.rewards.gems);

    await game.repo.saveCharacterProgress(id, { quests: questReady(1) });
    const second = await join(token);
    second.intent({ type: 'quest_turnin', questId: QUEST });
    await vi.waitFor(() => expect(second.last('private_sync').quests[QUEST]).toMatchObject({ status: 'completed', completedCount: 2 }));
    await second.room.leave();

    const after = await load(id);
    expect(after.gems - before.gems).toBe(QUESTS[QUEST]!.rewards.gems);
    expect(after.gold - before.gold).toBe(2 * QUEST_GOLD);
  });

  it('remembers past completions when a repeated quest is abandoned, so the next one is paid', async () => {
    const { token, id } = await guest();
    await game.repo.saveCharacterProgress(id, { quests: questReady(1) });
    const s = await join(token);

    s.intent({ type: 'quest_abandon', questId: QUEST });
    await vi.waitFor(() => expect(s.last('private_sync').quests[QUEST].status).toBe('completed'));
    s.intent({ type: 'quest_accept', questId: QUEST });
    await vi.waitFor(() => expect(s.last('private_sync').quests[QUEST].status).toBe('active'));

    expect(s.last('private_sync').quests[QUEST].completedCount).toBe(1);
    await s.room.leave();
  });
});

describe('potions', () => {
  const TONIC = 'potion_crimson_tonic';
  const count = (inventory: CharacterSnapshot['inventory']) => inventory.find((i) => i.itemId === TONIC)?.qty ?? 0;

  it('drinks one per cooldown, and it stays gone after signing in again', async () => {
    const { token, id } = await guest();
    const s = await join(token);

    s.intent({ type: 'cast_skill', slot: 6 });
    s.intent({ type: 'cast_skill', slot: 6 });
    await vi.waitFor(() => expect(count(s.last('private_sync').inventory)).toBe(4));
    await s.room.leave();

    expect(count((await load(id)).inventory)).toBe(4);
    const again = await join(token);
    expect(count(again.last('private_sync').inventory)).toBe(4);
    await again.room.leave();
  });

  it('keeps the potion and the cooldown when using it fails', async () => {
    const { token, id } = await guest();
    const s = await join(token);
    vi.spyOn(game.repo, 'consumeItem').mockRejectedValueOnce(new Error('db down'));

    s.intent({ type: 'cast_skill', slot: 6 });
    await vi.waitFor(() => expect(s.last('action_error')).toBeDefined());
    expect(count((await load(id)).inventory)).toBe(5);

    s.intent({ type: 'cast_skill', slot: 6 });
    await vi.waitFor(() => expect(count(s.last('private_sync').inventory)).toBe(4));
    await s.room.leave();
  });
});

describe('room options chosen by the client', () => {
  it.each([
    ['a key that belongs to another map', { mapId: 'fracture-rift', instanceKey: 'citadel-hub-77', roomNumber: 77 }],
    ['a key that belongs to another room number', { instanceKey: 'citadel-hub-78', roomNumber: 5 }],
    ['an unknown map', { mapId: 'nowhere', instanceKey: 'nowhere-1', roomNumber: 1 }],
    ['a map named after an object method', { mapId: 'constructor', instanceKey: 'constructor-1', roomNumber: 1 }],
    ['a fractional room number', { instanceKey: 'citadel-hub-1.5', roomNumber: 1.5 }],
    ['a negative room number', { instanceKey: 'citadel-hub--1', roomNumber: -1 }],
  ])('refuses %s', async (_case, options) => {
    const { token } = await guest();

    await expect(join(token, 1, options)).rejects.toThrow('Unknown room');
  });

  it('keeps the real room listed when a bad request for it is refused', async () => {
    const s = await join((await guest()).token, 1);

    await expect(join((await guest()).token, 1, { mapId: 'nowhere', instanceKey: 'nowhere-1' })).rejects.toThrow();

    expect(game.redis.listRooms().map((r) => r.instanceKey)).toContain('citadel-hub-1');
    await s.room.leave();
  });

  it('refuses to open a second room for a key in use, until the first one closes', async () => {
    const key = 'citadel-hub-310';
    const listed = () => game.redis.listRooms().some((r) => r.instanceKey === key);
    const create = async () =>
      new ColyseusClient(`ws://127.0.0.1:${game.port}`).create('zone', {
        token: (await guest()).token,
        mapId: 'citadel-hub',
        instanceKey: key,
        roomNumber: 310,
      });
    const s = await join((await guest()).token, 310);

    // Twice: a refused attempt must not free the key either
    await expect(create()).rejects.toThrow('This room is full');
    await expect(create()).rejects.toThrow('This room is full');
    expect(listed()).toBe(true);

    await s.room.leave();
    await vi.waitFor(() => expect(listed()).toBe(false));
    const reopened = await create();
    expect(listed()).toBe(true);
    await reopened.leave();
  });

  it('refuses a player when the room is full instead of opening a second one', async () => {
    const s = await join((await guest()).token, 311);
    matchMaker.getLocalRoomById(s.room.roomId)!.maxClients = 1;

    await expect(join((await guest()).token, 311)).rejects.toThrow('This room is full');

    expect(game.redis.listRooms().map((r) => r.instanceKey)).toContain('citadel-hub-311');
    await s.room.leave();
  });

  it('decides the capacity and privacy itself', async () => {
    const pub = await join((await guest()).token, 300, { maxClients: 1, isPrivate: true });
    const priv = await join((await guest()).token, 4300, { maxClients: 1, isPrivate: false });

    const second = await join((await guest()).token, 300);
    expect(second.room.roomId).toBe(pub.room.roomId);
    const listed = (key: string) => game.redis.listRooms().find((r) => r.instanceKey === key);
    expect(listed('citadel-hub-300')?.isPrivate).toBe(false);
    expect(listed('citadel-hub-4300')?.isPrivate).toBe(true);

    const metrics = await (await fetch(`http://127.0.0.1:${game.port}/metrics`)).json();
    const shown = metrics.rooms.map((r: { instanceKey: string }) => r.instanceKey);
    expect(shown).toContain('citadel-hub-300');
    expect(shown).not.toContain('citadel-hub-4300');
    expect(metrics.activeRooms).toBe(game.redis.listRooms().length);
    for (const s of [pub, priv, second]) await s.room.leave();
  });

  it('starts in the default cell when the requested one is not a real cell', async () => {
    const { token, id } = await guest();
    const s = await join(token, roomSeq++, { targetCell: 'constructor', targetPad: 'constructor' });
    await s.room.leave();

    expect((await load(id)).currentCellId).toBe('Square');
  });
});

describe('internal errors', () => {
  const SQL = 'Failed query: select "password_hash" from "accounts" params: someone';
  const post = (path: string, body: unknown, token?: string) =>
    fetch(`http://127.0.0.1:${game.port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    });

  it('are logged but not shown to the player who sent the intent', async () => {
    const s = await join((await guest()).token);
    const logged = vi.spyOn(logger, 'error');
    vi.spyOn(game.repo, 'consumeItem').mockRejectedValueOnce(new Error(SQL, { cause: new Error('connection lost') }));

    s.intent({ type: 'cast_skill', slot: 6 });
    await vi.waitFor(() => expect(s.last('action_error')).toBeDefined());

    expect(s.last('action_error').code).toBe('ACTION_FAILED');
    expect(s.last('action_error').message).not.toContain('query');
    expect(logged).toHaveBeenCalledWith('intent_failed', expect.objectContaining({ error: 'connection lost' }));
    await s.room.leave();
  });

  it('still shows errors the player can act on', async () => {
    const s = await join((await guest()).token);

    s.intent({ type: 'bank_transfer', itemId: 'potion_crimson_tonic', direction: 'to_bank', qty: 50 });
    await vi.waitFor(() => expect(s.last('action_error')?.code).toBe('INSUFFICIENT_ITEMS'));
    await s.room.leave();
  });

  it('are not shown when joining fails', async () => {
    const { token } = await guest();
    vi.spyOn(game.repo, 'loadCharacter').mockRejectedValueOnce(new Error(SQL));
    const err = await join(token).catch((e: Error) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).message).not.toContain('query');

    await expect(join('not-a-token')).rejects.toThrow('Invalid auth token');
  });

  it('answer 500 without details on every REST route that uses the database', async () => {
    const { token } = await guest();
    for (const method of ['authenticateAccount', 'createGuestAccount', 'upgradeGuestAccount', 'getAccountById'] as const) {
      vi.spyOn(game.repo, method).mockRejectedValue(new Error(SQL));
    }
    const credentials = { username: 'someone', password: 'secret1' };

    const responses = [
      await post('/api/auth/login', credentials),
      await post('/api/auth/guest', {}),
      await post('/api/auth/upgrade', credentials, token),
      await fetch(`http://127.0.0.1:${game.port}/api/auth/me`, { headers: { Authorization: `Bearer ${token}` } }),
    ];

    for (const res of responses) {
      expect(res.status).toBe(500);
      expect(await res.text()).not.toContain('query');
    }
  });

  it('keep bad input at 400, wrong passwords at 401 and taken names at 409', async () => {
    const taken = { username: `taken_${roomSeq++}`, password: 'secret1' };
    expect((await post('/api/auth/upgrade', taken, (await guest()).token)).status).toBe(200);

    expect((await post('/api/auth/guest', '{not json')).status).toBe(400);
    expect((await post('/api/auth/guest', { characterName: 'System' })).status).toBe(400);
    expect((await post('/api/auth/login', { username: 'x' })).status).toBe(400);
    expect((await post('/api/auth/login', { ...taken, password: 'wrong' })).status).toBe(401);
    expect((await post('/api/auth/upgrade', taken, (await guest()).token)).status).toBe(409);
  });

  it('stops password guessing before the password is checked', async () => {
    game.redis.clearRateLimit('auth:');
    const checked = vi.spyOn(game.repo, 'authenticateAccount');
    const statuses: number[] = [];
    for (let i = 0; i < 15; i += 1) {
      statuses.push((await post('/api/auth/login', { username: 'someone', password: `guess${i}` })).status);
    }
    game.redis.clearRateLimit('auth:');

    expect(statuses.slice(0, 10)).toEqual(Array(10).fill(401));
    expect(statuses.slice(10)).toEqual(Array(5).fill(429));
    expect(checked).toHaveBeenCalledTimes(10);
  });

  it('limits guest accounts per address, apart from the login attempts', async () => {
    game.redis.clearRateLimit('auth:');
    game.redis.clearRateLimit('guest:');
    const created = vi.spyOn(game.repo, 'createGuestAccount');
    const statuses: number[] = [];
    for (let i = 0; i < 65; i += 1) {
      const res = await fetch(`http://127.0.0.1:${game.port}/api/auth/guest`, {
        method: 'POST',
        // A forged proxy header must not buy a fresh allowance
        headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': `10.0.0.${i}` },
        body: '{}',
      });
      statuses.push(res.status);
    }

    expect(statuses).toEqual([...Array(60).fill(201), ...Array(5).fill(429)]);
    expect(created).toHaveBeenCalledTimes(60);
    const login = { username: 'someone', password: 'guess00' };
    expect((await post('/api/auth/login', login)).status).toBe(401);

    game.redis.clearRateLimit('guest:');
    for (let i = 0; i < 10; i += 1) await post('/api/auth/login', login);
    expect((await post('/api/auth/login', login)).status).toBe(429);
    expect((await post('/api/auth/guest', {})).status).toBe(201);
    game.redis.clearRateLimit('auth:');
    game.redis.clearRateLimit('guest:');
  });

  it('creates no account for a join without a token', async () => {
    const created = vi.spyOn(game.repo, 'createGuestAccount');

    await expect(join(undefined as unknown as string)).rejects.toThrow('Invalid auth token');
    expect(created).not.toHaveBeenCalled();
  });
});

describe('room lookup without signing in', () => {
  it('does not tell where a player is', async () => {
    const { token, character } = await game.auth.createGuest('Hidden Hero');
    const s = await join(token, 1500, { mapId: WOODS, instanceKey: `${WOODS}-1500` });

    const res = await fetch(`http://127.0.0.1:${game.port}/api/rooms/resolve`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ gotoPlayer: character.name }),
    });

    // The unknown field is ignored, so this is the answer to an empty request
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ mapId: 'citadel-hub', isPrivate: false });
    await s.room.leave();
  });
});

describe('monster kills', () => {
  it('still rewards everyone else when one gold payment fails on a damage-over-time kill', async () => {
    const unhandled = vi.fn();
    process.on('unhandledRejection', unhandled);
    const map = { mapId: WOODS, instanceKey: `${WOODS}-5` };
    const [a, b] = [await guest(), await guest()];
    const sessions = [await join(a.token, 5, map), await join(b.token, 5, map)];
    const room = matchMaker.getLocalRoomById(sessions[0]!.room.roomId) as any;
    const monster = [...room.monsterRuntimes.values()].find((m: any) => m.cellId === 'Enter');
    const real = game.repo.grantCurrency.bind(game.repo);
    vi.spyOn(game.repo, 'grantCurrency').mockImplementation(async (id, ...rest) => {
      if (id === a.id) throw new Error('db down');
      return real(id, ...rest);
    });
    const logged = vi.spyOn(logger, 'error');
    const goldBefore = (await load(b.id)).gold;

    const now = Date.now();
    for (const s of sessions) monster.threatTable.set(s.room.sessionId, 10);
    monster.auras.set('dot', { id: 'dot', name: 'dot', kind: 'DOT', sourceId: sessions[0]!.room.sessionId, stacks: 1, stackMode: 'refresh', tickPower: 50, nextTickAt: now, expiresAt: now + 9000 });
    monster.schema.hp = 1;

    await vi.waitFor(() => { for (const s of sessions) expect(s.last('private_sync').xp).toBeGreaterThan(0); }, { timeout: 3000 });
    process.off('unhandledRejection', unhandled);
    expect(unhandled).not.toHaveBeenCalled();
    expect((await load(b.id)).gold).toBeGreaterThan(goldBefore);
    expect(logged).toHaveBeenCalledWith('kill_gold_failed', expect.objectContaining({ characterId: a.id }));
    for (const s of sessions) await s.room.leave();
  });

  it('ignores quest ids that are built-in object keys, also ones already saved', async () => {
    const roomNumber = roomSeq++;
    const map = { mapId: WOODS, instanceKey: `${WOODS}-${roomNumber}` };
    const [a, b] = [await guest(), await guest()];
    await game.repo.saveCharacterProgress(a.id, { quests: { constructor: { status: 'active', progress: {}, completedCount: 0 } } as unknown as CharacterSnapshot['quests'] });
    const [sa, sb] = [await join(a.token, roomNumber, map), await join(b.token, roomNumber, map)];

    for (const questId of ['constructor', '__proto__', QUEST]) sb.intent({ type: 'quest_accept', questId });
    await vi.waitFor(() => expect(Object.hasOwn(sb.last('private_sync').quests, QUEST)).toBe(true));
    expect(Object.keys(sb.last('private_sync').quests)).toEqual([QUEST]);

    const room = matchMaker.getLocalRoomById(sa.room.roomId) as any;
    const monster = [...room.monsterRuntimes.values()].find((m: any) => m.cellId === 'Enter');
    // The player with the broken quest comes first, so an error there would skip the other one
    for (const s of [sa, sb]) monster.threatTable.set(s.room.sessionId, 10);
    await room.handleMonsterDeath(monster, Date.now());

    await vi.waitFor(() => expect(sb.last('private_sync').quests[QUEST].progress.test_slime).toBe(1));
    expect(sa.last('private_sync').xp).toBeGreaterThan(0);
    for (const s of [sa, sb]) await s.room.leave();
  });

  /** Puts `count` players in a fresh room and lets them kill one monster together. */
  async function killMonster(count: number) {
    const roomNumber = roomSeq++;
    const map = { mapId: WOODS, instanceKey: `${WOODS}-${roomNumber}` };
    const players = [];
    for (let i = 0; i < count; i += 1) {
      const p = await guest();
      players.push({ ...p, gold: (await load(p.id)).gold, s: await join(p.token, roomNumber, map) });
    }
    const room = matchMaker.getLocalRoomById(players[0]!.s.room.roomId) as any;
    const monster = [...room.monsterRuntimes.values()].find((m: any) => m.cellId === 'Enter');
    const now = Date.now();
    for (const p of players) monster.threatTable.set(p.s.room.sessionId, 10);
    monster.auras.set('dot', { id: 'dot', name: 'dot', kind: 'DOT', sourceId: players[0]!.s.room.sessionId, stacks: 1, stackMode: 'refresh', tickPower: 50, nextTickAt: now, expiresAt: now + 9000 });
    monster.schema.hp = 1;
    return { players, reward: monster.def.gold as number };
  }

  it.each([
    ['the payment never reached the database', false],
    ['the payment was committed but its reply was lost', true],
  ])('pays the kill gold exactly once when %s', async (_name, committed) => {
    configure({ autosaveMs: 100 });
    const real = game.repo.grantCurrency.bind(game.repo);
    const grant = vi.spyOn(game.repo, 'grantCurrency').mockImplementation(real).mockImplementationOnce(async (...args) => {
      if (committed) await real(...args);
      throw new Error('db down');
    });

    const { players, reward } = await killMonster(2);

    await vi.waitFor(() => { for (const p of players) expect(p.s.last('private_sync').gold).toBe(p.gold + reward); }, { timeout: 3000 });
    expect(grant).toHaveBeenCalledTimes(3);
    for (const p of players) {
      expect((await load(p.id)).gold).toBe(p.gold + reward);
      await p.s.room.leave();
    }
  });

  it.each([
    ['rewards a healer who restored health to someone fighting the monster', 0.3, true],
    ['gives nothing for healing a fighter who is already at full health', 1, false],
  ])('%s', async (_name, fighterHp, rewarded) => {
    const roomNumber = roomSeq++;
    const map = { mapId: WOODS, instanceKey: `${WOODS}-${roomNumber}` };
    const [fighter, healer] = [await guest(), await guest()];
    const [f, h] = [await join(fighter.token, roomNumber, map), await join(healer.token, roomNumber, map)];
    const [fighterGold, healerGold] = [(await load(fighter.id)).gold, (await load(healer.id)).gold];
    const room = matchMaker.getLocalRoomById(f.room.roomId) as any;
    const monster = [...room.monsterRuntimes.values()].find((m: any) => m.cellId === 'Enter');
    // Stunned, so the fighter's health only changes through the heal
    monster.auras.set('stun', { id: 'stun', name: 'stun', kind: 'STUN', sourceId: '', stacks: 1, stackMode: 'refresh', expiresAt: Date.now() + 60_000 });
    monster.threatTable.set(f.room.sessionId, 10);
    const vitals = room.playerRuntimes.get(f.room.sessionId).schema.vitals;
    vitals.hp = Math.round(vitals.maxHp * fighterHp);
    const healerRt = room.playerRuntimes.get(h.room.sessionId);
    healerRt.snapshot.activeClassId = 'luminar';

    h.intent({ type: 'cast_skill', slot: 2 });
    await vi.waitFor(() => expect(healerRt.skillCooldowns.has(2)).toBe(true));
    await room.handleMonsterDeath(monster, Date.now());

    await vi.waitFor(async () => expect((await load(fighter.id)).gold).toBe(fighterGold + monster.def.gold), { timeout: 3000 });
    expect((await load(healer.id)).gold).toBe(healerGold + (rewarded ? monster.def.gold : 0));
    expect(healerRt.snapshot.xp > 0).toBe(rewarded);
    await f.room.leave();
    await h.room.leave();
  });

  it('pays an outstanding kill gold before the player who leaves is released', async () => {
    const grant = vi.spyOn(game.repo, 'grantCurrency').mockRejectedValueOnce(new Error('db down'));
    const { players, reward } = await killMonster(1);
    const [p] = players;
    await vi.waitFor(() => expect(grant).toHaveBeenCalled(), { timeout: 3000 });

    await p!.s.room.leave();

    await vi.waitFor(async () => expect((await load(p!.id)).gold).toBe(p!.gold + reward), { timeout: 3000 });
  });
});

describe('player attacks', () => {
  /** One player next to a stunned forest monster that has plenty of health. */
  async function duel() {
    const { token } = await guest();
    const roomNumber = roomSeq++;
    const s = await join(token, roomNumber, { mapId: WOODS, instanceKey: `${WOODS}-${roomNumber}` });
    const room = matchMaker.getLocalRoomById(s.room.roomId) as any;
    const monster = [...room.monsterRuntimes.values()].find((m: any) => m.cellId === 'Enter');
    monster.def = { ...monster.def, maxHp: 100_000 };
    monster.schema.maxHp = monster.schema.hp = 100_000;
    for (const m of room.monsterRuntimes.values()) m.nextAttackAt = Infinity;
    const player = room.playerRuntimes.get(s.room.sessionId);
    player.schema.x = monster.schema.x - 60;
    player.schema.y = monster.schema.y;
    player.schema.targetId = monster.id;
    const events = () => s.messages.filter((m) => m.type === 'combat_event').map((m) => m.body);
    return { s, room, monster, player, events };
  }

  it('Emberbrand takes its burst off the monster and credits the attacker', async () => {
    const { s, monster, player, events } = await duel();
    player.snapshot.enhancements.weapon = { type: 'fighter', level: 1, perk: 'emberbrand' };
    // 0.2 is below the 25% proc chance and above the crit and dodge rolls of a fresh character
    vi.spyOn(Math, 'random').mockReturnValue(0.2);

    await vi.waitFor(() => {
      s.intent({ type: 'cast_skill', slot: 1 });
      expect(events().some((e) => e.label === 'Emberbrand')).toBe(true);
    }, { timeout: 4000, interval: 200 });

    const mine = events().filter((e) => e.sourceId === s.room.sessionId && e.targetId === monster.id);
    const burst = mine.findIndex((e) => e.label === 'Emberbrand');
    expect(mine[burst].amount).toBe(Math.max(15, Math.round(mine[burst - 1].amount * 1.15)));
    const dealt = 100_000 - monster.schema.hp;
    expect(dealt).toBeGreaterThanOrEqual(mine.reduce((sum, e) => sum + e.amount, 0));
    expect(monster.threatTable.get(s.room.sessionId)).toBe(dealt);
    await s.room.leave();
  });

  it('kills a monster when the Emberbrand burst takes its last health', async () => {
    const { s, room, monster, player } = await duel();
    vi.spyOn(Math, 'random').mockReturnValue(0.2);
    const skill = CLASSES[player.snapshot.activeClassId]!.skills[0]!;
    await room.executeSkill(player, 'WARRIOR_TANK', skill, 0, Date.now());
    const hit = 100_000 - monster.schema.hp;

    // More than the hit alone, less than hit and burst together
    monster.schema.hp = Math.round(hit * 1.5);
    player.snapshot.enhancements.weapon = { type: 'fighter', level: 1, perk: 'emberbrand' };
    await room.executeSkill(player, 'WARRIOR_TANK', skill, 0, Date.now());

    expect(monster.schema.dead).toBe(true);
    await s.room.leave();
  });

  it("Templar's Consecrate heals, and more with the rank 4 healing bonus", async () => {
    const { s, room, monster, player } = await duel();
    player.snapshot.activeClassId = 'templar';
    vi.spyOn(Math, 'random').mockReturnValue(0.5);
    const skill = CLASSES.templar!.skills.find((k) => k.id === 'tp_cons')!;
    const healedAt = async (healOutMult: number) => {
      player.derived = { ...player.derived, healOutMult };
      player.schema.vitals.hp = 1;
      await room.executeSkill(player, 'WARRIOR_TANK', skill, 0, Date.now());
      return player.schema.vitals.hp - 1;
    };

    const plain = await healedAt(1);
    expect(plain).toBeGreaterThan(0);
    expect(await healedAt(2)).toBeGreaterThan(plain * 1.8);
    await s.room.leave();
  });

  describe('target picking', () => {
    /** The duel with a second monster that comes later in the map but stands closer. */
    async function crowded() {
      const d = await duel();
      const near = [...d.room.monsterRuntimes.values()].find((m: any) => m.cellId === 'Lair');
      near.cellId = 'Enter';
      near.schema.x = d.player.schema.x + 20;
      near.schema.y = d.player.schema.y;
      d.player.schema.targetId = '';
      d.player.schema.vitals.mp = 100;
      const swings = vi.spyOn(d.room, 'executeSkill');
      return { ...d, near, swings };
    }

    it.each([1, 2])('slot %i takes the nearest monster when none is selected', async (slot) => {
      const { s, near, player, swings } = await crowded();
      s.intent({ type: 'cast_skill', slot });
      await vi.waitFor(() => expect(swings).toHaveBeenCalled());
      expect(player.schema.targetId).toBe(near.id);
      await s.room.leave();
    });

    it('keeps a selected monster that stands farther', async () => {
      const { s, monster, player, swings } = await crowded();
      player.schema.targetId = monster.id;
      s.intent({ type: 'cast_skill', slot: 1 });
      await vi.waitFor(() => expect(swings).toHaveBeenCalled());
      expect(player.schema.targetId).toBe(monster.id);
      await s.room.leave();
    });
  });

  describe('auto-attack loop', () => {
    /** Long enough for several room ticks. */
    const someTicks = () => new Promise((r) => setTimeout(r, 300));

    /** A duel in which one request has already caused the first swing. */
    async function fighting() {
      const d = await duel();
      const swings = vi.spyOn(d.room, 'executeSkill');
      const makeReady = () => d.player.skillCooldowns.set(1, 0);
      d.s.intent({ type: 'cast_skill', slot: 1 });
      await vi.waitFor(() => expect(swings).toHaveBeenCalledTimes(1));
      return { ...d, swings, makeReady };
    }

    it('keeps swinging after one request, never before the cooldown ends', async () => {
      const { s, player, swings } = await fighting();
      for (const count of [2, 3]) {
        const readyAt = player.skillCooldowns.get(1);
        await vi.waitFor(() => expect(swings).toHaveBeenCalledTimes(count), { timeout: 5000, interval: 20 });
        expect(swings.mock.calls[count - 1]![4]).toBeGreaterThanOrEqual(readyAt);
      }
      await s.room.leave();
    }, 15_000);

    it('starts from a request made during the cooldown', async () => {
      const { s, room, player } = await duel();
      const swings = vi.spyOn(room, 'executeSkill');
      const readyAt = Date.now() + 400;
      player.skillCooldowns.set(1, readyAt);
      s.intent({ type: 'cast_skill', slot: 1 });
      await vi.waitFor(() => expect(swings).toHaveBeenCalledTimes(1), { timeout: 3000 });
      expect(swings.mock.calls[0]![4]).toBeGreaterThanOrEqual(readyAt);
      await s.room.leave();
    });

    /** A duel in which one request has made the hero run to a distant monster. */
    async function running() {
      const d = await duel();
      const swings = vi.spyOn(d.room, 'executeSkill');
      const makeReady = () => d.player.skillCooldowns.set(1, 0);
      const startX = d.monster.schema.x - 700;
      d.player.schema.x = startX;
      d.s.intent({ type: 'cast_skill', slot: 1 });
      await vi.waitFor(() => expect(d.player.schema.x).toBeGreaterThan(startX));
      return { ...d, swings, makeReady };
    }

    type Fight = Awaited<ReturnType<typeof fighting>>;
    const stops: [string, (f: Fight) => Promise<unknown>][] = [
      ['the target dies, also after it respawns', async ({ room, monster }) => {
        await room.handleMonsterDeath(monster, Date.now());
        await someTicks();
        monster.respawnAt = 0;
        await vi.waitFor(() => expect(monster.schema.dead).toBe(false));
      }],
      ['the target is cleared', async ({ s, player }) => {
        s.intent({ type: 'select_target', targetId: null });
        await vi.waitFor(() => expect(player.schema.targetId).toBe(''));
      }],
      ['another target is selected', async ({ s, room, monster, player }) => {
        room.monsterRuntimes.set('other', { ...monster, id: 'other' });
        s.intent({ type: 'select_target', targetId: 'other' });
        await vi.waitFor(() => expect(player.schema.targetId).toBe('other'));
      }],
      ['the player moves by hand', async ({ s, player }) => {
        const { x, y } = player.schema;
        s.intent({ type: 'move_to', x: x - 10, y });
        await vi.waitFor(() => expect(player.schema.x).toBe(x - 10));
      }],
      ['the player leaves the cell', async ({ room, monster, player }) => {
        room.handleCellExit(player, 'to_Camp', Date.now());
        expect(player.schema.cellId).toBe('Camp');
        // At once, or choosing the old target again before the next tick would keep the loop
        expect(player.autoAttackTargetId).toBe('');
        // Near enough by coordinates, so only the cell change can stop the loop
        player.schema.x = monster.schema.x - 60;
        player.schema.y = monster.schema.y;
      }],
      ['the player dies, also after coming back', async ({ monster, player }) => {
        player.schema.vitals.dead = true;
        player.respawnAt = Date.now() + 200;
        await vi.waitFor(() => expect(player.schema.vitals.dead).toBe(false));
        expect(player.moveTarget).toBeNull();
        player.schema.x = monster.schema.x - 60;
        player.schema.y = monster.schema.y;
      }],
    ];
    it.each([['swinging', fighting], ['running', running]].flatMap(([state, start]) =>
      stops.map(([when, stop]) => [state, when, start, stop] as [string, string, () => Promise<Fight>, (f: Fight) => Promise<unknown>]),
    ))('stops %s when %s', async (_state, _when, start, stop) => {
      const fight = await start();
      await stop(fight);
      await someTicks();
      fight.swings.mockClear();
      fight.makeReady();
      const { x } = fight.player.schema;
      await someTicks();
      expect(fight.player.schema.x).toBe(x);
      expect(fight.swings).not.toHaveBeenCalled();
      await fight.s.room.leave();
    });

    it('waits without errors while stunned, then goes on', async () => {
      const { s, player, swings, makeReady } = await fighting();
      player.auras.set('stun', { key: 'stun', id: 'stun', name: 'Stun', kind: 'STUN', stacks: 1, expiresAt: Date.now() + 60_000 });
      makeReady();
      await someTicks();
      expect(swings).toHaveBeenCalledTimes(1);
      expect(s.last('action_error')).toBeUndefined();

      player.auras.delete('stun');
      await vi.waitFor(() => expect(swings).toHaveBeenCalledTimes(2));
      await s.room.leave();
    });

    const stun = (player: any) =>
      player.auras.set('stun', { key: 'stun', id: 'stun', name: 'Stun', kind: 'STUN', stacks: 1, expiresAt: Date.now() + 60_000 });
    /** Expired rather than deleted, as it ends in play. */
    const endStun = (player: any) => {
      player.auras.get('stun').expiresAt = 0;
    };

    it('stops a run while stunned, then runs on and hits', async () => {
      const { s, monster, player, swings } = await running();
      vi.spyOn(Math, 'random').mockReturnValue(0.5);
      stun(player);
      const { x } = player.schema;
      await someTicks();
      expect(player.schema.x).toBe(x);
      expect(player.schema.anim).not.toBe('run');
      expect(player.autoAttackTargetId).toBe(monster.id);
      expect(swings).not.toHaveBeenCalled();

      endStun(player);
      await vi.waitFor(() => expect(monster.schema.hp).toBeLessThan(monster.schema.maxHp), { timeout: 5000 });
      expect(player.schema.x).toBeGreaterThan(x);
      await s.room.leave();
    });

    it('stops a move by hand while stunned', async () => {
      const { s, player } = await duel();
      const startX = player.schema.x;
      s.intent({ type: 'move_to', x: startX - 600, y: player.schema.y });
      await vi.waitFor(() => expect(player.schema.x).toBeLessThan(startX));
      stun(player);
      const { x } = player.schema;
      await someTicks();
      expect(player.schema.x).toBe(x);
      expect(player.schema.anim).not.toBe('run');
      expect(player.moveTarget).toBeNull();
      await s.room.leave();
    });

    it('ignores a click while stunned and keeps the loop', async () => {
      const { s, monster, player, swings, makeReady } = await fighting();
      stun(player);
      const { x, y, facing } = player.schema;
      s.intent({ type: 'move_to', x: x - 300, y });
      await someTicks();
      expect(player.schema).toMatchObject({ x, y, facing });
      expect(player.schema.anim).not.toBe('run');
      expect(player.autoAttackTargetId).toBe(monster.id);
      expect(s.last('action_error')).toBeUndefined();

      endStun(player);
      makeReady();
      await vi.waitFor(() => expect(swings).toHaveBeenCalledTimes(2));
      await s.room.leave();
    });

    it('keeps a stunned or dead player in the cell', async () => {
      const { s, player } = await fighting();
      const { cellId } = player.schema;
      const leave = () => s.intent({ type: 'cell_exit', exitId: 'to_Camp' });
      stun(player);
      leave();
      await someTicks();
      expect(player.schema.cellId).toBe(cellId);

      endStun(player);
      player.respawnAt = Infinity;
      player.schema.vitals.dead = true;
      leave();
      await someTicks();
      expect(player.schema.cellId).toBe(cellId);

      player.schema.vitals.dead = false;
      leave();
      await vi.waitFor(() => expect(player.schema.cellId).toBe('Camp'));
      await s.room.leave();
    });

    const reach = (d: { player: any; monster: any }) => Math.hypot(d.monster.schema.x - d.player.schema.x, d.monster.schema.y - d.player.schema.y);

    it.each(['vanguard', 'arcanist'])('runs a distant %s into its own range, then attacks', async (classId) => {
      const { s, room, monster, player } = await duel();
      const swings = vi.spyOn(room, 'executeSkill');
      const { range } = CLASSES[classId]!.skills.find((skill) => skill.slot === 1)!;
      player.snapshot.activeClassId = classId;
      player.schema.x = monster.schema.x - 700;
      player.schema.facing = -1;
      s.intent({ type: 'cast_skill', slot: 1 });

      await vi.waitFor(() => expect(swings).toHaveBeenCalled(), { timeout: 5000 });
      expect(reach({ player, monster })).toBeLessThanOrEqual(range);
      // One tick of running is 29 px, or a little more when the room is late
      expect(reach({ player, monster })).toBeGreaterThan(range - 90);
      expect(player.schema.facing).toBe(1);
      const { x } = player.schema;
      await someTicks();
      expect(player.schema.x).toBe(x);
      expect(s.last('action_error')).toBeUndefined();
      await s.room.leave();
    });

    it('stays on the floor when the target stands beyond it', async () => {
      const { s, room, monster, player } = await duel();
      const swings = vi.spyOn(room, 'executeSkill');
      const floorEnd = Math.max(...WORLD_MAPS[WOODS]!.cells.Enter!.walkmesh.map(([, y]) => y));
      monster.schema.y = floorEnd + 180;
      player.schema.x = monster.schema.x - 500;
      s.intent({ type: 'cast_skill', slot: 1 });
      await vi.waitFor(() => expect(swings).toHaveBeenCalled(), { timeout: 5000 });
      expect(player.schema.y).toBeLessThanOrEqual(floorEnd);
      expect(s.last('action_error')).toBeUndefined();
      await s.room.leave();
    });

    it('reports a target that cannot be reached once and stays in place', async () => {
      const { s, monster, player } = await duel();
      monster.schema.y += 2000;
      const { x, y } = player.schema;
      s.intent({ type: 'cast_skill', slot: 1 });
      await vi.waitFor(() => expect(s.last('action_error')?.code).toBe('OUT_OF_RANGE'));
      await someTicks();
      expect(s.messages.filter((m) => m.type === 'action_error')).toHaveLength(1);
      expect(player.schema).toMatchObject({ x, y });
      await s.room.leave();
    });

    it('does not run for the other skills', async () => {
      const { s, monster, player } = await duel();
      const x = monster.schema.x - 700;
      player.schema.x = x;
      player.schema.vitals.mp = 100;
      s.intent({ type: 'cast_skill', slot: 2 });
      await vi.waitFor(() => expect(s.last('action_error')?.code).toBe('OUT_OF_RANGE'));
      await someTicks();
      expect(player.schema.x).toBe(x);
      await s.room.leave();
    });

    it('goes on through other skills, which leave its timer alone', async () => {
      const { s, player, swings, makeReady } = await fighting();
      const readyAt = player.skillCooldowns.get(1);
      player.schema.vitals.mp = 100;
      s.intent({ type: 'cast_skill', slot: 2 });
      await vi.waitFor(() => expect(swings).toHaveBeenCalledTimes(2));
      expect(player.skillCooldowns.get(1)).toBe(readyAt);
      makeReady();
      await vi.waitFor(() => expect(swings).toHaveBeenCalledTimes(3));
      await s.room.leave();
    });

    it('logs a failed swing and swings again', async () => {
      const { s, swings, makeReady } = await fighting();
      const logged = vi.spyOn(logger, 'error');
      swings.mockRejectedValueOnce(new Error('swing broke'));
      makeReady();
      await vi.waitFor(() => expect(swings.mock.calls.length).toBeGreaterThanOrEqual(3));
      expect(logged).toHaveBeenCalledWith('auto_attack_failed', expect.objectContaining({ error: expect.anything() }));
      await s.room.leave();
    });
  });
});

describe('/house', () => {
  it('sends every character to a private room of their own, always the same one', async () => {
    const keys: string[] = [];
    // Ids starting with the same character used to share a room, so 17 players guarantee a clash
    for (let i = 0; i < 17; i++) {
      const { token } = await guest();
      const s = await join(token);
      for (let n = 1; n <= (i === 0 ? 2 : 1); n++) {
        s.intent({ type: 'chat_send', channel: 'zone', text: '/house' });
        await vi.waitFor(() => expect(s.messages.filter((m) => m.type === 'room_transfer')).toHaveLength(n));
      }
      const transfers = s.messages.filter((m) => m.type === 'room_transfer').map((m) => m.body);
      expect(new Set(transfers.map((t) => t.instanceKey)).size).toBe(1);
      expect(transfers[0].isPrivate).toBe(true);
      // The client opens the room through this same check
      expect(game.redis.resolveJoinTarget(transfers[0].instanceKey)).toMatchObject({ roomNumber: transfers[0].roomNumber, isPrivate: true });
      keys.push(transfers[0].instanceKey);
      await s.room.leave();
    }
    expect(new Set(keys).size).toBe(keys.length);
  });
});

describe('raid bosses', () => {
  const raids = Object.values(WORLD_MAPS).flatMap((map) =>
    Object.values(map.cells).flatMap((cell) =>
      cell.spawns.filter((s) => MONSTERS[s.monsterId]!.isRaidBoss).map((s) => ({ mapId: map.id, cellId: cell.id, bossId: s.monsterId })),
    ),
  );

  it.each(raids)('$bossId announces its own phases and attacks', async ({ mapId, cellId, bossId }) => {
    const { token, id } = await guest();
    await game.repo.saveCharacterProgress(id, { level: WORLD_MAPS[mapId]!.minLevel });
    const roomNumber = roomSeq++;
    const s = await join(token, roomNumber, { mapId, instanceKey: `${mapId}-${roomNumber}`, targetCell: cellId });
    const room = matchMaker.getLocalRoomById(s.room.roomId) as any;
    const boss = [...room.monsterRuntimes.values()].find((m: any) => m.def.id === bossId);
    const player = room.playerRuntimes.get(s.room.sessionId);
    const text = MONSTERS[bossId]!.raidText!;
    boss.nextAttackAt = Infinity;
    player.schema.x = boss.schema.x - 60;
    player.schema.y = boss.schema.y;

    for (const [phase, hpRatio, banner] of [[2, 0.65, text.phase2], [3, 0.3, text.phase3]] as const) {
      boss.schema.hp = Math.floor(boss.def.maxHp * hpRatio) + 1;
      await vi.waitFor(() => {
        player.skillCooldowns.clear();
        s.intent({ type: 'cast_skill', slot: 1 });
        expect(s.last('boss_phase')).toMatchObject({ phase, banner });
      }, { timeout: 2000, interval: 100 });
    }
    boss.nextTelegraphAt = 0;
    boss.nextNukeAt = 0;
    await vi.waitFor(() => {
      const labels = [...room.telegraphs.values()].map((tg: any) => tg.label);
      expect(labels).toEqual(expect.arrayContaining([text.groundAoe, text.nukeCleave]));
    });
    await s.room.leave();
  });
});

describe('unlocking classes', () => {
  const classRecipes = Object.values(MERGE_RECIPES).filter((r) => ECONOMY_ITEMS[r.outputItemId]?.unlockClassId);

  it.each(classRecipes)('$id keeps the class locked until its token is crafted, and the unlock is saved', async (recipe) => {
    const classId = ECONOMY_ITEMS[recipe.outputItemId]!.unlockClassId!;
    const { factionId, rank } = recipe.requiredFaction!;
    const { token, id } = await guest();
    await game.repo.grantCurrency(id, { gold: recipe.goldCost }, 'test');
    for (const { itemId, qty } of recipe.ingredients) {
      const { storageTag, unique, maxStack } = ECONOMY_ITEMS[itemId]!;
      await game.repo.acceptDrop({ characterId: id, dropId: `${id}:${itemId}`, spec: { itemId, storageTag, unique, maxStack }, qty });
    }

    let s = await join(token);
    s.intent({ type: 'switch_class', classId });
    await vi.waitFor(() => expect(s.last('action_error')?.code).toBe('CLASS_LOCKED'));
    s.intent({ type: 'merge_craft', recipeId: recipe.id });
    await vi.waitFor(() => expect(s.last('action_error')?.code).toBe('REP_REQUIRED'));
    await s.room.leave();

    await game.repo.saveCharacterProgress(id, { reputations: { [factionId]: REP_RANK_THRESHOLDS[rank - 1]! } });
    s = await join(token);
    s.intent({ type: 'merge_craft', recipeId: recipe.id });
    await vi.waitFor(() => expect(s.last('private_sync').classes[classId]?.unlocked).toBe(true));
    s.intent({ type: 'switch_class', classId });
    await vi.waitFor(() => expect(s.last('private_sync').activeClassId).toBe(classId));
    await s.room.leave();

    const saved = await load(id);
    expect(saved.classes[classId]?.unlocked).toBe(true);
    expect(saved.activeClassId).toBe(classId);
  });

  it('unlocks the class on join for a player whose token was saved but whose unlock was not', async () => {
    const { token, id } = await guest();
    const { storageTag, unique, maxStack } = ECONOMY_ITEMS.class_templar!;
    await game.repo.acceptDrop({ characterId: id, dropId: `${id}:token`, spec: { itemId: 'class_templar', storageTag, unique, maxStack }, qty: 1 });

    const s = await join(token);
    s.intent({ type: 'switch_class', classId: 'templar' });

    await vi.waitFor(() => expect(s.last('private_sync').activeClassId).toBe('templar'));
    await s.room.leave();
  });
});

describe('friends and guilds', () => {
  type Player = Awaited<ReturnType<typeof player>>;
  const player = async (level = 10, characterName?: string) => {
    const { token, character } = await game.auth.createGuest(characterName);
    await game.repo.saveCharacterProgress(character.id, { level });
    return { token, id: character.id, name: character.name };
  };
  const enter = async (who: Player, roomNumber?: number) => {
    const s = await join(who.token, roomNumber);
    await vi.waitFor(() => expect(s.last('social_sync')).toBeDefined());
    return s;
  };
  const chats = (s: Session, channel: string) =>
    s.messages.filter((m) => m.type === 'chat_message' && m.body.channel === channel).map((m) => m.body.text as string);
  const refused = (s: Session, code: string) => vi.waitFor(() => expect(s.last('action_error')?.code).toBe(code));
  const say = (s: Session, text: string, channel = 'zone', targetName?: string) =>
    s.intent({ type: 'chat_send', channel, text, targetName });
  /** Everything published before this whisper has reached the listener once it arrives. */
  const flush = async (from: Session, to: Player, listener: Session) => {
    say(from, `/w ${to.name} flush`);
    await vi.waitFor(() => expect(chats(listener, 'whisper')).toContain('flush'));
  };

  async function foundGuild(s: Session, who: Player, tag: string) {
    await game.repo.grantCurrency(who.id, { gold: 6000 }, 'test');
    s.intent({ type: 'guild_create', name: `Guild ${tag}`, tag });
    await vi.waitFor(() => expect(s.last('social_sync').guild?.tag).toBe(tag));
    return s.last('social_sync').guild.id as string;
  }

  async function recruit(leader: Session, member: Session, who: Player, guildId: string) {
    leader.intent({ type: 'guild_invite', targetName: who.name });
    await vi.waitFor(() => expect(chats(leader, 'system')).toContain(`Guild invite sent to ${who.name}.`));
    await vi.waitFor(() => expect(member.last('social_sync').guildInvites).toHaveLength(1));
    member.intent({ type: 'guild_answer', guildId, accept: true });
    await vi.waitFor(() => expect(member.last('social_sync').guild?.id).toBe(guildId));
  }

  it('creates a guild only from the required live level and syncs the gold', async () => {
    const low = await player(9);
    const s = await enter(low);
    await game.repo.grantCurrency(low.id, { gold: 6000 }, 'test');
    s.intent({ type: 'guild_create', name: 'Too Early', tag: 'LOW' });
    await refused(s, 'LEVEL_REQUIRED');
    expect((await game.repo.social.load(low.id)).guild).toBeNull();
    await s.room.leave();

    const who = await player(10);
    const t = await enter(who);
    await game.repo.grantCurrency(who.id, { gold: 6000 }, 'test');
    const before = (await load(who.id)).gold;
    t.intent({ type: 'guild_create', name: 'Lantern Watch', tag: 'LW' });

    await vi.waitFor(() => expect(t.last('private_sync').gold).toBe(before - 5000));
    await vi.waitFor(() => expect(t.last('social_sync').guild).toMatchObject({ tag: 'LW', myRole: 'leader' }));
    expect(game.redis.findPlayerByName(who.name)?.guildTag).toBe('LW');
    await t.room.leave();
  });

  it('syncs both players from request to friendship and echoes whispers', async () => {
    const [a, b] = [await player(), await player()];
    const [sa, sb] = [await enter(a), await enter(b)];

    sa.intent({ type: 'friend_request', targetName: b.name });
    await vi.waitFor(() => expect(sb.last('social_sync').incoming).toMatchObject([{ characterId: a.id }]));
    expect(chats(sb, 'system')).toContain(`${a.name} sent you a friend request.`);
    await vi.waitFor(() => expect(chats(sa, 'system')).toContain(`Friend request sent to ${b.name}.`));
    sb.intent({ type: 'friend_action', action: 'accept', characterId: a.id });

    await vi.waitFor(() => expect(sa.last('social_sync').friends).toMatchObject([{ characterId: b.id }]));
    await vi.waitFor(() => expect(sb.last('social_sync').friends).toMatchObject([{ characterId: a.id }]));
    expect(sa.last('social_sync').online).toEqual({ [b.id]: 'citadel-hub' });
    expect(chats(sa, 'system')).toContain(`${b.name} accepted your friend request.`);

    say(sa, 'psst', 'whisper', b.name);
    await vi.waitFor(() => expect(sa.last('chat_message')).toMatchObject({ from: `To ${b.name}`, text: 'psst' }));
    await Promise.all([sa.room.leave(), sb.room.leave()]);
  });

  it('shows a request made while offline at the next login', async () => {
    const [a, b] = [await player(), await player()];
    const sa = await enter(a);
    sa.intent({ type: 'friend_request', targetName: b.name });
    await vi.waitFor(() => expect(sa.last('social_sync').outgoing).toHaveLength(1));

    const sb = await enter(b);

    expect(sb.last('social_sync').incoming).toMatchObject([{ characterId: a.id }]);
    await Promise.all([sa.room.leave(), sb.room.leave()]);
  });

  it('travels only to an online friend, whose name may contain spaces', async () => {
    const [a, b] = [await player(), await player(10, `Old Tom ${roomSeq}`)];
    const sa = await enter(a);
    const bRoom = roomSeq++;
    let sb = await enter(b, bRoom);

    sa.intent({ type: 'friend_action', action: 'goto', characterId: b.id });
    await refused(sa, 'NOT_FRIENDS');
    sa.intent({ type: 'friend_request', targetName: b.name });
    await vi.waitFor(() => expect(sb.last('social_sync').incoming).toHaveLength(1));
    sb.intent({ type: 'friend_action', action: 'accept', characterId: a.id });
    await vi.waitFor(() => expect(sa.last('social_sync').friends).toHaveLength(1));

    sa.intent({ type: 'friend_action', action: 'goto', characterId: b.id });
    await vi.waitFor(() => expect(sa.last('room_transfer')?.instanceKey).toBe(`citadel-hub-${bRoom}`));
    sa.messages.length = 0;
    say(sa, `/goto ${b.name}`);
    await vi.waitFor(() => expect(sa.last('room_transfer')?.instanceKey).toBe(`citadel-hub-${bRoom}`));

    await sb.room.leave();
    sa.intent({ type: 'friend_action', action: 'goto', characterId: b.id });
    await refused(sa, 'TARGET_OFFLINE');
    await sa.room.leave();
  });

  it('keeps /g out of zone chat and refuses it without a guild', async () => {
    const [a, b] = [await player(), await player()];
    const roomNumber = roomSeq++;
    const [sa, sb] = [await enter(a, roomNumber), await enter(b, roomNumber)];

    say(sa, '/g secret');
    await refused(sa, 'NOT_IN_GUILD');
    await foundGuild(sa, a, 'HUSH');
    say(sa, '/G\tsecret');
    say(sa, '/g');
    say(sa, 'aloud');

    await vi.waitFor(() => expect(chats(sb, 'zone')).toEqual(['aloud']));
    expect(chats(sa, 'guild')).toEqual(['secret']);
    expect(chats(sa, 'system')).toContain('Usage: /g <message>');
    expect(chats(sb, 'guild')).toEqual([]);
    await Promise.all([sa.room.leave(), sb.room.leave()]);
  });

  it('enforces roles, and a kick in another room removes the tag and guild chat at once', async () => {
    const [boss, mate, other] = [await player(), await player(), await player()];
    const [sb, sm, so] = [await enter(boss), await enter(mate), await enter(other)];
    const guildId = await foundGuild(sb, boss, 'KICK');
    await recruit(sb, sm, mate, guildId);
    await vi.waitFor(() => expect(chats(sb, 'system')).toContain(`${mate.name} joined the guild.`));

    sm.intent({ type: 'guild_invite', targetName: other.name });
    await refused(sm, 'GUILD_FORBIDDEN');
    sm.messages.length = 0;
    sm.intent({ type: 'guild_member_action', action: 'kick', characterId: boss.id });
    await refused(sm, 'GUILD_FORBIDDEN');

    say(sm, 'hello', 'guild');
    await vi.waitFor(() => expect(chats(sb, 'guild')).toContain('hello'));
    await flush(sb, other, so);
    expect(chats(so, 'guild')).toEqual([]);

    sb.intent({ type: 'guild_member_action', action: 'kick', characterId: mate.id });
    await vi.waitFor(() => expect(sm.last('social_sync')?.guild).toBeNull());
    expect(chats(sm, 'system')).toContain('You were removed from the guild.');
    expect(chats(sb, 'system')).not.toContain('You were removed from the guild.');
    expect(game.redis.findPlayerByName(mate.name)?.guildTag).toBe('');
    say(sm, '/g still here?');
    await refused(sm, 'NOT_IN_GUILD');
    say(sb, 'after', 'guild');
    await flush(sb, mate, sm);
    expect(chats(sm, 'guild')).not.toContain('after');
    await Promise.all([sb.room.leave(), sm.room.leave(), so.room.leave()]);
  });

  it('does not leak the chat of a guild that reuses a disbanded tag', async () => {
    const [boss, mate, next] = [await player(), await player(), await player()];
    const [sb, sm, sn] = [await enter(boss), await enter(mate), await enter(next)];
    await recruit(sb, sm, mate, await foundGuild(sb, boss, 'ECHO'));

    sb.intent({ type: 'guild_disband' });
    await vi.waitFor(() => expect(sm.last('social_sync').guild).toBeNull());
    expect(chats(sm, 'system')).toContain(`${boss.name} disbanded the guild Guild ECHO.`);
    await foundGuild(sn, next, 'ECHO');
    say(sn, 'new owners', 'guild');
    await vi.waitFor(() => expect(chats(sn, 'guild')).toContain('new owners'));
    await flush(sn, mate, sm);

    expect(chats(sm, 'guild')).toEqual([]);
    await Promise.all([sb.room.leave(), sm.room.leave(), sn.room.leave()]);
  });

  it('keeps the invite rate limit across a reconnect to another room', async () => {
    const who = await player();
    const first = await enter(who);
    for (let i = 0; i < 10; i++) first.intent({ type: 'friend_request', targetName: `Nobody ${i}` });
    await vi.waitFor(() => expect(first.messages.filter((m) => m.type === 'action_error')).toHaveLength(10));
    expect(first.last('action_error').code).toBe('TARGET_NOT_FOUND');
    await first.room.leave();

    const second = await enter(who);
    second.intent({ type: 'guild_invite', targetName: 'Nobody' });

    await refused(second, 'RATE_LIMITED');
    await second.room.leave();
  });

  it('keeps the presence written by the new room when the old one is left afterwards', async () => {
    const who = await player();
    const oldRoom = await enter(who);
    const newNumber = roomSeq++;
    const newRoom = await enter(who, newNumber);
    await oldRoom.left;

    expect(game.redis.findPlayerByName(who.name)?.instanceKey).toBe(`citadel-hub-${newNumber}`);
    game.redis.removePlayerPresence(who.name, 'some-older-session');
    expect(game.redis.findPlayerByName(who.name)).not.toBeNull();
    await newRoom.room.leave();
  });

  describe('block and report', () => {
    const fromIds = (s: Session) => s.messages.filter((m) => m.type === 'chat_message').map((m) => m.body.fromId);
    const block = async (s: Session, who: Player) => {
      s.intent({ type: 'block_player', characterId: who.id });
      await vi.waitFor(() => expect(chats(s, 'system')).toContain(`You blocked ${who.name}.`));
    };
    const partyOf = (s: Session) => (matchMaker.getLocalRoomById(s.room.roomId) as any).state.players.get(s.room.sessionId).partyId as string;
    const reports = () => (game.repo.social as unknown as { reports: Array<Record<string, any>> }).reports;
    const leave = (...sessions: Session[]) => Promise.all(sessions.map((s) => s.room.leave()));

    it('hides zone, emote, whisper, party and guild chat, also after a map change, until unblocked', async () => {
      const [a, b, c] = [await player(), await player(), await player()];
      const roomNumber = roomSeq++;
      const [sa, sb, sc] = [await enter(a, roomNumber), await enter(b, roomNumber), await enter(c, roomNumber)];
      await recruit(sa, sb, b, await foundGuild(sa, a, 'MUTE'));
      sa.intent({ type: 'party_action', action: 'invite', targetName: b.name });
      await vi.waitFor(() => expect(sb.last('party_invite')).toBeDefined());
      sb.intent({ type: 'party_action', action: 'accept' });
      await vi.waitFor(() => expect(partyOf(sb)).toBe(partyOf(sa)));
      await block(sa, b);
      sa.messages.length = 0;

      say(sb, 'zone line');
      say(sb, '/dance');
      say(sb, 'guild line', 'guild');
      say(sb, 'party line', 'party');
      say(sb, 'whisper line', 'whisper', a.name);
      await vi.waitFor(() => expect(sb.messages.filter((m) => m.type === 'chat_message' && m.body.from !== 'System').length).toBeGreaterThanOrEqual(5));
      await flush(sc, a, sa);

      expect(fromIds(sa)).not.toContain(b.id);
      expect(sa.messages.filter((m) => m.type === 'chat_message')).toHaveLength(1);
      expect(sc.messages.find((m) => m.body?.text === 'zone line')?.body.fromId).toBe(b.id);
      const echo = sb.messages.find((m) => m.body?.from === `To ${a.name}`)!.body;
      expect(echo.text).toBe('whisper line');
      expect(echo).not.toHaveProperty('fromId');

      await leave(sa, sb, sc);
      const next = roomSeq++;
      const [ta, tb, tc] = [await enter(a, next), await enter(b, next), await enter(c, next)];
      say(tb, 'again');
      say(tb, 'again', 'guild');
      say(tb, 'again', 'whisper', a.name);
      await vi.waitFor(() => expect(chats(tb, 'whisper')).toHaveLength(1));
      await vi.waitFor(() => expect(chats(tb, 'guild')).toHaveLength(1));
      await flush(tc, a, ta);
      expect(fromIds(ta)).not.toContain(b.id);

      ta.intent({ type: 'unblock_player', characterId: b.id });
      await vi.waitFor(() => expect(chats(ta, 'system')).toContain(`You unblocked ${b.name}.`));
      say(tb, 'back');
      await vi.waitFor(() => expect(chats(ta, 'zone')).toContain('back'));
      await leave(ta, tb, tc);
    });

    it('stays blocked when the friend list cannot be loaded', async () => {
      const [a, b] = [await player(), await player()];
      await game.repo.social.block(a.id, b.id);
      vi.spyOn(game.repo.social, 'load').mockRejectedValue(new Error('db down'));
      const roomNumber = roomSeq++;
      const [sa, sb] = [await join(a.token, roomNumber), await join(b.token, roomNumber)];

      sa.intent({ type: 'social_refresh' });
      say(sb, 'hidden');
      await vi.waitFor(() => expect(chats(sb, 'zone')).toContain('hidden'));
      say(sa, 'own');
      await vi.waitFor(() => expect(chats(sa, 'zone')).toContain('own'));

      expect(chats(sa, 'zone')).toEqual(['own']);
      await leave(sa, sb);
    });

    it('refuses the join when the block list cannot be read', async () => {
      const who = await player();
      vi.spyOn(game.repo.social, 'blockedIds').mockRejectedValueOnce(new Error('db down'));

      await expect(join(who.token)).rejects.toThrow('Could not join the room');
      await leave(await enter(who));
    });

    it('tells the blocked player nothing beyond what an unfriend would', async () => {
      const [a, b, stranger] = [await player(), await player(), await player()];
      const roomNumber = roomSeq++;
      const [sa, sb, sc] = [await enter(a, roomNumber), await enter(b, roomNumber), await enter(stranger, roomNumber)];
      await block(sa, stranger);
      sa.intent({ type: 'friend_request', targetName: b.name });
      await vi.waitFor(() => expect(sb.last('social_sync').incoming).toHaveLength(1));
      sb.intent({ type: 'friend_action', action: 'accept', characterId: a.id });
      await vi.waitFor(() => expect(sa.last('social_sync').friends).toHaveLength(1));
      await flush(sa, stranger, sc);
      expect(sc.messages.filter((m) => m.type === 'social_sync')).toHaveLength(1);
      await flush(sa, b, sb);
      sb.messages.length = 0;

      await block(sa, b);
      await vi.waitFor(() => expect(sb.last('social_sync')?.friends).toEqual([]));
      expect(sb.messages.map((m) => m.type)).toEqual(['social_sync']);
      expect(sb.last('social_sync').blocked).toEqual([]);
      sb.intent({ type: 'friend_request', targetName: a.name });
      await refused(sb, 'CANNOT_SEND');
      await leave(sa, sb, sc);
    });

    it('answers /goto of a player who blocked you like an offline one', async () => {
      const [a, b] = [await player(), await player()];
      const sa = await enter(a);
      const sb = await enter(b);
      await block(sa, b);

      say(sb, `/goto ${a.name}`);
      await vi.waitFor(() => expect(chats(sb, 'system')).toHaveLength(1));
      await sa.room.leave();
      say(sb, `/goto ${a.name}`);
      await vi.waitFor(() => expect(chats(sb, 'system')).toHaveLength(2));

      expect(chats(sb, 'system')).toEqual([`Player "${a.name}" not found.`, `Player "${a.name}" not found.`]);
      expect(sb.last('room_transfer')).toBeUndefined();
      await leave(sb);
    });

    it('refuses party invites across a block and cancels a pending one', async () => {
      const [a, b] = [await player(), await player()];
      const roomNumber = roomSeq++;
      const [sa, sb] = [await enter(a, roomNumber), await enter(b, roomNumber)];
      const invite = (from: Session, name: string) => from.intent({ type: 'party_action', action: 'invite', targetName: name });
      const cancelled = async (from: Session, to: Session, blocker: Session, other: Player, name: string) => {
        invite(from, name);
        await vi.waitFor(() => expect(to.last('party_invite')).toBeDefined());
        await block(blocker, other);
        await vi.waitFor(() => expect(to.last('party_invite_cancelled')).toEqual({ partyId: to.last('party_invite').partyId }));
        to.intent({ type: 'party_action', action: 'accept' });
        to.intent({ type: 'inspect_player', sessionId: from.room.sessionId });
        await vi.waitFor(() => expect(to.last('inspect_result')?.characterId).toBeDefined());
        expect(partyOf(to)).not.toBe(partyOf(from));
        blocker.intent({ type: 'unblock_player', characterId: other.id });
        await vi.waitFor(() => expect(chats(blocker, 'system')).toContain(`You unblocked ${other.name}.`));
        from.intent({ type: 'party_action', action: 'leave' });
        for (const s of [from, to, blocker]) s.messages.length = 0;
      };

      // The blocker is the inviter, then the invited one
      await cancelled(sa, sb, sa, b, b.name);
      await cancelled(sb, sa, sa, b, a.name);

      await block(sa, b);
      invite(sa, b.name);
      await vi.waitFor(() => expect(sa.last('action_error')).toEqual({ code: 'TARGET_BLOCKED', message: 'Unblock this player first.' }));
      invite(sb, a.name);
      await vi.waitFor(() => expect(sb.messages.filter((m) => m.type === 'action_error')).toHaveLength(1));
      invite(sb, 'Nobody Here');
      await vi.waitFor(() => expect(sb.messages.filter((m) => m.type === 'action_error')).toHaveLength(2));
      const [blockedError, missingError] = sb.messages.filter((m) => m.type === 'action_error');
      expect(blockedError!.body).toEqual(missingError!.body);
      expect(partyOf(sa)).toBe('');
      expect(partyOf(sb)).toBe('');
      expect(sa.last('party_invite')).toBeUndefined();
      await leave(sa, sb);
    });

    it('reports with the lines the server delivered, after a block and a map change', async () => {
      const real = game.redis.checkRateLimit.bind(game.redis);
      vi.spyOn(game.redis, 'checkRateLimit').mockImplementation((key, ...rest) => key.endsWith(':chat') || real(key, ...rest));
      const [a, b, c] = [await player(), await player(), await player()];
      const roomNumber = roomSeq++;
      const [sa, sb, sc] = [await enter(a, roomNumber), await enter(b, roomNumber), await enter(c, roomNumber)];
      for (let i = 1; i <= 11; i++) say(sb, `line ${i}`);
      say(sb, 'psst', 'whisper', a.name);
      say(sb, 'not for a', 'whisper', c.name);
      say(sc, 'innocent');
      await vi.waitFor(() => expect(chats(sa, 'zone')).toHaveLength(12));
      await vi.waitFor(() => expect(chats(sa, 'whisper')).toEqual(['psst']));
      await block(sa, b);
      say(sb, 'after block');
      await vi.waitFor(() => expect(chats(sb, 'zone')).toContain('after block'));
      await leave(sa, sb, sc);

      const next = await enter(a);
      next.intent({ type: 'report_player', characterId: b.id, reason: 'harassment', note: 'rude' });
      await vi.waitFor(() => expect(chats(next, 'system')).toContain(`Report about ${b.name} sent. Thank you.`));

      const report = reports().find((r) => r.reporterId === a.id)!;
      expect(report).toMatchObject({ reportedId: b.id, reason: 'harassment', note: 'rude' });
      expect(report.evidence.map((e: any) => e.text)).toEqual([...Array.from({ length: 9 }, (_, i) => `line ${i + 3}`), 'psst']);
      expect(report.evidence.at(-1)).toEqual({ channel: 'whisper', text: 'psst', sentAt: expect.any(Number) });
      await leave(next);
    });

    it('logs neither the note nor chat text when a report fails', async () => {
      const [a, b] = [await player(), await player()];
      const sa = await enter(a);
      const logs = (['debug', 'info', 'warn', 'error'] as const).filter((m) => m in logger).map((m) => vi.spyOn(logger, m as 'error'));
      vi.spyOn(game.repo.social, 'report').mockRejectedValue(
        new Error('Failed query: insert into reports; params: SECRET NOTE, SECRET CHAT', { cause: new Error('connection terminated') }),
      );

      sa.intent({ type: 'report_player', characterId: b.id, reason: 'spam', note: 'SECRET NOTE' });
      await refused(sa, 'ACTION_FAILED');

      const logged = JSON.stringify(logs.map((spy) => spy.mock.calls));
      expect(logged).toContain('intent_failed');
      expect(logged).not.toContain('SECRET');
      await leave(sa);
    });
  });
});

/** A fresh character, optionally patched, standing in a cell of the fixture map. */
async function inWoods(targetCell: string, patch?: Parameters<typeof game.repo.saveCharacterProgress>[1]) {
  const g = await guest();
  if (patch) await game.repo.saveCharacterProgress(g.id, patch);
  const roomNumber = roomSeq++;
  const s = await join(g.token, roomNumber, { mapId: WOODS, instanceKey: `${WOODS}-${roomNumber}`, targetCell });
  const room = matchMaker.getLocalRoomById(s.room.roomId) as any;
  const player = room.playerRuntimes.get(s.room.sessionId);
  const move = async (to: 'Camp' | 'Post') => {
    s.intent({ type: 'cell_exit', exitId: `to_${to}` });
    await vi.waitFor(() => expect(player.schema.cellId).toBe(to));
  };
  /** Resolves once the server has handled everything sent before. */
  const settled = async () => {
    const count = () => s.messages.filter((m) => m.type === 'npc_dialog').length;
    const before = count();
    const npcId = room.mapDef.cells[player.schema.cellId].npcs[0].id;
    s.intent({ type: 'npc_interact', npcId });
    await vi.waitFor(() => expect(count()).toBeGreaterThan(before));
  };
  return { ...g, s, room, player, move, settled };
}

describe('quests given by an NPC', () => {
  const ready = { [ERRAND]: { status: 'active' as const, progress: { test_slime: 1 }, completedCount: 0 } };

  it('is accepted only in the cell of the giver', async () => {
    const { s, move } = await inWoods('Post');
    s.intent({ type: 'quest_accept', questId: ERRAND });
    await vi.waitFor(() => expect(s.last('action_error')).toEqual({ code: 'NPC_REQUIRED', message: 'Talk to Gil Giver in Test Woods.' }));
    expect(s.last('private_sync').quests).toEqual({});

    await move('Camp');
    s.intent({ type: 'quest_accept', questId: ERRAND });
    await vi.waitFor(() => expect(s.last('private_sync').quests[ERRAND]?.status).toBe('active'));
    await s.room.leave();
  });

  it('is turned in only to the turn-in NPC, once, and not taken again', async () => {
    const { s, id, move, settled } = await inWoods('Camp', { quests: ready });
    const before = (await load(id)).gold;
    s.intent({ type: 'quest_turnin', questId: ERRAND });
    await vi.waitFor(() => expect(s.last('action_error')).toEqual({ code: 'NPC_REQUIRED', message: 'Talk to Tam Taker in Test Woods.' }));
    expect((await load(id)).gold).toBe(before);

    await move('Post');
    s.intent({ type: 'quest_turnin', questId: ERRAND });
    s.intent({ type: 'quest_turnin', questId: ERRAND });
    await vi.waitFor(() => expect(s.last('private_sync').quests[ERRAND].status).toBe('completed'));
    await move('Camp');
    s.intent({ type: 'quest_accept', questId: ERRAND });
    await vi.waitFor(() => expect(s.last('action_error')?.code).toBe('QUEST_DONE'));
    await settled();
    await s.room.leave();
    expect((await load(id)).gold).toBe(before + 70);
  });

  it('pays once when the player walks away and abandons while the payout is being saved', async () => {
    const { s, id, move, settled } = await inWoods('Post', { quests: ready });
    const before = (await load(id)).gold;
    const real = game.repo.completeQuest.bind(game.repo);
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const pay = vi.spyOn(game.repo, 'completeQuest').mockImplementation(async (input) => {
      await held;
      return real(input);
    });

    s.intent({ type: 'quest_turnin', questId: ERRAND });
    await vi.waitFor(() => expect(pay).toHaveBeenCalled());
    await move('Camp');
    s.intent({ type: 'quest_abandon', questId: ERRAND });
    s.intent({ type: 'quest_accept', questId: ERRAND });
    s.intent({ type: 'quest_turnin', questId: ERRAND });
    await settled();
    release();
    await vi.waitFor(() => expect(s.last('private_sync').quests[ERRAND]).toEqual({ status: 'completed', progress: {}, completedCount: 1 }));
    await s.room.leave();

    expect(pay).toHaveBeenCalledTimes(1);
    expect(await load(id)).toMatchObject({ gold: before + 70, quests: { [ERRAND]: { status: 'completed', completedCount: 1 } } });
  });
});

describe('talk objectives', () => {
  const talking = { [TALK]: { status: 'active' as const, progress: {}, completedCount: 0 } };

  it('progresses when a living player talks to that NPC, and syncs before the dialog', async () => {
    const { s, player, move, settled } = await inWoods('Camp', { quests: talking });
    s.intent({ type: 'npc_interact', npcId: 'npc_test_taker' });
    await settled();
    expect(player.snapshot.quests[TALK].progress).toEqual({});

    await move('Post');
    player.schema.vitals.dead = true;
    player.respawnAt = Infinity;
    await settled();
    expect(player.snapshot.quests[TALK].progress).toEqual({});

    player.schema.vitals.dead = false;
    const from = s.messages.length;
    await settled();
    expect(s.messages.slice(from).map((m) => m.type).filter((t) => t === 'private_sync' || t === 'npc_dialog')).toEqual(['private_sync', 'npc_dialog']);
    expect(s.last('private_sync').quests[TALK].progress).toEqual({ npc_test_taker: 1 });
    await s.room.leave();
  });
});

describe('talking to the giver', () => {
  it('is met as soon as the quest is accepted from the NPC to talk to', async () => {
    const id = 'q_test_greet';
    QUESTS[id] = { ...QUESTS[TALK]!, id, giverNpcId: 'npc_test_taker' };
    const { s } = await inWoods('Post');
    s.intent({ type: 'quest_accept', questId: id });
    await vi.waitFor(() => expect(s.last('private_sync').quests[id]?.progress).toEqual({ npc_test_taker: 1 }));
    s.intent({ type: 'quest_turnin', questId: id });
    await vi.waitFor(() => expect(s.last('private_sync').quests[id].status).toBe('completed'));
    await s.room.leave();
  });
});

describe('a dead player accepting from the talk target', () => {
  it('is credited only once alive again', async () => {
    const id = 'q_test_dead_greet';
    QUESTS[id] = { ...QUESTS[TALK]!, id, giverNpcId: 'npc_test_taker' };
    const { s, player, settled } = await inWoods('Post');
    player.schema.vitals.dead = true;
    player.respawnAt = Infinity;
    s.intent({ type: 'quest_accept', questId: id });
    await settled();
    expect(player.snapshot.quests[id]).toMatchObject({ status: 'active', progress: {} });

    player.schema.vitals.dead = false;
    s.intent({ type: 'npc_interact', npcId: 'npc_test_taker' });
    await vi.waitFor(() => expect(s.last('private_sync').quests[id].progress).toEqual({ npc_test_taker: 1 }));
    await s.room.leave();
  });
});

describe('level cap', () => {
  it.each([
    ['stops at level 30 and does not bank the rest', 29, xpToNextLevel(29) - 1, 30, 0],
    ['keeps a higher level and its XP, without adding to it', 35, 500, 35, 500],
    ['adds nothing at the cap', 30, 20, 30, 20],
  ])('%s', async (_name, level, xp, levelAfter, xpAfter) => {
    const { token, id } = await guest();
    await game.repo.saveCharacterProgress(id, { level, xp, quests: questReady() });
    const s = await join(token);
    expect(s.last('private_sync')).toMatchObject({ level, xp });
    s.intent({ type: 'quest_turnin', questId: QUEST });
    await vi.waitFor(() => expect(s.last('private_sync').quests[QUEST].status).toBe('completed'));
    expect(s.last('private_sync')).toMatchObject({ level: levelAfter, xp: xpAfter, xpNext: xpToNextLevel(levelAfter) });
    await s.room.leave();
    expect(await load(id)).toMatchObject({ level: levelAfter, xp: xpAfter });
  });
});

describe('gear stats', () => {
  it('changes max HP and damage reduction with the worn armor, without healing', async () => {
    const { token, id } = await guest();
    await game.repo.acceptDrop({ characterId: id, dropId: `plate-${id}`, spec: { itemId: PLATE, storageTag: 'NORMAL', unique: true, maxStack: 1 }, qty: 1 });
    const s = await join(token);
    const player = (matchMaker.getLocalRoomById(s.room.roomId) as any).playerRuntimes.get(s.room.sessionId);
    const vitals = player.schema.vitals;
    // Starter gear has its own HP bonus, so measure without it
    for (const slot of ['armor', 'helm', 'cape']) s.intent({ type: 'unequip_slot', slot });
    await vi.waitFor(() => expect(player.snapshot.equipped).toMatchObject({ armor: null, helm: null, cape: null }));
    const plain = vitals.maxHp;
    const worn = async (intent: Record<string, unknown>, maxHp: number) => {
      s.intent(intent);
      await vi.waitFor(() => expect(vitals.maxHp).toBe(maxHp));
    };

    await worn({ type: 'equip_item', itemId: PLATE }, Math.round(plain * 1.1));
    expect(vitals.hp).toBe(plain);
    expect(s.last('private_sync').derivedStats.allInDr).toBeCloseTo(0.25);

    vitals.hp = vitals.maxHp;
    await worn({ type: 'unequip_slot', slot: 'armor' }, plain);
    expect(vitals.hp).toBe(plain);
    await worn({ type: 'equip_item', itemId: PLATE }, Math.round(plain * 1.1));
    expect(vitals.hp).toBe(plain);
    await s.room.leave();

    const again = await join(token);
    expect(again.last('private_sync').derivedStats.allInDr).toBeCloseTo(0.25);
    await again.room.leave();
  });

  it('takes off an item that leaves the bag', async () => {
    const { token, id } = await guest();
    await game.repo.acceptDrop({ characterId: id, dropId: `plate-${id}`, spec: { itemId: PLATE, storageTag: 'NORMAL', unique: true, maxStack: 1 }, qty: 1 });
    const s = await join(token);
    const player = (matchMaker.getLocalRoomById(s.room.roomId) as any).playerRuntimes.get(s.room.sessionId);
    s.intent({ type: 'unequip_slot', slot: 'armor' });
    await vi.waitFor(() => expect(player.snapshot.equipped.armor).toBeNull());
    const plain = player.schema.vitals.maxHp;
    s.intent({ type: 'equip_item', itemId: PLATE });
    await vi.waitFor(() => expect(player.schema.vitals.maxHp).toBeGreaterThan(plain));

    s.intent({ type: 'bank_transfer', itemId: PLATE, direction: 'to_bank', qty: 1 });
    await vi.waitFor(() => expect(player.snapshot.equipped.armor).toBeNull());
    expect(player.schema.appearance.armorId).toBe('');
    expect(player.schema.vitals.maxHp).toBe(plain);
    await s.room.leave();
  });

  it('drops worn items a save no longer has in the bag', async () => {
    const { token, id } = await guest();
    const save = await game.repo.loadCharacter(id);
    await game.repo.saveCharacterProgress(id, { equipped: { ...save!.equipped, armor: PLATE } });
    const s = await join(token);
    const player = (matchMaker.getLocalRoomById(s.room.roomId) as any).playerRuntimes.get(s.room.sessionId);
    expect(player.snapshot.equipped.armor).toBeNull();
    expect(player.snapshot.equipped.weapon).not.toBeNull();
    expect(player.schema.appearance.armorId).toBe('');
    await s.room.leave();
  });
});

describe('two-phase solo boss', () => {
  it('wakes at half health, slams the ground only, and starts over', async () => {
    const { s, room, player } = await inWoods('Lair');
    const boss = [...room.monsterRuntimes.values()].find((m: any) => m.def.id === 'test_warden');
    boss.nextAttackAt = Infinity;
    boss.threatTable.set(s.room.sessionId, 1);
    const phases = () => s.messages.filter((m) => m.type === 'boss_phase').map((m) => m.body);

    boss.schema.hp = 1101;
    await new Promise((r) => setTimeout(r, 250));
    expect(phases()).toEqual([]);
    boss.schema.hp = 1100;
    await vi.waitFor(() => expect(phases()).toHaveLength(1));
    expect(phases()[0]).toEqual({ from: 'Test Warden', monsterId: boss.id, phase: 2, banner: 'The Test Warden wakes!' });
    expect(boss.schema.phase).toBe(2);
    expect(room.telegraphs.size).toBe(0);

    await vi.waitFor(() => expect(room.telegraphs.size).toBe(1), { timeout: 3000 });
    const [slam] = room.telegraphs.values();
    expect(slam).toMatchObject({ kind: 'ground_aoe', label: 'ROOTS!' });
    expect(phases()).toHaveLength(1);
    const full = player.schema.vitals.hp;
    const slamHits = (dx: number) => {
      player.schema.vitals.hp = full;
      room.resolveTelegraph({ ...slam, x: player.schema.x + dx }, Date.now());
      return player.schema.vitals.hp < full;
    };
    expect(slamHits(slam.radius + 1)).toBe(false);
    expect(slamHits(0)).toBe(true);
    player.schema.vitals.hp = full;

    // The only player is down: the fight starts over
    player.schema.vitals.dead = true;
    player.respawnAt = Infinity;
    await vi.waitFor(() => expect(boss.schema.phase).toBe(1));
    expect(boss.schema.hp).toBe(2200);
    expect(boss.threatTable.size).toBe(0);
    expect(room.telegraphs.size).toBe(0);

    player.schema.vitals.dead = false;
    boss.threatTable.set(s.room.sessionId, 1);
    boss.schema.hp = 100;
    await vi.waitFor(() => expect(boss.schema.phase).toBe(2));
    await room.handleMonsterDeath(boss, Date.now());
    await vi.waitFor(() => expect(boss.schema.dead).toBe(false), { timeout: 3000 });
    expect(boss.schema.phase).toBe(1);
    await s.room.leave();
  });
});

describe('saving progress', () => {
  it('saves while the player is still connected', async () => {
    configure({ autosaveMs: 100 });
    const { token, id } = await guest();
    const s = await join(token);

    s.intent({ type: 'quest_accept', questId: QUEST });

    await vi.waitFor(async () => expect((await load(id)).quests[QUEST]?.status).toBe('active'), { timeout: 3000 });
    await s.room.leave();
  });

  it('logs a failed save without failing the leave, and saves again on the next one', async () => {
    configure({ autosaveMs: 100 });
    const { token, id } = await guest();
    const s = await join(token);
    const logged = vi.spyOn(logger, 'error');
    vi.spyOn(game.repo, 'saveCharacterProgress').mockRejectedValueOnce(new Error('db down'));

    s.intent({ type: 'quest_accept', questId: QUEST });

    await vi.waitFor(() => expect(logged).toHaveBeenCalledWith('character_save_failed', expect.objectContaining({ characterId: id })), { timeout: 3000 });
    await vi.waitFor(async () => expect((await load(id)).quests[QUEST]?.status).toBe('active'), { timeout: 3000 });
    await s.room.leave();
  });

  // Keep last: it stops the server shared by this file
  it('waits for every connected player to be saved before shutdown finishes', async () => {
    const players = await Promise.all([guest(), guest()]);
    for (const p of players) {
      const s = await join(p.token);
      s.intent({ type: 'quest_accept', questId: QUEST });
      await vi.waitFor(() => expect(s.last('private_sync').quests[QUEST]).toBeDefined());
    }
    const real = game.repo.saveCharacterProgress.bind(game.repo);
    vi.spyOn(game.repo, 'saveCharacterProgress').mockImplementation(async (...args) => {
      await new Promise((r) => setTimeout(r, 200));
      return real(...args);
    });

    await game.shutdown();

    for (const p of players) expect((await load(p.id)).quests[QUEST]?.status).toBe('active');
  });
});
