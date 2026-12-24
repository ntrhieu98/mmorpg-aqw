import { useGameStore } from '../../store/game-store.js';
import { Auras } from './Auras.js';
import { LabeledBar } from './Bar.js';

export function TargetFrame({ nowMs }: { nowMs: number }) {
  const target = useGameStore((s) => {
    const me = s.mySessionId ? s.players[s.mySessionId] : undefined;
    return me?.targetId ? s.monsters[me.targetId] : undefined;
  });
  if (!target || target.dead) return null;

  return (
    <div data-testid="target-frame" className="hud-panel pointer-events-auto w-[290px] max-w-full border-rose-400/70 px-3 py-2">
      <div className="flex items-center justify-between gap-2 text-xs">
        <span className="hud-title truncate text-sm font-bold text-rose-200">{target.name}</span>
        <div className="flex shrink-0 items-center gap-1.5 font-black">
          {target.isRaidBoss && <span className="rounded bg-fuchsia-700 px-1.5 py-0.5 text-white">PHASE {target.phase}</span>}
          <span className="rounded bg-rose-950 px-1.5 py-0.5 text-rose-200">Lv.{target.level}</span>
        </div>
      </div>
      <div className="mt-1.5">
        <LabeledBar label="HP" value={target.hp} max={target.maxHp} fill="from-red-800 to-rose-600" />
      </div>
      <Auras auras={target.auras} nowMs={nowMs} className="mt-1.5" />
    </div>
  );
}
