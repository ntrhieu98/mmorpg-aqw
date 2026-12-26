import { useEffect, useRef } from 'react';
import { startGameAudio } from '../engine/audio.js';
import { WorldScene } from '../engine/world-scene.js';
import { gameClient } from '../net/game-client.js';
import { useGameStore } from '../store/game-store.js';
import { GameHud } from '../ui/GameHud.js';
import { GameModals } from '../ui/GameModals.js';
import { ReportModal } from '../ui/PlayerActions.js';
import { NpcDialogue } from '../ui/quests/NpcDialogue.js';

export function GamePage({ onOpenPreview }: { onOpenPreview: () => void }) {
  const hostRef = useRef<HTMLDivElement | null>(null);
  const status = useGameStore((s) => s.status);
  const errorText = useGameStore((s) => s.errorText);

  useEffect(() => {
    const el = hostRef.current;
    if (!el) return;

    const scene = new WorldScene();
    void scene.mount(el);
    const stopAudio = startGameAudio();

    const params = new URLSearchParams(window.location.search);
    const customName = params.get('name') || undefined;
    const customJoin = params.get('join') || 'citadel-hub';
    void gameClient.bootstrapGuestAndJoin(customName, customJoin);

    return () => {
      stopAudio();
      scene.destroy();
      gameClient.disconnect();
    };
  }, []);

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#111524] font-sans text-white">
      <div ref={hostRef} className="flex h-full w-full items-center justify-center" />
      <GameHud onOpenPreview={onOpenPreview} />
      <GameModals />
      <NpcDialogue />
      <ReportModal />

      {status !== 'connected' && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/82 backdrop-blur-md">
          <div className="w-[380px] rounded-2xl border-2 border-amber-500/70 bg-slate-900/95 p-6 text-center shadow-2xl">
            <h1 className="text-lg font-black tracking-wider text-amber-300 uppercase">Aethelore</h1>
            {status === 'error' ? (
              <>
                <p className="mt-2 text-xs text-rose-300">{errorText || 'Server unreachable'}</p>
                <div className="mt-4 flex justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => void gameClient.bootstrapGuestAndJoin()}
                    className="rounded-lg bg-amber-500 px-4 py-2 text-xs font-black text-slate-950 hover:bg-amber-400"
                  >
                    Retry Connection
                  </button>
                  <button
                    type="button"
                    onClick={onOpenPreview}
                    className="rounded-lg border border-sky-400/60 bg-sky-950 px-4 py-2 text-xs font-bold text-sky-200"
                  >
                    Open Offline Preview
                  </button>
                </div>
              </>
            ) : (
              <p className="mt-2 animate-pulse text-xs text-slate-300">Entering the realm...</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
