import type { ReactNode } from 'react';

export const INK = '#120f1c';

/** Colours a shape is drawn with. `main` and `trim` are gradients, the rest are plain colours. */
export interface Paint {
  main: string;
  trim: string;
  light: string;
  dark: string;
  trimDark: string;
  glow: string;
}

export const outline = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };

export const gem = (x: number, y: number, r: number, p: Paint) => (
  <>
    <circle cx={x} cy={y} r={r} fill={p.glow} {...outline} strokeWidth={1.4} />
    <circle cx={x - r * 0.3} cy={y - r * 0.35} r={r * 0.32} fill="#fff" opacity={0.85} />
  </>
);

/** Long weapons are drawn upright and tilted here, so every one of them leans the same way. */
export const tilted = (children: ReactNode) => <g transform="rotate(42 24 24)">{children}</g>;

export const hilt = (p: Paint) => (
  <>
    <rect x={22.2} y={34} width={3.6} height={10} fill="#6b4226" {...outline} strokeWidth={1.5} />
    <path d="M22.4,37 L25.6,38.4 M22.4,40 L25.6,41.4" stroke="#c08a4e" strokeWidth={1} />
    <circle cx={24} cy={46} r={2.7} fill={p.trim} {...outline} strokeWidth={1.5} />
  </>
);

/** Rosette shared by the class tokens. The emblem sits in the disc: centre 24,20, radius about 9. */
export const classCrest = (p: Paint, emblem: ReactNode) => (
  <>
    <path d="M15,30 L9,46 L16,43 L20,47 L23,34 Z M33,30 L39,46 L32,43 L28,47 L25,34 Z" fill={p.glow} {...outline} strokeWidth={1.6} />
    <path d="M24,1 L29,5 L35.5,4.5 L37.5,10.7 L43,14 L41,20 L43,26 L37.5,29.3 L35.5,35.5 L29,35 L24,39 L19,35 L12.5,35.5 L10.5,29.3 L5,26 L7,20 L5,14 L10.5,10.7 L12.5,4.5 L19,5 Z" fill={p.trim} {...outline} />
    <circle cx={24} cy={20} r={12.6} fill={p.main} {...outline} strokeWidth={1.6} />
    <path d="M14,16 A11,11 0 0 1 27,9.6" stroke={p.light} strokeWidth={1.8} fill="none" strokeLinecap="round" />
    {emblem}
  </>
);
