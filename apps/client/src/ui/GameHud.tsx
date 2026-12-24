import { useEffect, useState } from 'react';
import { useGameStore } from '../store/game-store.js';
import { pct } from './hud/Bar.js';
import { ChatPanel } from './hud/ChatPanel.js';
import { DropQueue } from './hud/DropQueue.js';
import { HeroFrame, useHero } from './hud/HeroFrame.js';
import { Notices } from './hud/Notices.js';
import { OnboardingHints } from './hud/OnboardingHints.js';
import { PartyPanel } from './hud/PartyPanel.js';
import { QuestTracker } from './hud/QuestTracker.js';
import { SkillBar } from './hud/SkillBar.js';
import { TargetFrame } from './hud/TargetFrame.js';
import { ZonePanel } from './hud/ZonePanel.js';

/** Experience and class-rank strips along the bottom edge. */
function ProgressStrips() {
  const { privateData, classCp, classRank, cpPct } = useHero();
  const xp = privateData?.xp ?? 0;
  const xpNext = privateData?.xpNext ?? 120;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-0 z-30 flex flex-col border-t border-amber-500/50 bg-[#0d0914]">
      <div role="progressbar" aria-label="Experience" aria-valuemin={0} aria-valuemax={xpNext} aria-valuenow={xp} title={`XP: ${xp} / ${xpNext}`} className="h-2 w-full bg-purple-950/80">
        <div className="h-full bg-gradient-to-r from-violet-600 via-fuchsia-500 to-purple-400 transition-all duration-200" style={{ width: `${pct(xp, xpNext)}%` }} />
      </div>
      <div role="progressbar" aria-label={`Class rank ${classRank} progress`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(cpPct)} title={`Class Rank ${classRank}: ${classCp} CP`} className="h-1.5 w-full bg-amber-950/80">
        <div className="h-full bg-gradient-to-r from-amber-600 via-yellow-400 to-amber-300 transition-all duration-200" style={{ width: `${cpPct}%` }} />
      </div>
    </div>
  );
}

export function GameHud({ onOpenPreview }: { onOpenPreview: () => void }) {
  const clockOffset = useGameStore((s) => s.serverClockOffsetMs);
  const talking = useGameStore((s) => s.npcDialog !== null);
  const [nowTick, setNowTick] = useState(() => Date.now());

  // Lightweight 4 Hz UI timer ONLY for aura/cooldown countdown badges
  useEffect(() => {
    const id = window.setInterval(() => setNowTick(Date.now()), 250);
    return () => window.clearInterval(id);
  }, []);

  const serverNow = nowTick + clockOffset;

  return (
    <div
      className="pointer-events-none fixed inset-0 z-20 flex flex-col justify-between gap-2 p-2 pb-5 select-none"
      // The scene takes Tab for targeting, which would trap keyboard focus on a HUD control
      onKeyDown={(e) => e.key === 'Tab' && e.stopPropagation()}
      // A mouse click must not leave focus behind, or Tab would stop targeting
      onClick={(e) => {
        const button = (e.target as Element).closest('button');
        if (e.detail > 0 && button && !button.closest('dialog')) button.blur();
      }}
    >
      <div className="flex min-h-0 flex-col gap-2 overflow-y-auto min-[1100px]:grid min-[1100px]:grid-cols-[1fr_auto_1fr] min-[1100px]:items-start min-[1100px]:overflow-visible">
        <div className="flex min-w-0 flex-col items-start gap-2">
          <HeroFrame nowMs={serverNow} />
          {!talking && <PartyPanel />}
        </div>
        <div className="flex flex-col items-center gap-2">
          <TargetFrame nowMs={serverNow} />
          <Notices nowTick={nowTick} />
          <OnboardingHints />
        </div>
        <div className="flex min-w-0 flex-col items-end gap-2">
          <ZonePanel onOpenPreview={onOpenPreview} />
          <QuestTracker />
        </div>
      </div>

      {/* Stacked on narrow windows, three columns on wide ones. The NPC dialogue box sits over this row. */}
      <div
        className={`flex shrink-0 flex-col gap-2 min-[1100px]:grid min-[1100px]:grid-cols-[1fr_auto_1fr] min-[1100px]:items-end ${
          talking ? 'max-[1099px]:invisible' : ''
        }`}
      >
        <ChatPanel className="order-2 self-start min-[1100px]:order-1 min-[1100px]:self-end" />
        <SkillBar nowMs={serverNow} className={`order-3 min-[1100px]:order-2 ${talking ? 'invisible' : ''}`} />
        <DropQueue className={`order-1 min-[1100px]:order-3 ${talking ? 'max-[1319px]:invisible' : ''}`} />
      </div>

      <ProgressStrips />
    </div>
  );
}
