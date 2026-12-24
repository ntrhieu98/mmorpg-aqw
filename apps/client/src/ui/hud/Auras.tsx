import type { SyncedAura } from '../../store/game-store.js';

const AURA_CLASS: Record<string, string> = {
  BUFF: 'border-emerald-400/80 bg-emerald-950/90 text-emerald-200',
  HOT: 'border-teal-400/80 bg-teal-950/90 text-teal-200',
  DEBUFF: 'border-amber-400/80 bg-amber-950/90 text-amber-200',
  DOT: 'border-purple-400/80 bg-purple-950/90 text-purple-200',
  TAUNT: 'border-rose-400/90 bg-rose-950/90 text-rose-200',
  STUN: 'border-yellow-300/90 bg-yellow-950/90 text-yellow-200',
};

export function Auras({ auras, nowMs, className }: { auras: SyncedAura[]; nowMs: number; className: string }) {
  if (auras.length === 0) return null;
  return (
    <div className={`flex flex-wrap gap-1 ${className}`}>
      {auras.map((aura) => {
        const remSec = Math.max(0, (aura.expiresAt - nowMs) / 1000);
        return (
          <div
            key={`${aura.id}_${aura.kind}`}
            title={`${aura.name} (${aura.kind}${aura.stacks > 1 ? ` x${aura.stacks}` : ''}) — ${remSec.toFixed(1)}s`}
            className={`pointer-events-auto flex items-center gap-1 rounded border px-1.5 py-0.5 text-xs font-bold shadow ${
              AURA_CLASS[aura.kind] ?? 'border-slate-500 bg-slate-900 text-slate-200'
            }`}
          >
            <span>{aura.name.slice(0, 14)}</span>
            {aura.stacks > 1 && <span className="rounded bg-black/50 px-1 text-amber-300">x{aura.stacks}</span>}
            <span className="font-mono">{remSec.toFixed(0)}s</span>
          </div>
        );
      })}
    </div>
  );
}
