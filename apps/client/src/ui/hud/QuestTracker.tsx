import { QUESTS, WORLD_MAPS, questTurnInNpcId } from '@aethelore/shared';
import { useGameStore } from '../../store/game-store.js';
import { gameClient } from '../../net/game-client.js';
import { PRIMARY } from '../PlayerActions.js';

const npcName = (npcId: string) =>
  Object.values(WORLD_MAPS)
    .flatMap((m) => Object.values(m.cells))
    .flatMap((c) => c.npcs)
    .find((n) => n.id === npcId)?.name ?? 'the quest giver';

export function QuestTracker() {
  const quests = useGameStore((s) => s.privateData?.quests);
  const active = Object.entries(quests ?? {}).filter(([, q]) => q.status === 'active');
  if (active.length === 0) return null;

  return (
    <section aria-label="Active quests" className="hud-panel pointer-events-auto max-h-24 w-[240px] overflow-y-auto p-2.5 text-xs min-[1100px]:max-h-[30vh]">
      <h2 className="hud-title mb-1 text-sm font-bold text-amber-300">Active Quests</h2>
      {active.map(([qid, qState]) => {
        const def = QUESTS[qid];
        if (!def) return null;
        const done = def.objectives.every((o) => (qState.progress[o.targetId] ?? 0) >= o.count);
        return (
          <div key={qid} className="mb-1.5 last:mb-0">
            <div className="flex items-center justify-between gap-2 font-bold text-slate-100">
              <span>{def.name}</span>
              {done && !def.viaNpc && (
                <button type="button" onClick={() => gameClient.sendIntent({ type: 'quest_turnin', questId: qid })} className={PRIMARY}>
                  Turn-In!
                </button>
              )}
            </div>
            {def.objectives.map((obj) => {
              const cur = qState.progress[obj.targetId] ?? 0;
              return (
                <div key={obj.targetId} className="text-slate-300">
                  • {obj.label}: <span className={cur >= obj.count ? 'font-bold text-emerald-300' : 'text-amber-200'}>{cur}/{obj.count}</span>
                </div>
              );
            })}
            {done && def.viaNpc && <div className="font-bold text-emerald-300">Return to {npcName(questTurnInNpcId(def))}</div>}
          </div>
        );
      })}
    </section>
  );
}
