// Level, quest-chain and daily limits. The server enforces them; the client only shows the reason.
import type { QuestDef } from './world-catalog.js';
import { QUESTS } from './world.js';

export interface QuestProgressState {
  status: 'active' | 'completed';
  progress: Record<string, number>;
  completedCount: number;
  /** Epoch milliseconds; kept for daily quests only. */
  lastCompletedAt?: number;
}

/** The NPC who takes the finished quest. */
export const questTurnInNpcId = (def: QuestDef) => def.turnInNpcId ?? def.giverNpcId;

/** Whether talking to the NPC opens the dialogue box instead of a service window. */
export const npcHasDialogue = (npcId: string) =>
  Object.values(QUESTS).some((q) => q.viaNpc && (q.giverNpcId === npcId || questTurnInNpcId(q) === npcId));

export interface QuestLock {
  code: 'LEVEL_REQUIRED' | 'QUEST_LOCKED' | 'DAILY_DONE' | 'QUEST_DONE';
  message: string;
}

const utcDay = (ms: number) => Math.floor(ms / 86_400_000);

export const levelRequiredMessage = (minLevel: number) => `Requires level ${minLevel}.`;

/** Why a character cannot accept the quest now, or null when it can. */
export function questLock(def: QuestDef, level: number, quests: Record<string, QuestProgressState>, now: number): QuestLock | null {
  if (level < def.minLevel) return { code: 'LEVEL_REQUIRED', message: levelRequiredMessage(def.minLevel) };
  if (def.requiresQuestId && !quests[def.requiresQuestId]?.completedCount) {
    return { code: 'QUEST_LOCKED', message: `Complete "${QUESTS[def.requiresQuestId]?.name}" first.` };
  }
  // Told once: repeating it would also farm the gear it gives
  if (def.viaNpc && !def.daily && quests[def.id]?.completedCount) return { code: 'QUEST_DONE', message: 'Already completed.' };
  const last = quests[def.id]?.lastCompletedAt;
  if (def.daily && last !== undefined && utcDay(last) === utcDay(now)) {
    return { code: 'DAILY_DONE', message: 'Done for today. Resets at 00:00 UTC.' };
  }
  return null;
}

/** Story quests can be repeated without limit, so they give their gems only once. Daily quests give them every day. */
export const questGems = (def: QuestDef, completedCount: number) => (def.daily || completedCount === 0 ? (def.rewards.gems ?? 0) : 0);
