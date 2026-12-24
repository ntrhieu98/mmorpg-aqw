import { useState } from 'react';
import {
  FACTIONS,
  QUESTS,
  WORLD_MAPS,
  questLock,
  questTurnInNpcId,
  repRankForPoints,
  type QuestDef,
} from '@aethelore/shared';
import { useGameStore } from '../../store/game-store.js';
import { gameClient } from '../../net/game-client.js';
import { QuestRewards } from './details.js';
import { findNpc, isReady, objectiveCount, questGroup, type QuestGroup } from './quest-state.js';

const GROUPS: Array<[QuestGroup, string]> = [
  ['active', 'Active'],
  ['story', 'Story quests'],
  ['side', 'Side quests'],
  ['daily', 'Daily quests'],
  ['completed', 'Completed'],
];

const talkTo = (npcId: string) => {
  const npc = findNpc(npcId);
  return npc ? `Talk to ${npc.name} in ${npc.mapName}` : 'Talk to the quest giver';
};

export function QuestLog() {
  const privateData = useGameStore((s) => s.privateData);
  const [abandonId, setAbandonId] = useState<string | null>(null);
  if (!privateData) return null;
  const { level, quests, reputations } = privateData;
  const now = Date.now();

  const card = (q: QuestDef) => {
    const state = quests[q.id];
    const active = state?.status === 'active';
    const done = questGroup(q, state) === 'completed';
    const lock = active || done ? null : questLock(q, level, quests, now);
    const ready = isReady(q, state);
    const npcId = q.viaNpc && !done && !lock && (!active || ready) ? (active ? questTurnInNpcId(q) : q.giverNpcId) : null;
    return (
      <div key={q.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-800 bg-slate-900/80 p-3 text-xs">
        <div className="min-w-0 flex-1 basis-56">
          <div className="font-black break-words text-amber-100">{q.name}</div>
          <div className="text-sky-300">
            {WORLD_MAPS[q.mapId]?.name} · Lv {q.minLevel}+
          </div>
          {!done && (
            <div className="text-slate-400">
              {q.objectives.map((o) => `${o.label} (${objectiveCount(o, active ? state : undefined)}/${o.count})`).join(' · ')}
            </div>
          )}
          {!done && <QuestRewards quest={q} completedCount={state?.completedCount ?? 0} />}
          {lock && <div className="font-bold text-rose-300">{lock.message}</div>}
          {npcId && <div className="font-bold text-amber-300">{talkTo(npcId)}</div>}
        </div>
        <div className="flex shrink-0 gap-1.5">
          {!q.viaNpc && !active && (
            <button
              type="button"
              data-testid={`accept-${q.id}`}
              disabled={Boolean(lock)}
              onClick={() => gameClient.sendIntent({ type: 'quest_accept', questId: q.id })}
              className="rounded-lg bg-amber-500 px-3 py-1.5 font-black text-slate-950 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500"
            >
              Accept
            </button>
          )}
          {!q.viaNpc && ready && (
            <button
              type="button"
              onClick={() => gameClient.sendIntent({ type: 'quest_turnin', questId: q.id })}
              className="rounded-lg bg-emerald-400 px-3 py-1.5 font-black text-slate-950"
            >
              Turn in
            </button>
          )}
          {active && (
            <button
              type="button"
              onClick={() => {
                if (abandonId !== q.id) return setAbandonId(q.id);
                setAbandonId(null);
                gameClient.sendIntent({ type: 'quest_abandon', questId: q.id });
              }}
              onBlur={() => setAbandonId(null)}
              className="rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 font-bold text-slate-300 hover:border-rose-400 hover:text-rose-200"
            >
              {abandonId === q.id ? 'Confirm abandon' : 'Abandon'}
            </button>
          )}
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
        {Object.values(FACTIONS).map((fac) => {
          const pts = reputations[fac.id] ?? 0;
          return (
            <div key={fac.id} className="rounded-xl border border-slate-800 bg-slate-900/80 p-2.5 text-xs">
              <div className="font-black text-amber-200">{fac.name}</div>
              <div className="text-slate-400">
                {fac.alignment} · Rank {repRankForPoints(pts)}/10 ({pts.toLocaleString()} Rep)
              </div>
            </div>
          );
        })}
      </div>

      {GROUPS.map(([group, title]) => {
        const list = Object.values(QUESTS)
          .filter((q) => questGroup(q, quests[q.id]) === group)
          // Open quests above locked ones, each by level
          .sort((a, b) => Number(Boolean(questLock(a, level, quests, now))) - Number(Boolean(questLock(b, level, quests, now))) || a.minLevel - b.minLevel);
        if (!list.length) return null;
        return (
          <details key={group} open={group !== 'completed'}>
            <summary className="cursor-pointer py-1 text-xs font-black tracking-wider text-amber-300 uppercase">
              {title} ({list.length})
            </summary>
            <div className="mt-1.5 space-y-2">{list.map(card)}</div>
          </details>
        );
      })}
    </div>
  );
}
