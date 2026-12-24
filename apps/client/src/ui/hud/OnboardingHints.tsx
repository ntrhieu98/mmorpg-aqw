import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../store/game-store.js';
import { PLAIN } from '../PlayerActions.js';
import { STEPS, detectSteps, type Snapshot, type StepId } from './onboarding-steps.js';

const MAX_LEVEL = 3;
const storageKey = (characterId: string) => `aethelore.onboarding.${characterId}`;

function loadDone(characterId: string): StepId[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(storageKey(characterId)) ?? '[]');
    return Array.isArray(saved) ? STEPS.map((s) => s.id).filter((id) => saved.includes(id)) : [];
  } catch {
    return [];
  }
}

function Hints({ characterId }: { characterId: string }) {
  const me = useGameStore((s) => (s.mySessionId ? s.players[s.mySessionId] : undefined));
  const data = useGameStore((s) => s.privateData);
  const talking = useGameStore((s) => s.npcDialog !== null || s.activeModal === 'quests');
  const [done, setDone] = useState(() => loadDone(characterId));
  const base = useRef<Snapshot | null>(null);

  const finish = (ids: readonly StepId[]) =>
    setDone((prev) => (ids.every((id) => prev.includes(id)) ? prev : [...new Set([...prev, ...ids])]));

  useEffect(() => {
    // The player list can lag behind the private data after an account switch
    if (!me || !data || me.characterId !== data.characterId) return;
    base.current ??= { me, data };
    finish(detectSteps(base.current, { me, data }, talking));
  }, [me, data, talking]);

  useEffect(() => {
    if (done.length === 0) return;
    try {
      localStorage.setItem(storageKey(characterId), JSON.stringify(done));
    } catch {
      // Storage is unavailable: the hints simply come back next visit
    }
  }, [characterId, done]);

  const step = STEPS.find((s) => !done.includes(s.id));
  if (!step) return null;

  return (
    <section aria-label="Getting started" className="hud-panel pointer-events-auto w-[300px] max-w-full border-sky-300/60 p-2.5 text-xs">
      <div aria-live="polite">
        <h2 className="hud-title text-sm font-bold text-sky-200">
          {step.title} <span className="font-sans text-xs text-slate-300">({done.length + 1} of {STEPS.length})</span>
        </h2>
        <p className="mt-0.5 text-slate-100">{step.text}</p>
      </div>
      <div className="mt-1.5 flex justify-end gap-1">
        <button type="button" className={PLAIN} onClick={() => finish([step.id])}>
          Skip
        </button>
        <button type="button" className={PLAIN} onClick={() => finish(STEPS.map((s) => s.id))}>
          Skip all
        </button>
      </div>
    </section>
  );
}

export function OnboardingHints() {
  const characterId = useGameStore((s) => s.privateData?.characterId);
  const level = useGameStore((s) => s.privateData?.level);
  if (!characterId || level === undefined || level > MAX_LEVEL) return null;
  return <Hints key={characterId} characterId={characterId} />;
}
