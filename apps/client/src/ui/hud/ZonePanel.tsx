import { useState } from 'react';
import { WORLD_MAPS } from '@aethelore/shared';
import { gameAudio, loadAudioSettings } from '../../engine/audio.js';
import { useGameStore, type ModalId } from '../../store/game-store.js';

const NAV_ITEMS: Array<{ id: ModalId; label: string; keyHint: string }> = [
  { id: 'world_map', label: 'Map', keyHint: 'M' },
  { id: 'classes', label: 'Class', keyHint: '' },
  { id: 'inventory_bank', label: 'Bag/Bank', keyHint: 'I' },
  { id: 'merge_forge', label: 'Forge', keyHint: '' },
  { id: 'salon', label: 'Salon', keyHint: '' },
  { id: 'quests', label: 'Quests', keyHint: '' },
  { id: 'social', label: 'Social', keyHint: '' },
];

export function ZonePanel({ onOpenPreview }: { onOpenPreview: () => void }) {
  const mapId = useGameStore((s) => s.mapId);
  const cellId = useGameStore((s) => s.cellId);
  const instanceKey = useGameStore((s) => s.instanceKey);
  const isPrivate = useGameStore((s) => s.isPrivate);
  const playerCount = useGameStore((s) => Object.keys(s.players).length);
  const showPerfOverlay = useGameStore((s) => s.showPerfOverlay);
  const fps = useGameStore((s) => s.fps);
  const perfStats = useGameStore((s) => s.perfStats);
  const togglePerfOverlay = useGameStore((s) => s.togglePerfOverlay);
  const setModal = useGameStore((s) => s.setModal);
  const pendingSocial = useGameStore((s) => (s.social ? s.social.incoming.length + (s.social.guild ? 0 : s.social.guildInvites.length) : 0));
  const mapDef = WORLD_MAPS[mapId];
  const [audio, setAudio] = useState(loadAudioSettings);
  const toggleAudio = (key: 'music' | 'sfx') => {
    const next = { ...audio, [key]: !audio[key] };
    setAudio(next);
    gameAudio.applySettings(next);
  };

  return (
    <div className="hud-panel pointer-events-auto flex w-[300px] max-w-full flex-col items-end px-3 py-2 text-xs">
      <span data-testid="zone-label" className="hud-title text-right text-sm font-bold text-amber-200">
        {mapDef?.name ?? mapId} · {mapDef?.cells[cellId]?.title ?? cellId}
      </span>
      <div className="mt-0.5 flex items-center gap-2 font-semibold text-slate-300">
        {isPrivate && <span className="rounded bg-fuchsia-950 px-1.5 text-fuchsia-200">Private room</span>}
        <span data-testid="cell-player-count">👥 {playerCount} here</span>
      </div>
      {showPerfOverlay && (
        <div className="mt-1.5 grid w-full grid-cols-2 gap-x-3 gap-y-0.5 rounded border border-emerald-500/40 bg-slate-900/95 px-2 py-1.5 font-mono text-emerald-200">
          <span>FPS: {fps}</span>
          <span>Room: /{instanceKey}</span>
          <span>Frame p50/p95: {perfStats.frameMsP50}/{perfStats.frameMsP95}ms</span>
          <span>Draw Calls: {perfStats.drawCalls}</span>
          <span>VRAM Est: {perfStats.vramMb} MB</span>
          <span>Spine Rigs: {perfStats.renderedRigs}</span>
          <span>IDB Cache Hits: {perfStats.idbHits}</span>
          <span>HTTP Fetches: {perfStats.httpFetches}</span>
          <span className="col-span-2 break-all text-slate-300">Manifest Hash: {perfStats.buildHash}</span>
          <button type="button" onClick={onOpenPreview} className="text-sky-300 underline hover:text-sky-200">
            Visual Sandbox
          </button>
          <button type="button" onClick={togglePerfOverlay} className="text-slate-300 underline hover:text-white">
            Close (F3)
          </button>
        </div>
      )}
      <nav aria-label="Menus" className="mt-2 flex flex-wrap justify-end gap-1">
        {NAV_ITEMS.map((item) => (
          <button
            key={item.id}
            type="button"
            data-testid={`nav-${item.id}`}
            onClick={() => setModal(item.id)}
            className="rounded border border-amber-500/50 bg-slate-900 px-2 py-1 font-bold text-amber-100 transition hover:border-amber-300 hover:bg-amber-950"
          >
            {item.label}
            {item.keyHint && <span className="ml-1 text-amber-400">[{item.keyHint}]</span>}
            {item.id === 'social' && pendingSocial > 0 && (
              <span className="ml-1 rounded-full bg-rose-700 px-1.5 font-black text-white">
                {pendingSocial}
                <span className="sr-only"> pending</span>
              </span>
            )}
          </button>
        ))}
        {(['music', 'sfx'] as const).map((key) => (
          <button
            key={key}
            type="button"
            data-testid={`audio-${key}`}
            aria-pressed={audio[key]}
            onClick={() => toggleAudio(key)}
            className={`rounded border border-amber-500/50 bg-slate-900 px-2 py-1 font-bold transition hover:border-amber-300 hover:bg-amber-950 ${audio[key] ? 'text-amber-100' : 'text-slate-400 line-through'}`}
          >
            {key === 'music' ? 'Music' : 'Sound'}
          </button>
        ))}
      </nav>
    </div>
  );
}
