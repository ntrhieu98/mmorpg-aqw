import { useState } from 'react';
import { ECONOMY_ITEMS } from '@aethelore/shared';
import { gameClient } from '../../net/game-client.js';
import { SkillIcon } from '../SkillIcons.js';
import { useHero } from './HeroFrame.js';

const SLOT = 'relative flex h-14 w-11 flex-col items-center justify-center rounded-lg border-2 transition sm:w-12';
const KEY_HINT = 'absolute top-0 left-0.5 font-mono text-xs leading-4 font-black [text-shadow:0_1px_2px_#000]';
const COST = 'absolute right-0.5 bottom-0 font-mono text-xs leading-4 font-black [text-shadow:0_1px_2px_#000]';

function CooldownOverlay({ remMs }: { remMs: number }) {
  if (remMs <= 0) return null;
  return (
    <div className="absolute inset-0 flex items-center justify-center rounded-md bg-black/70 font-mono text-sm font-black text-amber-300">
      {(remMs / 1000).toFixed(1)}
    </div>
  );
}

export function SkillBar({ nowMs, className }: { nowMs: number; className: string }) {
  const { privateData, activeClass, classRank } = useHero();
  const [hoveredSkill, setHoveredSkill] = useState<number | null>(null);
  const potionCount =
    privateData?.inventory.find((i) => i.itemId === 'potion_crimson_tonic' && i.location === 'bag')?.qty ?? 0;
  const hover = (slot: number) => ({
    onMouseEnter: () => setHoveredSkill(slot),
    onMouseLeave: () => setHoveredSkill(null),
    onFocus: () => setHoveredSkill(slot),
    // A mouse click blurs the button while the pointer is still on it
    onBlur: (e: React.FocusEvent) => !e.currentTarget.matches(':hover') && setHoveredSkill(null),
  });
  const hovered = hoveredSkill === null ? undefined : activeClass.skills[hoveredSkill - 1];

  return (
    <div className={`pointer-events-auto relative flex flex-col items-center self-center min-[960px]:self-end ${className}`}>
      {(hoveredSkill === 6 || hovered) && (
        <div role="tooltip" className="hud-panel absolute bottom-full mb-2 w-[min(310px,92vw)] p-2.5 text-xs">
          {hoveredSkill === 6 ? (
            <>
              <div className="font-black text-rose-300">Crimson Vitality Tonic [Slot 6]</div>
              <div className="mt-0.5 text-slate-200">{ECONOMY_ITEMS.potion_crimson_tonic!.desc}</div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 font-black text-amber-200">
                <span>{hovered!.name}</span>
                <span className="text-sky-300">
                  {hovered!.manaCost} MP · {(hovered!.cooldownMs / 1000).toFixed(1)}s CD
                </span>
              </div>
              <div className="mt-0.5 text-slate-200">{hovered!.desc}</div>
            </>
          )}
        </div>
      )}

      <div role="group" aria-label="Skills" className="hud-panel flex items-center gap-1 p-1.5">
        {activeClass.skills.map((sk) => {
          const locked = classRank < sk.unlockRank;
          const cdUntil = privateData?.cooldowns[sk.slot] ?? 0;
          const gcdUntil = sk.slot >= 2 ? privateData?.gcdUntil ?? 0 : 0;
          const remMs = Math.max(0, Math.max(cdUntil, gcdUntil) - nowMs);
          return (
            <button
              key={sk.id}
              type="button"
              data-testid={`skill-slot-${sk.slot}`}
              aria-label={`${sk.name}, key ${sk.slot}, ${locked ? `unlocks at rank ${sk.unlockRank}` : `${sk.manaCost} mana`}`}
              disabled={locked}
              {...hover(sk.slot)}
              onClick={() => gameClient.sendIntent({ type: 'cast_skill', slot: sk.slot })}
              className={`${SLOT} ${
                locked
                  ? 'cursor-not-allowed border-slate-600 bg-slate-900/80'
                  : 'border-amber-400/85 bg-gradient-to-b from-[#332744] to-[#150f20] hover:border-amber-200 active:scale-95'
              }`}
            >
              <span className={`${KEY_HINT} text-amber-300`}>{sk.slot}</span>
              <span className={locked ? 'opacity-40' : ''}>
                <SkillIcon skillId={sk.id} slot={sk.slot} />
              </span>
              <span className={`${COST} text-sky-200`}>{locked ? `R${sk.unlockRank}` : sk.manaCost > 0 ? sk.manaCost : 'AUTO'}</span>
              {!locked && <CooldownOverlay remMs={remMs} />}
            </button>
          );
        })}

        <button
          type="button"
          data-testid="skill-slot-6"
          aria-label={`Crimson Vitality Tonic, key 6, ${potionCount} left`}
          {...hover(6)}
          onClick={() => gameClient.sendIntent({ type: 'cast_skill', slot: 6 })}
          className={`${SLOT} border-rose-400/85 bg-gradient-to-b from-rose-950 to-[#180d14] hover:border-rose-200 active:scale-95`}
        >
          <span className={`${KEY_HINT} text-rose-300`}>6</span>
          <SkillIcon skillId="potion" slot={6} />
          <span className={`${COST} text-amber-200`}>x{potionCount}</span>
          <CooldownOverlay remMs={(privateData?.cooldowns[6] ?? 0) - nowMs} />
        </button>

        <button
          type="button"
          onClick={() => gameClient.sendIntent({ type: 'rest' })}
          title="Rest (R) — Full HP & MP out of combat"
          aria-label="Rest, key R"
          className={`${SLOT} border-emerald-400/70 bg-gradient-to-b from-emerald-950 to-slate-950 text-xs font-black text-emerald-200 hover:border-emerald-300`}
        >
          <span aria-hidden className="text-base leading-none text-rose-300">♥</span>
          Rest
        </button>
      </div>
    </div>
  );
}
