/**
 * Plays every quest over the real client protocol, one fresh character (a party of four for raids) per quest, all at once.
 * Each character has the quest's minimum level, the finished quests it requires and only starter gear, so a pass means
 * the quest can be completed by the weakest player allowed to take it.
 */
import { Client as ColyseusClient, type Room } from '@colyseus/sdk';
import { MONSTERS, QUESTS, WORLD_MAPS, questTurnInNpcId, type QuestDef } from '@aethelore/shared';
import { createGameServer, type RunningGameServer } from './index.js';

const TIME_LIMIT_MS = 240_000;
const PARTY = ['vanguard', 'luminar', 'arcanist', 'shadowblade'];
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

interface Place { mapId: string; cellId: string }
const allCells = Object.values(WORLD_MAPS).flatMap((m) => Object.values(m.cells).map((cell) => ({ mapId: m.id, cellId: cell.id, cell })));
const npcPlace = (npcId: string) => allCells.find((c) => c.cell.npcs.some((n) => n.id === npcId))!;

class Bot {
  room!: Room;
  sync: any;
  mapId = '';
  deaths = 0;
  errors = new Set<string>();
  private wasDead = false;
  constructor(private readonly game: RunningGameServer, readonly token: string, readonly roomNumber: number) {}

  async join(to: Place): Promise<void> {
    await this.room?.leave();
    this.room = await new ColyseusClient(`ws://127.0.0.1:${this.game.port}`).joinOrCreate('zone', {
      token: this.token, mapId: to.mapId, instanceKey: `${to.mapId}-${this.roomNumber}`, roomNumber: this.roomNumber, targetCell: to.cellId, targetPad: 'Left',
    });
    this.mapId = to.mapId;
    this.sync = null;
    this.room.onMessage('*', (type: any, body: any) => {
      if (type === 'private_sync') this.sync = body;
      if (type === 'action_error') this.errors.add(body.code);
    });
    while (!this.sync || !this.me) await sleep(50);
  }
  get me(): any { return (this.room.state as any).players?.get(this.room.sessionId); }
  send(intent: Record<string, unknown>): void { this.room.send('intent', intent); }

  async go(to: Place): Promise<void> {
    if (this.mapId !== to.mapId) return this.join(to);
    while (this.me.cellId !== to.cellId) {
      const cells = WORLD_MAPS[this.mapId]!.cells;
      const from = this.me.cellId as string;
      const queue: Array<[string, string]> = cells[from]!.exits.filter((e) => !e.targetMap).map((e) => [e.targetCell, e.id]);
      const seen = new Set([from]);
      for (const [cell, first] of queue) {
        if (cell === to.cellId) { this.send({ type: 'cell_exit', exitId: first }); break; }
        if (seen.has(cell)) continue;
        seen.add(cell);
        for (const e of cells[cell]!.exits) if (!e.targetMap) queue.push([e.targetCell, first]);
      }
      await sleep(300);
    }
  }

  /** One decision, about as often as a person makes one. */
  act(monsterId: string): void {
    const me = this.me;
    if (me.vitals.dead) {
      if (!this.wasDead) this.deaths++;
      this.wasDead = true;
      return;
    }
    this.wasDead = false;
    for (const t of (this.room.state as any).telegraphs.values()) {
      if (t.cellId === me.cellId && Math.hypot(t.x - me.x, t.y - me.y) < t.radius + 20) {
        this.send({ type: 'move_to', x: t.x > 800 ? t.x - t.radius - 90 : t.x + t.radius + 90, y: me.y });
        return;
      }
    }
    const hp = me.vitals.hp / me.vitals.maxHp;
    if (hp < 0.4) this.send({ type: 'cast_skill', slot: 6 });
    if (!me.vitals.inCombat && hp < 0.7) return this.send({ type: 'rest' });
    const target = [...(this.room.state as any).monsters.values()]
      .filter((m: any) => m.defId === monsterId && !m.dead && m.cellId === me.cellId)
      .sort((a: any, b: any) => Math.hypot(a.x - me.x, a.y - me.y) - Math.hypot(b.x - me.x, b.y - me.y))[0];
    if (!target) return;
    if (me.targetId !== target.id) this.send({ type: 'select_target', targetId: target.id });
    this.send({ type: 'cast_skill', slot: 1 });
    this.send({ type: 'cast_skill', slot: 2 + Math.floor(Math.random() * 4) });
  }
}

