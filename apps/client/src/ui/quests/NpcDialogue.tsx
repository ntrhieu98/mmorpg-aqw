import { useEffect, useRef, useState } from 'react';
import { useGameStore } from '../../store/game-store.js';
import { gameClient } from '../../net/game-client.js';
import { QuestRewards } from './details.js';
import { findNpc, npcQuests, objectiveCount, pickView } from './quest-state.js';

const PRIMARY = 'rounded-lg bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-400 disabled:cursor-not-allowed disabled:bg-slate-800 disabled:text-slate-500';
const SECONDARY = 'rounded-lg border border-slate-700 bg-slate-900 px-3 py-2 text-xs font-bold text-slate-300 hover:border-amber-400 hover:text-white';

export function NpcDialogue() {
  const npc = useGameStore((s) => s.npcDialog);
  const covered = useGameStore((s) => s.activeModal !== null);
  return npc && !covered ? <Dialogue key={npc.npcId} npcId={npc.npcId} name={npc.name} /> : null;
}

function Portrait({ npcId, name }: { npcId: string; name: string }) {
  const sources = [`/assets/portraits/${npcId}.webp`, `/assets/entities/${npcId}.webp`];
  const [failed, setFailed] = useState(0);
  const frame = 'h-16 w-16 shrink-0 rounded-xl border-2 border-amber-500/60 bg-slate-900 sm:h-32 sm:w-32';
  return sources[failed] ? (
    <img src={sources[failed]} alt="" onError={() => setFailed(failed + 1)} className={`${frame} object-contain`} />
  ) : (
    <div aria-hidden="true" className={`${frame} flex items-center justify-center text-2xl font-black text-amber-300 sm:text-5xl`}>
      {name.charAt(0)}
    </div>
  );
}

