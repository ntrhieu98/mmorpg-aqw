// Quest rules shared by the NPC dialogue and the quest list. The server decides; this only picks what to show.
import {
  QUESTS,
  WORLD_MAPS,
  questLock,
  questTurnInNpcId,
  type QuestDef,
  type QuestProgressState,
} from '@aethelore/shared';

type Quests = Record<string, QuestProgressState>;

export function findNpc(npcId: string) {
  for (const map of Object.values(WORLD_MAPS)) {
    for (const cell of Object.values(map.cells)) {
      const npc = cell.npcs.find((n) => n.id === npcId);
      if (npc) return { ...npc, mapName: map.name };
    }
  }
  return null;
}

/** `talkingTo` counts a talk objective as met while that NPC is on screen, before the sync arrives. */
export const objectiveCount = (o: QuestDef['objectives'][number], state?: QuestProgressState, talkingTo?: string) =>
  o.kind === 'talk' && o.targetId === talkingTo && state?.status === 'active'
    ? o.count
    : Math.min(o.count, state?.progress[o.targetId] ?? 0);

export const isReady = (def: QuestDef, state?: QuestProgressState, talkingTo?: string) =>
  state?.status === 'active' && def.objectives.every((o) => objectiveCount(o, state, talkingTo) >= o.count);

/** What one NPC has for this character through dialogue. */
export function npcQuests(
  npcId: string,
  level: number,
  quests: Quests,
  now: number,
  defs: QuestDef[] = Object.values(QUESTS),
) {
  const ready: QuestDef[] = [];
  const active: QuestDef[] = [];
  const offer: QuestDef[] = [];
  for (const def of defs) {
    if (!def.viaNpc) continue;
    const gives = def.giverNpcId === npcId;
    const takes = questTurnInNpcId(def) === npcId;
    const state = quests[def.id];
    if (state?.status === 'active') {
      if (takes && isReady(def, state, npcId)) ready.push(def);
      else if (gives || takes) active.push(def);
    } else if (gives && !questLock(def, level, quests, now)) {
      offer.push(def);
    }
  }
  return { ready, active, offer };
}

/** Sign above the NPC: `?` has something to finish here, `!` has a new quest. */
export function npcMarker(npcId: string, level: number, quests: Quests, now: number, defs: QuestDef[] = Object.values(QUESTS)): '?' | '!' | '' {
  const { ready, offer } = npcQuests(npcId, level, quests, now, defs);
  const awaited = defs.some((def) => {
    const state = quests[def.id];
    return state?.status === 'active' && def.objectives.some((o) => o.kind === 'talk' && o.targetId === npcId && !state.progress[npcId]);
  });
  if (ready.length > 0 || awaited) return '?';
  return offer.length > 0 ? '!' : '';
}

export type DialogueKind = 'ready' | 'active' | 'offer' | 'greeting';

/** Finished first, then active, then offers. Quests the player moved past give way to the next thing. */
export function pickView(
  { ready, active, offer }: ReturnType<typeof npcQuests>,
  declined: ReadonlySet<string>,
  passed: ReadonlySet<string>,
): { kind: DialogueKind; quests: QuestDef[] } {
  const groups: Array<[DialogueKind, QuestDef[]]> = [
    ['ready', ready],
    ['active', active.filter((q) => !passed.has(q.id))],
    ['offer', offer.filter((q) => !declined.has(q.id))],
    ['active', active],
  ];
  const found = groups.find(([, list]) => list.length > 0);
  return found ? { kind: found[0], quests: found[1] } : { kind: 'greeting', quests: [] };
}

export type QuestGroup = 'active' | 'story' | 'side' | 'daily' | 'completed';

export function questGroup(def: QuestDef, state?: QuestProgressState): QuestGroup {
  if (state?.status === 'active') return 'active';
  if (def.daily) return 'daily';
  // Older list quests can be repeated, so they stay available
  if (def.viaNpc && state?.completedCount) return 'completed';
  return def.side ? 'side' : 'story';
}
