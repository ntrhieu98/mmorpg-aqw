import { CLASSES, RANK_CP, gearSetForAppearance, rankForCp } from '@aethelore/shared';
import { useGameStore } from '../../store/game-store.js';
import { Auras } from './Auras.js';
import { LabeledBar } from './Bar.js';

export function useHero() {
  const me = useGameStore((s) => (s.mySessionId ? s.players[s.mySessionId] : undefined));
  const privateData = useGameStore((s) => s.privateData);
  const activeClass = CLASSES[privateData?.activeClassId ?? me?.classId ?? 'vanguard'] ?? CLASSES.vanguard!;
  const classCp = privateData?.classes[activeClass.id]?.classPoints ?? 0;
  const classRank = rankForCp(classCp);
  const curRankFloor = RANK_CP[Math.max(0, classRank - 1)] ?? 0;
  const nextRankCeil = RANK_CP[Math.min(RANK_CP.length - 1, classRank)] ?? curRankFloor + 1;
  const cpPct = classRank >= 10 ? 100 : Math.max(0, Math.min(100, ((classCp - curRankFloor) / Math.max(1, nextRankCeil - curRankFloor)) * 100));
  return { me, privateData, activeClass, classCp, classRank, cpPct };
}

export function HeroFrame({ nowMs }: { nowMs: number }) {
  const { me, privateData, activeClass, classRank } = useHero();
  const isGuest = useGameStore((s) => s.isGuest);
  const username = useGameStore((s) => s.username);
  const setModal = useGameStore((s) => s.setModal);
  const level = me?.level ?? privateData?.level ?? 1;
  const heroKey = gearSetForAppearance(me?.appearance ?? { armorId: '', weaponId: '' }).heroKey;

  return (
    <div className="flex max-w-full flex-col gap-1.5">
      <div className="hud-panel pointer-events-auto flex w-[320px] max-w-full items-start gap-2 p-2">
        <div className="relative h-16 w-16 shrink-0 overflow-hidden rounded-md border-2 border-amber-400 bg-slate-900">
          <img src={`/assets/heroes/${heroKey}_portrait.webp`} alt={activeClass.name} className="h-full w-full object-cover" />
          <span className="absolute right-0 bottom-0 rounded-tl bg-black/85 px-1 font-mono text-xs font-black text-amber-300">{level}</span>
        </div>
        <div className="min-w-0 flex-1 space-y-1 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span data-testid="hero-name" className="hud-title truncate text-sm font-bold text-amber-200">
              {me?.name ?? privateData?.name ?? 'Hero'}
            </span>
            <button
              type="button"
              onClick={() => setModal('account')}
              aria-label={isGuest ? 'Guest account: save your progress' : `Account: ${username}`}
              className="max-w-[110px] shrink-0 truncate rounded border border-slate-500 bg-slate-800 px-1.5 py-0.5 font-bold text-slate-100 hover:border-amber-400"
            >
              {isGuest ? 'Guest · Save' : username}
            </button>
          </div>
          <div className="flex items-center justify-between gap-2 font-semibold text-slate-200">
            <span className="truncate">
              Lv.{level} {activeClass.name} <span className="text-sky-300">Rank {classRank}</span>
            </span>
            {me?.inCombat && <span className="animate-pulse font-black text-rose-300">⚔ COMBAT</span>}
          </div>
          <LabeledBar label="HP" value={me?.hp ?? 0} max={me?.maxHp ?? 0} fill="from-rose-800 to-rose-600" />
          <LabeledBar label="MP" value={me?.mp ?? 0} max={me?.maxMp ?? 100} fill="from-sky-800 to-cyan-600" />
          <div className="flex flex-wrap items-center justify-between gap-x-2 font-bold">
            <span className="text-amber-300" data-testid="hero-gold">
              ⛃ {(privateData?.gold ?? 0).toLocaleString()}g
            </span>
            <span className="text-fuchsia-300" data-testid="hero-gems">
              ◆ {(privateData?.gems ?? 0).toLocaleString()} Gems
            </span>
            <span className="text-violet-300">
              XP {privateData?.xp ?? 0}/{privateData?.xpNext ?? 120}
            </span>
          </div>
        </div>
      </div>
      <Auras auras={me?.auras ?? []} nowMs={nowMs} className="max-w-[320px]" />
    </div>
  );
}
