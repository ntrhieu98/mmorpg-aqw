import type { ReactNode } from 'react';
import { gem, INK, outline, type Paint } from './paint.js';

const LEATHER = '#8a4f32';
const LEATHER_LIGHT = '#b9764a';
const LEATHER_DARK = '#4a2a1c';
const BONE = '#eadfc4';
const STEEL = '#a9b8cc';

/** Four-point sparkle, no outline so it survives at 40px. */
const star = (x: number, y: number, r: number, fill: string) => (
  <path
    d={`M${x},${y - r} Q${x + r * 0.2},${y - r * 0.2} ${x + r},${y} Q${x + r * 0.2},${y + r * 0.2} ${x},${y + r} Q${x - r * 0.2},${y + r * 0.2} ${x - r},${y} Q${x - r * 0.2},${y - r * 0.2} ${x},${y - r} Z`}
    fill={fill}
  />
);

const line = (d: string, stroke: string, width: number, opacity = 1) => (
  <path d={d} stroke={stroke} strokeWidth={width} opacity={opacity} fill="none" strokeLinecap="round" strokeLinejoin="round" />
);

export const WEAR_SHAPES = {
  pointedHat: (p) => (
    <>
      <path d="M2,37 Q2,30 14,30 L34,30 Q46,30 46,36 Q38,45 24,45 Q9,45 2,37 Z" fill={p.main} {...outline} />
      <path d="M12,35 Q17,20 20,10 Q23,1 33,2 Q42,3 45,13 Q38,8 33,11 Q33,22 37,35 Q24,40 12,35 Z" fill={p.main} {...outline} />
      {line('M17,27 Q20,16 23,9 Q25,5 31,4.4', p.light, 1.8, 0.6)}
      {line('M33,11 Q29,14 28,19', p.dark, 1.8)}
      <path d="M14,29 Q24,33 35,28.6 L36.6,34.6 Q24,39.6 12.4,34.6 Z" fill={p.trim} {...outline} strokeWidth={1.5} />
      {line('M6,38 Q14,43.4 25,43 Q35,42.6 42,37', p.trim, 1.8)}
      {star(23, 19, 4.6, p.glow)}
      {star(30, 24, 2.8, '#fff')}
      {star(30, 7.6, 2.6, p.glow)}
      {gem(22, 34, 3.2, p)}
    </>
  ),
  hornedCrown: (p) => (
    <>
      {[1, -1].map((side) => (
        <g key={side} transform={side === 1 ? undefined : 'translate(48 0) scale(-1 1)'}>
          <path d="M13,33 Q1,30 2,17 Q3,8 10,3 Q7,11 10,17 Q12,23 18,25 Z" fill={BONE} {...outline} />
          {line('M4,19 L9.4,17.6 M5,25 L11,21.6 M4.4,12.6 L8,12.6', '#a8916a', 1.4)}
        </g>
      ))}
      <path d="M10,28 Q24,21 38,28 L38,33 L10,33 Z" fill={p.dark} {...outline} />
      <path d="M10,28 L16,32 L18,20 L21.6,30 L24,12 L26.4,30 L30,20 L32,32 L38,28 L37,41 Q24,47 11,41 Z" fill={p.main} {...outline} />
      {line('M12.6,31.6 L16.4,34 L18.2,25 M22.4,31 L24,19', p.light, 1.5, 0.7)}
      <path d="M11,37 Q24,42.6 37,37 L37,41 Q24,47 11,41 Z" fill={p.trim} {...outline} strokeWidth={1.5} />
      {gem(24, 35.4, 3.6, p)}
      <circle cx={16} cy={37} r={1.5} fill={p.glow} />
      <circle cx={32} cy={37} r={1.5} fill={p.glow} />
    </>
  ),
  peakedHood: (p) => (
    <>
      <path d="M8,45 Q5,32 10,21 Q15,8 34,2 Q31,8 35,12 Q43,21 41,33 L44,44 L37,41 L33,46 L28,42 L21,46 L16,42 Z" fill={p.main} {...outline} />
      <path d="M15,39 Q11,23 25,11 Q37,21 35,39 Q25,44 15,39 Z" fill={INK} />
      <path d="M19,38 Q17,26 26,18 Q33,26 31,39 Q25,41 19,38 Z" fill={p.dark} opacity={0.55} />
      {line('M15,39 Q11,23 25,11 Q37,21 35,39', p.trim, 2.2)}
      {line('M11,39 Q8,25 15,16 Q21,9 29,6', p.light, 1.8, 0.65)}
      {line('M38,22 Q40,30 39,38 M11,43 L15,39', p.dark, 1.8)}
      {gem(25, 11.6, 3.6, p)}
    </>
  ),
  haloHelm: (p) => (
    <>
      <path
        d="M24,1 L28,8 L35,4 L35.6,12 L44,12 L40,19 L47,24 L40,29 L44,36 L35.6,36 L24,40 L12.4,36 L4,36 L8,29 L1,24 L8,19 L4,12 L12.4,12 L13,4 L20,8 Z"
        fill={p.main}
        {...outline}
      />
      <circle cx={24} cy={22} r={13.6} fill={p.glow} opacity={0.55} />
      <path d="M12,27 Q12,11 24,11 Q36,11 36,27 L35,39 L28,46 L24,42 L20,46 L13,39 Z" fill={p.trim} {...outline} />
      {line('M15,23 Q15.6,15 22,13.6', '#fff', 1.8, 0.8)}
      <path d="M14,24 L22.4,26 L22.4,30 L15,28.6 Z M34,24 L25.6,26 L25.6,30 L33,28.6 Z" fill={INK} />
      <path d="M22.4,12 L25.6,12 L25.6,38 L24,40 L22.4,38 Z" fill={p.main} {...outline} strokeWidth={1.4} />
      {line('M16,34 L20,35.6 M16.4,37.6 L20,39 M28,35.6 L32,34 M28,39 L31.6,37.6', INK, 1.4)}
      {gem(24, 18, 2.8, p)}
    </>
  ),
  starCirclet: (p) => (
    <>
      <circle cx={24} cy={21} r={17} fill="none" stroke={INK} strokeWidth={6.8} />
      <circle cx={24} cy={21} r={17} fill="none" stroke={p.trim} strokeWidth={3.8} />
      {[
        [24, 5, 5.4],
        [10, 12, 4.2],
        [38, 12, 4.2],
        [7.6, 27, 3.4],
        [40.4, 27, 3.4],
      ].map(([x, y, r]) => (
        <g key={`${x}-${y}`}>
          {star(x!, y!, r! + 1.4, INK)}
          {star(x!, y!, r!, p.glow)}
        </g>
      ))}
      <path d="M6,32 Q16,38 24,32 Q32,38 42,32 L41,37 Q32,43 24,39 Q16,43 7,37 Z" fill={p.trim} {...outline} />
      {star(24, 37, 8.6, INK)}
      {star(24, 37, 7, '#fff')}
      <circle cx={24} cy={37} r={2.2} fill={p.glow} />
    </>
  ),
  forgeBand: (p) => (
    <>
      <path d="M39,27 Q47,30 45.6,43 L42,40 L39.6,44 Q39,35 34,31 Z" fill={LEATHER} {...outline} />
      <path d="M3,20 Q3,11 24,11 Q45,11 45,20 L45,27 Q45,37 24,37 Q3,37 3,27 Z M7,20 Q9,27 24,27 Q39,27 41,20 Q38,15 24,15 Q10,15 7,20 Z" fill={LEATHER} fillRule="evenodd" {...outline} />
      <path d="M8.6,19.6 Q12,15.4 24,15.4 Q36,15.4 39.4,19.6 Q34,18.4 24,18.4 Q14,18.4 8.6,19.6 Z" fill={LEATHER_DARK} />
      {line('M5.6,29 Q11,34 24,34 Q37,34 42.4,29', '#e8d5a5', 1.3, 0.9)}
      {line('M4.8,22 Q7,27 13,29', LEATHER_LIGHT, 1.8)}
      <path d="M16,23 L32,23 L37,31 L32,41 L16,41 L11,31 Z" fill={STEEL} {...outline} />
      {line('M16.6,25.6 L31,25.6', '#fff', 1.4, 0.6)}
      <circle cx={24} cy={32} r={7} fill={LEATHER_DARK} {...outline} strokeWidth={1.4} />
      <path d="M24.8,25.6 Q31,32 28.4,36 Q26,39 22,37.8 Q18,35.6 19.6,31.6 L21.8,29 Q21.6,32.4 23.4,33 Q22.6,29 24.8,25.6 Z" fill={p.glow} />
      <circle cx={24.2} cy={35} r={2.1} fill="#fff0b8" />
      <circle cx={7.6} cy={27} r={1.6} fill={p.trim} />
      <circle cx={40.4} cy={27} r={1.6} fill={p.trim} />
    </>
  ),
  tatteredCloak: (p) => (
    <>
      <path d="M13,12 Q12,2 25,2 Q35,3 35,13 L24,19 Z" fill={p.main} {...outline} />
      <path d="M17,12 Q18,6 25,6 Q31,7 31,13 L24,17 Z" fill={INK} />
      <path
        d="M6,16 L14,10 Q23,20 34,10 L43,17 L39,21 L46,35 L40,33 L40,46 L33,36 L30,42 L27,34 L22,47 L18,35 L12,42 L12,33 L2,39 L8,27 Z"
        fill={p.main}
        {...outline}
      />
      {line('M12,19 L10,30 M19,21 L18,32 M29,22 L31,33 M36,18 L39,30 M22,32 L22,42', p.dark, 1.8)}
      {line('M9,17 L14,13.4 M8,22 L7,26', p.light, 1.6, 0.6)}
      <path d="M14,27 L17,25 L18,28 L16,31 Z M32,25 L35,28 L33,30 Z" fill={INK} />
      {line('M13,11 Q23,22 35,11', INK, 4.6)}
      {line('M13,11 Q23,22 35,11', p.trim, 2.2)}
      <path d="M20,16 L28,16 L27,23 L24,25 L21,23 Z" fill={p.trim} {...outline} strokeWidth={1.4} />
      {gem(24, 19.6, 2.4, p)}
    </>
  ),
  sentinelCape: (p) => (
    <>
      <path d="M6,13 L42,13 Q45,25 36,34 Q33,39 34,43 Q27,40 21,46 Q11,46 2,36 Q9,36 8,28 Q8,20 6,13 Z" fill={p.glow} {...outline} />
      <path d="M42,13 Q45,25 36,34 Q33,39 34,43 Q28,40 25,42 Q37,30 34,15 Z" fill={INK} opacity={0.3} />
      {line('M18,19 Q20,32 9,38 M26,20 Q28,32 17,43 M33,20 Q35,28 29,37', INK, 1.8, 0.4)}
      {line('M12,19 Q13,27 10.6,33', '#fff', 1.8, 0.55)}
      {line('M5,36.6 Q12,43.4 20.4,43.4 Q26,38 33,40.4', p.trim, 2.4)}
      <path d="M14,7 L17,2 L21,6 L24,1 L27,6 L31,2 L34,7 Z" fill={p.trim} {...outline} strokeWidth={1.6} />
      <path d="M3,13 Q6,5 15,6 Q24,12 33,6 Q42,5 45,13 L43,18 Q34,14 24,23 Q14,14 5,18 Z" fill={p.main} {...outline} />
      {line('M7,11.6 Q10,8.6 14.6,9 Q19,12 22,14', '#fff', 1.6, 0.6)}
      {gem(24, 16.4, 3.4, p)}
    </>
  ),
  starMantle: (p) => (
    <>
      <path d="M5,22 Q5,13 15,12 L33,12 Q43,13 43,22 L44,43 Q39,40 35,45 Q30,41 24,45 Q18,41 13,45 Q9,40 4,43 Z" fill={p.main} {...outline} />
      <path d="M14,13 L12,3 Q18,8 24,10 Q30,8 36,3 L34,13 L24,21 Z" fill={p.dark} {...outline} />
      <path d="M14,13 L12,3 L20,13 L24,21 Z M34,13 L36,3 L28,13 L24,21 Z" fill={p.trim} {...outline} strokeWidth={1.5} />
      <path d="M24,21 L27.4,42.8 Q24,45 20.6,42.8 Z" fill={INK} />
      {line('M24,22 L20,42 M24,22 L28,42', p.trim, 1.8)}
      {line('M5,41.6 Q9,39 13,43 Q17,40 20,42.6 M28,42.6 Q31,40 35,43 Q39,38.6 43,41.4', p.trim, 2.2)}
      {line('M8,20 Q9,17 14,15.6 M10,24 L9.6,37', p.light, 1.6, 0.55)}
      {star(14.6, 29, 5, p.glow)}
      {star(34, 23, 3.4, '#fff')}
      {star(34, 34, 4.6, p.glow)}
      {star(10.6, 38, 2.6, '#fff')}
      {gem(24, 21, 3, p)}
    </>
  ),
  sootCloak: (p) => (
    <>
      <path d="M14,13 L12,2 Q18,6 24,6 Q30,6 36,2 L34,13 Z" fill={p.dark} {...outline} />
      {line('M14.6,5 Q18,8 24,8.4', p.light, 1.4, 0.6)}
      <path d="M8,15 L40,15 L46,44 L37,45.4 L31,43 L24,46 L17,43 L11,45.4 L2,44 Z" fill={p.dark} {...outline} />
      {line('M13,24 L9.6,41 M18,27 L17,40 M30,27 L31.6,40 M36,24 L39.4,39', INK, 2)}
      {line('M9,23 L5,41', p.light, 1.6, 0.6)}
      {line('M24,27 L24,44', p.light, 1.4, 0.5)}
      {line('M4,41 L11,42.4 L17,40.4 L24,43 L31,40.4 L37,42.4 L44,41', p.trim, 2.2)}
      <path d="M3,21 Q3,9 16,8 Q24,14 32,8 Q45,9 45,21 L40,19.6 L37,26 L31,21 L27,24 L24,21 L21,24 L17,21 L11,26 L8,19.6 Z" fill={LEATHER} {...outline} />
      {line('M6,17 Q8,11.6 15,11 M33,11 Q38,11 40.6,13.6', LEATHER_LIGHT, 1.8)}
      <rect x={18.6} y={15} width={10.8} height={9.6} rx={1.6} fill={p.trim} {...outline} strokeWidth={1.6} />
      <circle cx={10} cy={18} r={1.7} fill={STEEL} />
      <circle cx={38} cy={18} r={1.7} fill={STEEL} />
      {gem(24, 19.8, 2.8, p)}
      <circle cx={14.4} cy={35} r={1.4} fill={p.glow} />
      <circle cx={28} cy={37} r={1.1} fill={p.glow} />
      <circle cx={35} cy={31} r={1.4} fill={p.glow} />
    </>
  ),
} satisfies Record<string, (p: Paint) => ReactNode>;
