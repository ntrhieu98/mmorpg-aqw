import { useEffect, useRef, useState } from 'react';
import type { CanonicalAnimation, HeroColors } from '@aethelore/shared';
import { PAINT_COLORS } from '../spine/recolor-shader.js';
import { KnightDemo, SKILLS } from './knight-demo.js';

const MOTIONS: ReadonlyArray<readonly [CanonicalAnimation, string]> = [
  ['auto_attack_1', 'Overhead cut'], ['auto_attack_2', 'Rising cut'], ['heavy_slam', 'Leap slam'], ['cast_spell', 'Raise sword'],
  ['dodge_back', 'Dodge'], ['hit_react', 'Hurt'], ['death', 'Defeat'], ['emote_wave', 'Salute'], ['emote_dance', 'Dance'], ['idle', 'Idle'],
];
const WEAPONS = [['weapon_dawnblade', 'Dawnblade'], ['weapon_voidfang', 'Voidfang']] as const;
const COLORS: ReadonlyArray<readonly [keyof HeroColors, string]> = [['hair', 'Hair'], ['skin', 'Skin'], ['eye', 'Eyes'], ['base', 'Armor'], ['trim', 'Trim'], ['acc', 'Accent']];
/** Imported items to try on, each in place of the one in its slot: /demo?wear=armor_storm_mage,weapon_storm_staff */
const TRY_ON = new URLSearchParams(window.location.search).get('wear')?.split(',') ?? [];
const slot = (id: string): string => id.split('_')[0]!;
const HEADS = [1, 1.25, 1.5];
const BUTTON = 'rounded border border-amber-500/50 bg-slate-950/80 px-2.5 py-1 text-xs font-bold text-amber-100 hover:bg-amber-600 hover:text-slate-950 focus-visible:outline-2 focus-visible:outline-amber-300';

export function DemoPage() {
  const mount = useRef<HTMLDivElement | null>(null);
  const demo = useRef<KnightDemo | null>(null);
  const [zoom, setZoom] = useState(1);
  const [walking, setWalking] = useState(false);
  const [weapon, setWeapon] = useState<string>(WEAPONS[0][0]);
  const [cape, setCape] = useState(true);
  const [colors, setColors] = useState<Partial<HeroColors>>({});
  const [head, setHead] = useState(1);
  const [ready, setReady] = useState(false);
  const [problem, setProblem] = useState('');
  const [cooldowns, setCooldowns] = useState<number[]>(SKILLS.map(() => 0));

  useEffect(() => {
    const scene = new KnightDemo();
    demo.current = scene;
    void scene.mount(mount.current!, TRY_ON).then(() => setReady(true), (e: Error) => setProblem(e.message));
    const timer = setInterval(() => setCooldowns(scene.readyAt.map((at) => Math.max(0, at - scene.time))), 100);
    return () => { clearInterval(timer); scene.destroy(); };
  }, []);

  useEffect(() => {
    const own = ['body_hero', 'armor_dawnguard', weapon, ...(cape ? ['cape_dawnguard'] : [])];
    demo.current?.wear([...own.filter((id) => !TRY_ON.some((t) => slot(t) === slot(id))), ...TRY_ON], colors);
  }, [weapon, cape, colors, ready]);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-slate-950">
      <div ref={mount} className="h-full w-full" />
      {problem && <p role="alert" className="absolute inset-x-0 top-1/2 text-center text-red-300">{problem}</p>}
      <section aria-label="Motions" className="absolute top-3 left-3 flex w-32 flex-col gap-1.5">
        {MOTIONS.map(([anim, label]) => (
          <button key={anim} type="button" className={BUTTON} onClick={() => demo.current?.show(anim)}>{label}</button>
        ))}
      </section>
      <section aria-label="View" className="absolute top-3 right-3 flex gap-1.5">
        <button type="button" className={BUTTON} aria-pressed={walking} onClick={() => { demo.current!.walking = !walking; setWalking(!walking); }}>{walking ? 'Walking' : 'Running'}</button>
        {[1, 1.5, 2.2].map((z) => (
          <button key={z} type="button" aria-pressed={zoom === z} className={`${BUTTON} ${zoom === z ? 'border-amber-300 bg-amber-700/90!' : ''}`} onClick={() => { demo.current!.zoom = z; setZoom(z); }}>{Math.round(z * 100)}%</button>
        ))}
      </section>
      <section aria-label="Outfit" className="absolute top-14 right-3 flex w-36 flex-col gap-1.5">
        {WEAPONS.map(([id, label]) => (
          <button key={id} type="button" aria-pressed={weapon === id} className={`${BUTTON} ${weapon === id ? 'border-amber-300 bg-amber-700/90!' : ''}`} onClick={() => setWeapon(id)}>{label}</button>
        ))}
        <button type="button" aria-pressed={cape} className={BUTTON} onClick={() => setCape(!cape)}>{cape ? 'Cape on' : 'Cape off'}</button>
        <div role="group" aria-label="Head size" className="flex items-center justify-between text-xs font-bold text-white">
          Head
          {HEADS.map((h) => (
            <button key={h} type="button" aria-label={`Head ${h * 100}%`} aria-pressed={head === h} className={`${BUTTON} px-1.5! ${head === h ? 'border-amber-300 bg-amber-700/90!' : ''}`} onClick={() => { demo.current!.headSize = h; setHead(h); }}>{h * 100}</button>
          ))}
        </div>
        {COLORS.map(([key, label]) => (
          <label key={key} className={`${BUTTON} flex items-center justify-between`}>
            {label}
            <input type="color" value={colors[key] ?? PAINT_COLORS[key]} className="h-5 w-9 cursor-pointer bg-transparent" onChange={(e) => setColors({ ...colors, [key]: e.target.value })} />
          </label>
        ))}
      </section>
      <section aria-label="Skills" className="absolute bottom-3 left-1/2 flex -translate-x-1/2 flex-col items-center gap-1.5">
        <div className="flex gap-2">
          {SKILLS.map((s, i) => (
            <button key={s.key} type="button" className={`${BUTTON} h-14 w-20 ${cooldowns[i]! > 0 ? 'opacity-60' : ''}`} onClick={() => demo.current?.cast(i)}>
              <span className="block text-base">{cooldowns[i]! > 0 ? cooldowns[i]!.toFixed(1) : s.key}</span>{s.name}
            </button>
          ))}
        </div>
        <p className="rounded bg-slate-950/75 px-2.5 py-0.5 text-xs text-slate-200">Click the ground or use WASD to move. Click the partner to run in and auto-attack.</p>
      </section>
    </main>
  );
}
