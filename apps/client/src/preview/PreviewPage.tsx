import { useEffect, useRef } from 'react';
import {
  CANONICAL_ANIMATIONS,
  COLOR_PRESETS,
  GEAR_SET_PRESETS,
  PREVIEW_ITEMS,
  type CanonicalAnimation,
  type HeroColors,
} from '@aethelore/shared';
import { PreviewScene } from '../engine/preview-scene.js';
import { usePreviewStore } from '../store/preview-store.js';
import { RiveEmblem } from '../ui/RiveEmblem.js';

const COLOR_CHANNELS: Array<{ key: keyof HeroColors; label: string }> = [
  { key: 'base', label: 'Base (R)' },
  { key: 'trim', label: 'Trim (G)' },
  { key: 'acc', label: 'Glow/Acc (B)' },
  { key: 'hair', label: 'Hair (Y)' },
  { key: 'skin', label: 'Skin (M)' },
  { key: 'eye', label: 'Eyes (C)' },
];

const LOOPING_ANIMS = new Set<CanonicalAnimation>(['idle', 'walk', 'run', 'emote_dance']);

export function PreviewPage() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const appearance = usePreviewStore((s) => s.appearance);
  const activeSetId = usePreviewStore((s) => s.activeSetId);
  const activeAnim = usePreviewStore((s) => s.activeAnim);
  const zoom = usePreviewStore((s) => s.zoom);
  const crowdCount = usePreviewStore((s) => s.crowdCount);
  const showWalkmesh = usePreviewStore((s) => s.showWalkmesh);
  const shakeEnabled = usePreviewStore((s) => s.shakeEnabled);
  const inspectorOpen = usePreviewStore((s) => s.inspectorOpen);
  const telemetry = usePreviewStore((s) => s.telemetry);
  const commands = usePreviewStore((s) => s.commands);

  const setAppearancePatch = usePreviewStore((s) => s.setAppearancePatch);
  const setColor = usePreviewStore((s) => s.setColor);
  const setAllColors = usePreviewStore((s) => s.setAllColors);
  const applyGearSet = usePreviewStore((s) => s.applyGearSet);
  const setZoom = usePreviewStore((s) => s.setZoom);
  const setCrowdCount = usePreviewStore((s) => s.setCrowdCount);
  const setShowWalkmesh = usePreviewStore((s) => s.setShowWalkmesh);
  const setShakeEnabled = usePreviewStore((s) => s.setShakeEnabled);
  const setInspectorOpen = usePreviewStore((s) => s.setInspectorOpen);

  useEffect(() => {
    if (!mountRef.current) return;
    const scene = new PreviewScene();
    scene.mount(mountRef.current);
    return () => scene.destroy();
  }, []);

  const armors = Object.values(PREVIEW_ITEMS).filter((i) => i.category === 'armor');
  const helms = Object.values(PREVIEW_ITEMS).filter((i) => i.category === 'helm');
  const capes = Object.values(PREVIEW_ITEMS).filter((i) => i.category === 'cape');
  const weapons = Object.values(PREVIEW_ITEMS).filter((i) => i.category === 'weapon');

  return (
    <div className="flex min-h-screen w-full flex-col items-center justify-center bg-[#090b12] p-3 text-slate-100">
      <div className="relative flex w-full max-w-[1440px] flex-col overflow-hidden rounded-xl border-2 border-amber-500/60 bg-[#121422] shadow-[0_24px_80px_rgba(0,0,0,0.8)]">
        {/* Top Phase 1 Visual Benchmark Header & Telemetry */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-500/30 bg-gradient-to-r from-[#191a2e] via-[#151829] to-[#1e1a2c] px-4 py-2.5">
          <div className="flex items-center gap-3">
            <RiveEmblem label="Project Aethelore · Rive Emblem Slot" accentHex={appearance.colors.trim} />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-serif text-base font-bold tracking-wide text-amber-300">
                  Aethelore Visual Benchmark · /preview
                </h1>
                <span className="rounded border border-cyan-400/40 bg-cyan-950/60 px-1.5 py-0.5 text-[10px] font-bold uppercase text-cyan-300">
                  PixiJS v8 + Spine 4.3.16
                </span>
              </div>
              <p className="text-[11px] text-slate-400">
                citadel-hub (5-Layer Parallax) · Click floor or WASD to move · GPU RecolorMaskShader (6 Hex Channels)
              </p>
            </div>
          </div>

          {/* Live Benchmark Telemetry */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-2 rounded-md border border-slate-700 bg-slate-950/80 px-2.5 py-1 font-mono text-[11px]">
              <span className={telemetry.fps >= 55 ? 'font-bold text-emerald-400' : 'font-bold text-amber-400'}>
                {telemetry.fps} FPS
              </span>
              <span className="text-slate-500">|</span>
              <span className="text-slate-300">{telemetry.frameTimeMs}ms</span>
              <span className="text-slate-500">|</span>
              <span className="uppercase text-cyan-300">{telemetry.backend}</span>
              <span className="text-slate-500">|</span>
              <span className="text-amber-300">Bake {telemetry.recolorBakeMs}ms</span>
              <span className="text-slate-500">|</span>
              <span className="text-slate-300">{telemetry.heroCount} Hero</span>
            </div>

            {/* Zoom Inspector (100% / 150% / 200%) */}
            <div className="flex overflow-hidden rounded-md border border-amber-500/40 bg-slate-950">
              {([1, 1.5, 2] as const).map((z) => (
                <button
                  key={z}
                  onClick={() => setZoom(z)}
                  className={`px-2.5 py-1 text-[11px] font-bold transition ${
                    zoom === z ? 'bg-amber-400 text-slate-950' : 'text-slate-300 hover:bg-slate-800'
                  }`}
                >
                  {Math.round(z * 100)}%
                </button>
              ))}
            </div>

            <button
              onClick={() => setCrowdCount(crowdCount === 1 ? 20 : 1)}
              className={`rounded-md border px-2.5 py-1 text-[11px] font-bold transition ${
                crowdCount === 20
                  ? 'border-fuchsia-400 bg-fuchsia-950/70 text-fuchsia-200'
                  : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-400'
              }`}
            >
              {crowdCount === 20 ? '20 Heroes Active' : 'Stress: 20 Heroes'}
            </button>

            <button
              onClick={() => setInspectorOpen(!inspectorOpen)}
              className="rounded-md border border-amber-500/50 bg-amber-950/50 px-2.5 py-1 text-[11px] font-bold text-amber-200 hover:bg-amber-900/60"
            >
              {inspectorOpen ? 'Hide Salon' : 'Open Salon'}
            </button>
          </div>
        </header>

        {/* Main Viewport + Collapsible Technical Art Salon Panel */}
        <div className="relative flex w-full">
          {/* 16:9 PixiJS v8 WebGL/WebGPU Canvas Stage */}
          <div className="relative aspect-[16/9] w-full flex-1 overflow-hidden bg-[#0c0e18]">
            <div ref={mountRef} className="h-full w-full" />

            {/* Floating Bottom-Left Combat VFX & MSDF Number Benchmark Dock */}
            <div className="pointer-events-auto absolute bottom-3 left-3 flex flex-wrap items-center gap-1.5 rounded-lg border border-amber-500/40 bg-slate-950/85 p-2 backdrop-blur-sm">
              <button
                onClick={() => commands?.triggerSlash()}
                className="rounded border border-amber-400/60 bg-amber-500/20 px-2.5 py-1 text-xs font-bold text-amber-200 hover:bg-amber-500/35"
              >
                ⚔ Slash Ribbon
              </button>
              <button
                onClick={() => commands?.triggerSpell()}
                className="rounded border border-cyan-400/60 bg-cyan-500/20 px-2.5 py-1 text-xs font-bold text-cyan-200 hover:bg-cyan-500/35"
              >
                ✦ Spell Burst
              </button>
              <button
                onClick={() => commands?.triggerCritShowcase()}
                className="rounded border border-rose-400/70 bg-rose-500/25 px-2.5 py-1 text-xs font-bold text-rose-100 hover:bg-rose-500/40"
              >
                💥 Crit + Hit-Stop + Flash
              </button>
              <button
                onClick={() => commands?.spawnAllNumbers()}
                className="rounded border border-violet-400/60 bg-violet-500/20 px-2.5 py-1 text-xs font-bold text-violet-200 hover:bg-violet-500/35"
              >
                123 All 6 Damage Colors
              </button>
              <button
                onClick={() => setShowWalkmesh(!showWalkmesh)}
                className={`rounded border px-2 py-1 text-xs font-bold ${
                  showWalkmesh ? 'border-emerald-400 bg-emerald-950/80 text-emerald-200' : 'border-slate-700 bg-slate-900 text-slate-300'
                }`}
              >
                Walkmesh
              </button>
              <button
                onClick={() => setShakeEnabled(!shakeEnabled)}
                className="rounded border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-semibold text-slate-300 hover:border-amber-400"
              >
                Shake: {shakeEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          {/* Right Technical Art / Paper-Doll / RecolorMaskShader Inspector */}
          {inspectorOpen && (
            <aside className="flex max-h-[720px] w-[332px] shrink-0 flex-col gap-2 overflow-y-auto border-l border-amber-500/30 bg-[#131626] p-2.5 text-xs">
              {/* 1. Three Full Gear Sets */}
              <section>
                <div className="mb-1.5 flex items-center justify-between">
                  <h2 className="font-serif text-xs font-bold uppercase tracking-wider text-amber-300">
                    1. Gear Sets (Spine 20 Slots)
                  </h2>
                  <div className="flex gap-1">
                    {(['A', 'B'] as const).map((bt) => (
                      <button
                        key={bt}
                        onClick={() => setAppearancePatch({ bodyType: bt })}
                        className={`rounded px-2 py-0.5 text-[10px] font-bold ${
                          appearance.bodyType === bt ? 'bg-amber-400 text-slate-950' : 'bg-slate-800 text-slate-300'
                        }`}
                      >
                        Body {bt}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-col gap-1.5">
                  {GEAR_SET_PRESETS.map((g) => (
                    <button
                      key={g.id}
                      onClick={() => applyGearSet(g.id)}
                      className={`rounded-lg border p-2 text-left transition ${
                        activeSetId === g.id
                          ? 'border-amber-400 bg-amber-500/15'
                          : 'border-slate-700/80 bg-slate-900/60 hover:border-amber-500/50'
                      }`}
                    >
                      <div className="font-bold text-amber-200">{g.name}</div>
                      <div className="text-[10px] text-slate-400">{g.subtitle}</div>
                    </button>
                  ))}
                </div>

                {/* Mix & Match Individual Slots + Visibility Toggles */}
                <div className="mt-2 grid grid-cols-2 gap-1.5">
                  <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                    Armor
                    <select
                      value={appearance.armorId}
                      onChange={(e) => setAppearancePatch({ armorId: e.target.value })}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-xs text-slate-100"
                    >
                      {armors.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                    Weapon
                    <select
                      value={appearance.weaponId}
                      onChange={(e) => setAppearancePatch({ weaponId: e.target.value })}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-xs text-slate-100"
                    >
                      {weapons.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                    Helm
                    <select
                      value={appearance.helmId ?? ''}
                      onChange={(e) => setAppearancePatch({ helmId: e.target.value || null })}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-xs text-slate-100"
                    >
                      <option value="">(None)</option>
                      {helms.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                  </label>
                  <label className="flex flex-col gap-0.5 text-[10px] text-slate-400">
                    Cape / Wings
                    <select
                      value={appearance.capeId ?? ''}
                      onChange={(e) => setAppearancePatch({ capeId: e.target.value || null })}
                      className="rounded border border-slate-700 bg-slate-950 px-1.5 py-1 text-xs text-slate-100"
                    >
                      <option value="">(None)</option>
                      {capes.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select>
                  </label>
                </div>

                <div className="mt-2 flex gap-1.5">
                  {([
                    ['showHelm', 'Helm'],
                    ['showCape', 'Cape'],
                    ['showPet', 'Pet'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      onClick={() => setAppearancePatch({ [key]: !appearance[key] })}
                      className={`flex-1 rounded border py-1 text-[11px] font-bold transition ${
                        appearance[key]
                          ? 'border-emerald-500/60 bg-emerald-950/60 text-emerald-200'
                          : 'border-slate-700 bg-slate-900 text-slate-500'
                      }`}
                    >
                      {appearance[key] ? `✓ ${label}` : `✕ ${label}`}
                    </button>
                  ))}
                </div>
              </section>

              {/* 2. 6-Channel Real-Time Hex RecolorMaskShader */}
              <section className="border-t border-slate-800 pt-2.5">
                <h2 className="mb-1.5 font-serif text-xs font-bold uppercase tracking-wider text-amber-300">
                  2. RecolorMaskShader (6 Hex Channels)
                </h2>
                <div className="grid grid-cols-2 gap-1.5">
                  {COLOR_CHANNELS.map(({ key, label }) => (
                    <label
                      key={key}
                      className="flex items-center justify-between rounded border border-slate-700/80 bg-slate-950/80 px-2 py-1"
                    >
                      <span className="text-[10.5px] font-semibold text-slate-300">{label}</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-mono text-[10px] uppercase text-slate-400">{appearance.colors[key]}</span>
                        <input
                          type="color"
                          value={appearance.colors[key]}
                          onChange={(e) => setColor(key, e.target.value)}
                          className="h-5 w-6 cursor-pointer rounded border-0 bg-transparent p-0"
                        />
                      </div>
                    </label>
                  ))}
                </div>

                {/* Curated Biome/Faction Swatches */}
                <div className="mt-2 flex flex-wrap gap-1">
                  {COLOR_PRESETS.map((p) => (
                    <button
                      key={p.id}
                      onClick={() => setAllColors(p.colors)}
                      className="flex items-center gap-1 rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-amber-400"
                    >
                      <span className="h-2.5 w-2.5 rounded-full border border-black" style={{ background: p.colors.base }} />
                      <span className="h-2.5 w-2.5 rounded-full border border-black" style={{ background: p.colors.trim }} />
                      <span>{p.name}</span>
                    </button>
                  ))}
                </div>
              </section>

              {/* 3. Canonical 12 Spine 4.3 Animations */}
              <section className="border-t border-slate-800 pt-2.5">
                <h2 className="mb-1.5 font-serif text-xs font-bold uppercase tracking-wider text-amber-300">
                  3. Spine 4.3 Animations (12)
                </h2>
                <div className="grid grid-cols-3 gap-1">
                  {CANONICAL_ANIMATIONS.map((anim) => (
                    <button
                      key={anim}
                      onClick={() => commands?.playAnim(anim, LOOPING_ANIMS.has(anim))}
                      className={`rounded border px-1.5 py-1 text-[10.5px] font-bold transition ${
                        activeAnim === anim
                          ? 'border-amber-400 bg-amber-400 text-slate-950'
                          : 'border-slate-700 bg-slate-900 text-slate-300 hover:border-amber-500/60'
                      }`}
                    >
                      {anim.replace(/_/g, ' ')}
                    </button>
                  ))}
                </div>
              </section>
            </aside>
          )}
        </div>
      </div>
    </div>
  );
}