function Dialogue({ npcId, name }: { npcId: string; name: string }) {
  const privateData = useGameStore((s) => s.privateData);
  const [picked, setPicked] = useState<string | null>(null);
  const [declined, setDeclined] = useState<ReadonlySet<string>>(new Set());
  const [passed, setPassed] = useState<ReadonlySet<string>>(new Set());
  const [paging, setPaging] = useState({ key: '', page: 0 });
  const [pending, setPending] = useState('');
  const boxRef = useRef<HTMLDivElement>(null);
  const mainRef = useRef<HTMLButtonElement>(null);

  const quests = privateData?.quests ?? {};
  const groups = npcQuests(npcId, privateData?.level ?? 1, quests, Date.now());
  const view = pickView(groups, declined, passed);
  const quest = view.quests.length === 1 ? view.quests[0] : view.quests.find((q) => q.id === picked);
  const choosing = !quest && view.quests.length > 1;
  const key = `${view.kind}:${quest?.id ?? ''}`;

  const lines = view.kind === 'ready' ? quest?.lines?.done : view.kind === 'active' ? quest?.lines?.active : quest?.lines?.offer;
  const pages = view.kind === 'greeting' ? [findNpc(npcId)?.greeting ?? 'Well met.'] : choosing ? ['What shall we talk about?'] : (lines ?? []);
  const page = paging.key === key ? paging.page : 0;
  const lastPage = page >= pages.length - 1;
  const state = quest ? quests[quest.id] : undefined;
  const othersWaiting = groups.active.some((q) => q.id !== quest?.id && !passed.has(q.id)) || groups.offer.some((q) => !declined.has(q.id));

  const close = () => useGameStore.getState().setNpcDialog(null);
  const send = (type: 'quest_accept' | 'quest_turnin', questId: string) => {
    setPending(key);
    gameClient.sendIntent({ type, questId });
  };

  let label = 'Goodbye';
  let act = close;
  if (!lastPage) {
    label = 'Next';
    act = () => setPaging({ key, page: page + 1 });
  } else if (quest && view.kind === 'offer') {
    label = 'Accept';
    act = () => {
      setPassed(new Set(passed).add(quest.id));
      send('quest_accept', quest.id);
    };
  } else if (quest && view.kind === 'ready') {
    label = 'Complete quest';
    act = () => send('quest_turnin', quest.id);
  } else if (quest && view.kind === 'active' && othersWaiting) {
    label = 'Continue';
    act = () => setPassed(new Set(passed).add(quest.id));
  }
  const busy = pending === key;

  // A refused request sends no sync, so the button has to come back by itself
  useEffect(() => {
    if (!pending) return;
    const timer = setTimeout(() => setPending(''), 3000);
    return () => clearTimeout(timer);
  }, [pending]);

  useEffect(() => {
    (mainRef.current && !mainRef.current.disabled ? mainRef.current : boxRef.current)?.focus();
  }, [key, page, choosing, busy]);

  // Capture phase: the scene's hotkeys listen on window and must not see keys meant for the dialogue
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target instanceof HTMLElement ? e.target : null;
      if (target?.matches('input, textarea, select')) return;
      e.stopPropagation();
      if (e.key === 'Escape') close();
      else if (e.key === 'Enter' || e.key === ' ') {
        // A focused control, ours or the HUD's, activates itself
        const control = target?.closest('button, a, summary');
        if (e.repeat || !control) e.preventDefault();
        if (!e.repeat && !control) mainRef.current?.click();
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);

  return (
    <div
      ref={boxRef}
      role="dialog"
      aria-label={`Talking to ${name}`}
      tabIndex={-1}
      data-testid="npc-dialogue"
      className="fixed bottom-3 left-1/2 z-40 flex max-h-[60vh] w-[calc(100%-1rem)] max-w-[760px] -translate-x-1/2 items-start gap-3 rounded-2xl border-2 border-amber-500/60 bg-slate-950/96 p-3 text-slate-100 shadow-[0_12px_48px_rgba(0,0,0,0.85)] outline-none sm:gap-4 sm:p-4"
    >
      <Portrait npcId={npcId} name={name} />
      <div className="flex max-h-full min-w-0 flex-1 flex-col gap-2 self-stretch">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-base font-black tracking-wide break-words text-amber-300 uppercase">{name}</h2>
            {quest && <div className="text-xs font-bold break-words text-sky-300">{quest.name}</div>}
          </div>
          <button type="button" onClick={close} className={SECONDARY}>
            Esc ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto" aria-live="polite">
          {pages[page] && <p className="text-sm leading-relaxed">{pages[page]}</p>}
          {choosing &&
            view.quests.map((q, index) => (
              <button key={q.id} ref={index === 0 ? mainRef : undefined} type="button" onClick={() => setPicked(q.id)} className={`${SECONDARY} block w-full text-left`}>
                {q.name}
                <span className="ml-2 text-amber-300">
                  {view.kind === 'ready' ? 'Finished' : view.kind === 'active' ? 'In progress' : 'New'}
                </span>
              </button>
            ))}
          {quest && lastPage && (
            <div className="space-y-1 rounded-xl border border-slate-800 bg-slate-900/80 p-2.5 text-xs">
              {view.kind !== 'ready' &&
                quest.objectives.map((o) => (
                  <div key={o.targetId} className="text-slate-300">
                    • {o.label}: {objectiveCount(o, state, npcId)}/{o.count}
                  </div>
                ))}
              {view.kind !== 'active' && <QuestRewards quest={quest} completedCount={state?.completedCount ?? 0} />}
            </div>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={() => useGameStore.getState().setModal('quests')} className={`${SECONDARY} mr-auto`}>
            Quest list
          </button>
          {quest && view.kind === 'offer' && lastPage && (
            <button type="button" onClick={() => setDeclined(new Set(declined).add(quest.id))} className={SECONDARY}>
              Not now
            </button>
          )}
          {!choosing && (
            <button ref={mainRef} type="button" data-testid="npc-dialogue-main" disabled={busy} onClick={act} className={PRIMARY}>
              {label}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
