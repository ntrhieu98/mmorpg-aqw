import { useState } from 'react';
import { PreviewPage } from './preview/PreviewPage.js';
import { DemoPage } from './demo/DemoPage.js';
import { GamePage } from './game/GamePage.js';

function initialMode(): 'game' | 'preview' | 'demo' {
  const path = window.location.pathname;
  const modeParam = new URLSearchParams(window.location.search).get('mode');
  if (path.startsWith('/demo')) return 'demo';
  if (path.startsWith('/preview') || modeParam === 'preview') return 'preview';
  return 'game';
}

export function App() {
  const [mode, setMode] = useState<'game' | 'preview' | 'demo'>(initialMode);

  if (mode === 'demo') return <DemoPage />;

  if (mode === 'preview') {
    return (
      <div className="relative h-screen w-screen">
        <PreviewPage />
        <button
          type="button"
          onClick={() => {
            window.history.replaceState(null, '', '/');
            setMode('game');
          }}
          className="fixed top-3 left-1/2 z-50 -translate-x-1/2 rounded-full border border-amber-400 bg-slate-950/92 px-3.5 py-1 text-xs font-black text-amber-300 shadow-lg hover:bg-amber-500 hover:text-slate-950"
        >
          ← Enter Live MMORPG World
        </button>
      </div>
    );
  }

  return (
    <GamePage
      onOpenPreview={() => {
        window.history.replaceState(null, '', '/preview');
        setMode('preview');
      }}
    />
  );
}