async function makeBot(game: RunningGameServer, quest: QuestDef, classId: string, roomNumber: number): Promise<Bot> {
  const { token, character } = await game.auth.createGuest();
  const quests: typeof character.quests = {};
  for (let q = QUESTS[quest.requiresQuestId ?? '']; q; q = QUESTS[q.requiresQuestId ?? '']) quests[q.id] = { status: 'completed', progress: {}, completedCount: 1 };
  const classPoints = quest.minLevel * 250;
  await game.repo.saveCharacterProgress(character.id, {
    level: quest.minLevel, activeClassId: classId, quests, classes: { ...character.classes, [classId]: { classPoints, unlocked: true } },
  });
  return new Bot(game, token, roomNumber);
}

async function play(game: RunningGameServer, quest: QuestDef, roomNumber: number): Promise<string> {
  const started = Date.now();
  const seconds = () => Math.round((Date.now() - started) / 1000);
  const raid = quest.objectives.some((o) => MONSTERS[o.targetId]?.isRaidBoss);
  const bots = await Promise.all((raid ? PARTY : ['vanguard']).map((classId) => makeBot(game, quest, classId, roomNumber)));
  const giver = npcPlace(quest.giverNpcId);
  const status = (b: Bot) => b.sync.quests[quest.id];
  const until = async (what: string, done: () => boolean, step: () => void) => {
    while (!done()) {
      if (Date.now() - started > TIME_LIMIT_MS) throw new Error(`stuck: ${what}`);
      step();
      await sleep(400);
    }
  };
  try {
    await Promise.all(bots.map(async (b) => {
      await b.join(quest.viaNpc ? giver : { mapId: quest.mapId, cellId: WORLD_MAPS[quest.mapId]!.startCell });
      await until('accept', () => status(b)?.status === 'active', () => b.send({ type: 'quest_accept', questId: quest.id }));
      for (const o of quest.objectives) {
        const done = () => (status(b).progress[o.targetId] ?? 0) >= o.count;
        if (o.kind === 'talk') {
          await b.go(npcPlace(o.targetId));
          await until(o.label, done, () => b.send({ type: 'npc_interact', npcId: o.targetId }));
          continue;
        }
        const monster = o.kind === 'kill' ? o.targetId : Object.values(MONSTERS).find((m) => m.drops.some((d) => d.itemId === o.targetId))!.id;
        await b.go(allCells.filter((c) => c.mapId === quest.mapId).sort((x, y) => spawns(y.cell, monster) - spawns(x.cell, monster))[0]!);
        await until(o.label, done, () => b.act(monster));
      }
      if (quest.viaNpc) await b.go(npcPlace(questTurnInNpcId(quest)));
      await until('turn in', () => status(b)?.completedCount > 0, () => b.send({ type: 'quest_turnin', questId: quest.id }));
    }));
    return `ok    ${quest.id} L${quest.minLevel} ${seconds()}s deaths=${bots.map((b) => b.deaths)} ${[...bots[0]!.errors]}`;
  } catch (err) {
    process.exitCode = 1;
    return `FAIL  ${quest.id} L${quest.minLevel} ${(err as Error).message} deaths=${bots.map((b) => b.deaths)} progress=${JSON.stringify(bots.map((b) => status(b)?.progress))} ${[...bots[0]!.errors]}`;
  } finally {
    await Promise.all(bots.map((b) => b.room?.leave()));
  }
}
const spawns = (cell: (typeof allCells)[number]['cell'], monsterId: string) => cell.spawns.filter((s) => s.monsterId === monsterId).length;

const only = process.argv.slice(2);
const game = await createGameServer({ port: 0, host: '127.0.0.1', silent: true });
await Promise.all(Object.values(QUESTS).filter((q) => !only.length || only.includes(q.id)).map(async (q, i) => console.log(await play(game, q, 9100 + i))));
await game.shutdown();
process.exit();
