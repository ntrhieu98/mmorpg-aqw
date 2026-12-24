import { describe, expect, it } from 'vitest';
import { QUESTS, WORLD_MAPS, type QuestDef } from './world-catalog.js';
import { questLock } from './requirements.js';

const DAY = 86_400_000;
const daily = QUESTS.q_daily_oakwood!;
const done = (lastCompletedAt?: number) => ({ status: 'completed' as const, progress: {}, completedCount: 1, lastCompletedAt });

describe('questLock', () => {
  it('reopens a daily quest at midnight UTC, not 24 hours later', () => {
    const lateEvening = 20_000 * DAY + 23 * 3_600_000;
    const quests = { [daily.id]: done(lateEvening) };
    expect(questLock(daily, 1, quests, lateEvening + 3_599_999)?.code).toBe('DAILY_DONE');
    expect(questLock(daily, 1, quests, lateEvening + 3_600_000)).toBeNull();
  });

  it('counts the quest before as done while it is being repeated', () => {
    const quests = { q_harbor_slick: { ...done(), status: 'active' as const } };
    expect(questLock(QUESTS.q_harbor_ledgers!, 30, quests, 0)).toBeNull();
  });

  it('gives an NPC story quest only once, but NPC dailies every day', () => {
    const story: QuestDef = { ...QUESTS.q_harbor_slick!, viaNpc: true };
    const quests = { [story.id]: done(0) };
    expect(questLock(story, 30, quests, DAY)?.code).toBe('QUEST_DONE');
    expect(questLock({ ...story, daily: true }, 30, quests, DAY)).toBeNull();
  });

  it.each(Object.values(QUESTS))('quest $id can be reached', (quest) => {
    expect(quest.minLevel).toBeGreaterThanOrEqual(WORLD_MAPS[quest.mapId]!.minLevel);
    const seen = new Set<string>();
    for (let q: QuestDef | undefined = quest; q; q = q.requiresQuestId ? QUESTS[q.requiresQuestId] : undefined) {
      expect(seen).not.toContain(q.id);
      seen.add(q.id);
      expect(q.minLevel).toBeLessThanOrEqual(quest.minLevel);
      if (q.requiresQuestId) expect(QUESTS).toHaveProperty(q.requiresQuestId);
    }
  });
});
