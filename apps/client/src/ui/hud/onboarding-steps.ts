import type { PrivateSyncPayload, SyncedPlayer } from '../../store/game-store.js';

export const STEPS = [
  { id: 'move', title: 'Move', text: 'Click the ground or use WASD to walk around.' },
  { id: 'talk', title: 'Talk', text: 'Click a townsperson, such as Captain Rowan, to talk.' },
  { id: 'attack', title: 'Fight', text: 'Follow an exit to find monsters. Click one (or press Tab), then press 1-5 to attack and use skills.' },
  { id: 'equip', title: 'Gear up', text: 'Accept a loot drop, open Bag/Bank (I) and equip it.' },
  { id: 'turnin', title: 'Turn in', text: "Finish a quest's objectives, then go back to the quest giver." },
] as const;

export type StepId = (typeof STEPS)[number]['id'];

export interface Snapshot {
  me: Pick<SyncedPlayer, 'cellId' | 'x' | 'y'>;
  data: Pick<PrivateSyncPayload, 'cooldowns' | 'equipped' | 'quests'>;
}

/** Steps the player has visibly done since `base` was taken. */
export function detectSteps(base: Snapshot, now: Snapshot, talking: boolean): StepId[] {
  const quests = Object.values(now.data.quests);
  const done: Record<StepId, boolean> = {
    move: now.me.cellId !== base.me.cellId || Math.hypot(now.me.x - base.me.x, now.me.y - base.me.y) > 24,
    // shortcut: the quest giver window and the Quests menu button look alike in the store, so either one counts
    talk: talking || quests.length > Object.keys(base.data.quests).length,
    attack: [1, 2, 3, 4, 5].some((slot) => (now.data.cooldowns[slot] ?? 0) > (base.data.cooldowns[slot] ?? 0)),
    equip: Object.entries(now.data.equipped).some(([slot, id]) => id !== null && id !== base.data.equipped[slot]),
    turnin: quests.some((q) => q.completedCount > 0),
  };
  return STEPS.map((s) => s.id).filter((id) => done[id]);
}
