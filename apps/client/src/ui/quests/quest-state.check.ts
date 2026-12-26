// Self-check for quest-state. From apps/client: tsx src/ui/quests/quest-state.check.ts
import type { QuestDef, QuestProgressState } from '@aethelore/shared';
import { npcMarker, npcQuests, pickView, questGroup } from './quest-state.js';

const quest = (id: string, patch: Partial<QuestDef> = {}): QuestDef => ({
  id,
  name: id,
  giverNpcId: 'a',
  mapId: 'm',
  minLevel: 1,
  viaNpc: true,
  objectives: [{ kind: 'kill', targetId: 'x', count: 2, label: 'x' }],
  rewards: { xp: 1, cp: 1, gold: 1 },
  ...patch,
});
const state = (status: 'active' | 'completed', x = 0, completedCount = 0, lastCompletedAt?: number): QuestProgressState => ({
  status,
  progress: { x },
  completedCount,
  lastCompletedAt,
});
const check = (ok: boolean, what: string) => {
  if (!ok) throw new Error(what);
};
const none = new Set<string>();
const now = Date.UTC(2026, 0, 2, 12);
const kind = (npc: string, defs: QuestDef[], quests: Record<string, QuestProgressState>) =>
  pickView(npcQuests(npc, 5, quests, now, defs), none, none).kind;

const q = quest('q');
check(kind('a', [q], {}) === 'offer', 'offer');
check(kind('a', [q], { q: state('active', 1) }) === 'active', 'active');
check(kind('a', [q], { q: state('active', 2) }) === 'ready', 'ready');
check(kind('a', [q], { q: state('completed', 0, 1) }) === 'greeting', 'completed once');
check(kind('a', [quest('q', { viaNpc: false })], {}) === 'greeting', 'list quests stay out');
check(kind('a', [quest('q', { minLevel: 9 })], {}) === 'greeting', 'locked');

const away = quest('q', { turnInNpcId: 'b' });
check(kind('a', [away], { q: state('active', 2) }) === 'active', 'giver does not take it');
check(kind('b', [away], { q: state('active', 2) }) === 'ready', 'turn-in npc takes it');
check(kind('b', [away], {}) === 'greeting', 'turn-in npc does not offer');

const talk = quest('q', { objectives: [{ kind: 'talk', targetId: 'a', count: 1, label: 't' }] });
check(kind('a', [talk], { q: state('active') }) === 'ready', 'talk here is done');

const daily = quest('q', { daily: true });
check(kind('a', [daily], { q: state('completed', 0, 1, now) }) === 'greeting', 'daily done today');
check(kind('a', [daily], { q: state('completed', 0, 1, now - 86_400_000) }) === 'offer', 'daily reset');

const two = npcQuests('a', 5, { q: state('active') }, now, [q, quest('r')]);
check(pickView(two, none, none).kind === 'active', 'active before offer');
check(pickView(two, none, new Set(['q'])).kind === 'offer', 'moves on to the offer');
check(pickView(two, new Set(['r']), new Set(['q'])).kind === 'active', 'falls back to active');

const marker = (npc: string, def: QuestDef, quests: Record<string, QuestProgressState>) => npcMarker(npc, 5, quests, now, [def]);
check(marker('a', q, {}) === '!', 'marker offer');
check(marker('a', q, { q: state('active', 1) }) === '', 'marker unfinished');
check(marker('a', q, { q: state('active', 2) }) === '?', 'marker ready');
check(marker('a', q, { q: state('completed', 0, 1) }) === '', 'marker done');
const visit = quest('q', { objectives: [{ kind: 'talk', targetId: 'b', count: 1, label: 't' }] });
check(marker('b', visit, {}) === '', 'marker not awaited yet');
check(marker('b', visit, { q: state('active') }) === '?', 'marker awaited');

check(questGroup(q, state('completed', 0, 1)) === 'completed', 'group completed');
check(questGroup(quest('q', { viaNpc: false }), state('completed', 0, 1)) === 'story', 'repeatable stays');
console.log('quest-state ok');
