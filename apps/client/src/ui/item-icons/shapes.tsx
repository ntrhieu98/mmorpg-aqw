import type { ReactNode } from 'react';
import { GEAR_SHAPES } from './gear-shapes.js';
import { MISC_SHAPES } from './misc-shapes.js';
import { OAK_SHAPES } from './oak-shapes.js';
import { INK, type Paint, gem, hilt, outline, tilted } from './paint.js';
import { WEAR_SHAPES } from './wear-shapes.js';

/** Every shape fills a 48 x 48 box. */
export const SHAPES = {
  greatsword: (p) =>
    tilted(
      <>
        <path d="M24,-5 L29,3 L28,30 L20,30 L19,3 Z" fill={p.main} {...outline} />
        <path d="M24,-3 L24,29 L20.8,29 L20,3.4 Z" fill={p.light} opacity={0.75} />
        <path d="M24,5 L24,26" stroke={p.dark} strokeWidth={1.5} strokeLinecap="round" />
        {hilt(p)}
        <path d="M12,27 Q24,33 36,27 L37,31.5 Q24,38 11,31.5 Z" fill={p.trim} {...outline} />
        {gem(24, 32.4, 2.5, p)}
      </>,
    ),
  runeblade: (p) =>
    tilted(
      <>
        <path d="M24,-6 L31,5 L28,11 L32,15 L28,20 L29,30 L19,30 L20,20 L16,15 L20,11 L17,5 Z" fill={p.main} {...outline} />
        <path d="M24,-4 L24,29 L20,29 L21,20 L17.6,15 L21,11 L18.4,5 Z" fill={p.light} opacity={0.4} />
        <path d="M24,2 L24,8 M21.8,11 L26.2,14 M26.2,11 L21.8,14 M24,17 L24,20 L26,22 M24,20 L22,22 M24,25 L24,27" stroke={p.glow} strokeWidth={1.7} strokeLinecap="round" />
        {hilt(p)}
        <path d="M8,24 Q14,31 24,29 Q34,31 40,24 Q38,35 24,35 Q10,35 8,24 Z" fill={p.trim} {...outline} />
        {gem(24, 32, 2.6, p)}
      </>,
    ),
  crescentStaff: (p) =>
    tilted(
      <>
        <rect x={22.4} y={14} width={3.2} height={36} rx={1.4} fill="#7a4d2b" {...outline} strokeWidth={1.6} />
        <path d="M22.6,24 h2.8 M22.6,38 h2.8" stroke={p.trimDark} strokeWidth={2.4} />
        <path d="M14,-3 A13,13 0 1 0 34,-3 A10.5,10.5 0 1 1 14,-3 Z" fill={p.trim} {...outline} />
        <circle cx={24} cy={4} r={7.6} fill={p.glow} opacity={0.3} />
        <circle cx={24} cy={4} r={5} fill={p.main} {...outline} strokeWidth={1.6} />
        <circle cx={22.3} cy={2.2} r={1.5} fill="#fff" opacity={0.9} />
        <path d="M20,16 L28,16 L26.5,21 L21.5,21 Z" fill={p.trim} {...outline} strokeWidth={1.5} />
      </>,
    ),
  plate: (p) => (
    <>
      <path d="M15,9 Q24,15 33,9 L37,18 L34,40 Q24,46 14,40 L11,18 Z" fill={p.main} {...outline} />
      <path d="M16,11 Q20,14 24,14 L24,43 Q19,43 15,39.4 L12.4,18.4 Z" fill={p.light} opacity={0.4} />
      <path d="M14.5,26 Q24,31 33.5,26 M15,33 Q24,38 33.4,33" stroke={p.dark} strokeWidth={1.6} fill="none" />
      <path d="M15,9 Q24,15 33,9 L31,16 Q24,22 17,16 Z" fill={p.trim} {...outline} strokeWidth={1.6} />
      <path d="M15,8 Q5,8 3,20 Q8,25 14,22 Q17,15 15,8 Z" fill={p.main} {...outline} />
      <path d="M33,8 Q43,8 45,20 Q40,25 34,22 Q31,15 33,8 Z" fill={p.main} {...outline} />
      <path d="M3.6,19 Q8,23 14,20.4 M44.4,19 Q40,23 34,20.4" stroke={p.trim} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <path d="M7,12 Q10,9.6 13,10 M35,10 Q38,9.6 41,12" stroke={p.light} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <path d="M13.7,38 Q24,44 34.3,38 L34,41 Q24,47 14,41 Z" fill={p.trim} {...outline} strokeWidth={1.4} />
      {gem(24, 22, 3.4, p)}
    </>
  ),
  plumedHelm: (p) => (
    <>
      <path d="M22,9 Q25,0 37,2 Q46,5 45,18 Q41,12 36,12 Q41,17 39,26 Q35,14 26,12 Z" fill={p.glow} {...outline} />
      <path d="M27,8 Q34,4 41,10" stroke="#fff" opacity={0.45} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <path d="M8,26 Q8,9 24,9 Q39,9 39,26 L38,38 L30,44 L25,38 L20,44 L10,38 Z" fill={p.main} {...outline} />
      <path d="M10,26 Q10,11 23,10.6 L22,36 L19.6,41.4 L11.6,37 Z" fill={p.light} opacity={0.38} />
      <path d="M10,23 L22,26 L22,29.5 L11,27.5 Z M38,23 L27,26 L27,29.5 L37,27.5 Z" fill={INK} />
      <path d="M22,9 L27,9 L26.4,38 L24.6,40 L22.6,38 Z" fill={p.trim} {...outline} strokeWidth={1.5} />
      <path d="M14,32 L19,33.4 M14.6,35.6 L19,36.8 M30,33.4 L34.6,32 M30,36.8 L34.4,35.6" stroke={INK} strokeWidth={1.5} strokeLinecap="round" />
    </>
  ),
  mantle: (p) => (
    <>
      <path d="M14,13 Q14,2 24,2 Q34,2 34,13 L24,18 Z" fill={p.dark} {...outline} />
      <path d="M8,13 Q16,7 24,15 Q32,7 40,13 Q41,27 47,37 Q41,37 38,43 Q32,38 27,46 Q21,39 15,44 Q11,38 3,40 Q8,27 8,13 Z" fill={p.main} {...outline} />
      <path d="M13,19 Q14,30 10,37 M20,23 Q20,33 17,40 M28,23 Q28,33 29,41 M35,19 Q35,29 39,37" stroke={p.dark} strokeWidth={1.8} fill="none" strokeLinecap="round" />
      <path d="M10.4,17 Q10.6,27 7.4,35 M24.4,24 Q24.6,33 23.4,39" stroke={p.light} opacity={0.6} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <path d="M4.6,37 Q11.4,35.4 15.4,41 Q21,36 26.6,42.6 Q32,35.4 37.4,40 Q40,35.6 44.8,34.8" stroke={p.trim} strokeWidth={2.4} fill="none" strokeLinejoin="round" />
      <path d="M12,14 Q24,26 36,14" stroke={INK} strokeWidth={5} fill="none" />
      <path d="M12,14 Q24,26 36,14" stroke={p.trimDark} strokeWidth={2.4} fill="none" strokeDasharray="2.6 1.2" />
      <circle cx={11.5} cy={13.5} r={4.2} fill={p.trim} {...outline} strokeWidth={1.6} />
      <circle cx={36.5} cy={13.5} r={4.2} fill={p.trim} {...outline} strokeWidth={1.6} />
      {gem(24, 20, 3.2, p)}
    </>
  ),
  dragonWings: (p) => (
    <>
      {[1, -1].map((side) => (
        <g key={side} transform={side === 1 ? undefined : 'translate(48 0) scale(-1 1)'}>
          <path d="M23,20 Q17,5 3,4 Q8,10 5,19 Q10,20 7,30 Q13,29 13,39 Q17,33 23,36 Z" fill={p.main} {...outline} />
          <path d="M22,21 Q15,10 5,5.6 M22,24 Q14,18 6.6,19 M22,28 Q16,26 8.6,29 M22,32 Q18,32 13.8,37" stroke={p.trim} strokeWidth={1.9} fill="none" strokeLinecap="round" />
          <path d="M8,8 Q14,11 18,17" stroke={p.light} opacity={0.5} strokeWidth={1.4} fill="none" strokeLinecap="round" />
        </g>
      ))}
      <path d="M24,13 L28.5,20 L27,37 L24,44 L21,37 L19.5,20 Z" fill={p.trim} {...outline} />
      {gem(24, 23, 3, p)}
    </>
  ),
  flask: (p) => (
    <>
      <path d="M19,7 L29,7 L29,17 Q40,23 39,33 Q37,45 24,45 Q11,45 9,33 Q8,23 19,17 Z" fill="#dbeafe" opacity={0.95} {...outline} />
      <path d="M11.4,29 Q18,25.5 24,29 Q30,32.5 36.8,29 Q38.4,42.6 24,42.8 Q9.6,42.6 11.4,29 Z" fill={p.main} />
      <circle cx={19} cy={35} r={1.7} fill="#fff" opacity={0.6} />
      <circle cx={27} cy={38} r={1.2} fill="#fff" opacity={0.6} />
      <path d="M14,27 Q15.4,23 19,21" stroke="#fff" strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <rect x={18} y={2} width={12} height={7} rx={2} fill="#a16207" {...outline} strokeWidth={1.7} />
      <path d="M17.6,14.4 h12.8" stroke={p.trimDark} strokeWidth={3} />
    </>
  ),
  crystal: (p) => (
    <>
      <path d="M12,22 L18,27 L17,43 L10,38 L7,28 Z M37,19 L42,26 L39,38 L31,43 L31,25 Z" fill={p.dark} {...outline} strokeWidth={1.7} />
      <path d="M24,2 L33,13 L31,40 L24,46 L17,40 L15,13 Z" fill={p.main} {...outline} />
      <path d="M24,3.6 L24,44 L18.4,39.4 L16.6,13.4 Z" fill={p.light} opacity={0.55} />
      <path d="M15.6,13.4 L24,17 L32.4,13.4" stroke={p.light} strokeWidth={1.4} fill="none" />
      <path d="M27,22 L29.4,24.6 L27.4,34" stroke="#fff" opacity={0.7} strokeWidth={1.6} fill="none" strokeLinecap="round" />
    </>
  ),
  wisp: (p) => (
    <>
      <circle cx={24} cy={25} r={19} fill={p.glow} opacity={0.22} />
      <path d="M24,3 Q27,12 34,16 Q42,22 39,32 Q35,44 24,44 Q13,44 9,32 Q7,24 13,19 Q15,23 18,23 Q17,12 24,3 Z" fill={p.main} {...outline} />
      <path d="M24,18 Q31,23 31,31 Q30,39 24,39 Q18,39 17,31 Q18,24 24,18 Z" fill={p.light} opacity={0.75} />
      <ellipse cx={20.6} cy={30} rx={1.9} ry={2.8} fill={INK} />
      <ellipse cx={27.4} cy={30} rx={1.9} ry={2.8} fill={INK} />
      <path d="M22,34.6 Q24,36.4 26,34.6" stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
    </>
  ),
  ...GEAR_SHAPES,
  ...WEAR_SHAPES,
  ...MISC_SHAPES,
  ...OAK_SHAPES,
} satisfies Record<string, (p: Paint) => ReactNode>;

export type ShapeId = keyof typeof SHAPES;
