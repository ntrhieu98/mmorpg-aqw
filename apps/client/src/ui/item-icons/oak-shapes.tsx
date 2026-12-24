import type { ReactNode } from 'react';
import { gem, hilt, outline, tilted, type Paint } from './paint.js';

// Oakwarden set: bark takes `main`, bronze takes `trim`, amber sap takes `glow`. Moss stays green in any palette.
const MOSS = '#6fae45';
const MOSS_DARK = '#3f7a34';

export const OAK_SHAPES = {
  oakBlade: (p) =>
    tilted(
      <>
        <path d="M24,-6 Q33,3 30,13 L33,18 L29,20 L29,30 L19,30 L19,17 Q15,6 24,-6 Z" fill={p.main} {...outline} />
        <path d="M23,-2 Q18,7 21,17 L21,29" stroke={p.light} strokeWidth={1.6} fill="none" strokeLinecap="round" />
        <path d="M25,2 Q28,9 25,15 Q23,21 26,28" stroke={p.glow} strokeWidth={2} fill="none" strokeLinecap="round" />
        <path d="M30,13 Q39,8 40,15 Q35,20 29,17 Z" fill={MOSS} {...outline} strokeWidth={1.4} />
        {hilt(p)}
        <path d="M11,28 Q18,26 24,30 Q30,26 37,28 Q33,35 24,35 Q15,35 11,28 Z" fill={p.trim} {...outline} />
        {gem(24, 32, 2.6, p)}
      </>,
    ),
  barkCuirass: (p) => (
    <>
      <path d="M14,9 Q24,15 34,9 L39,17 L35,41 L29,45 L24,42 L19,45 L13,41 L9,17 Z" fill={p.main} {...outline} />
      <path d="M17,17 Q15,29 18,40 M31,17 Q34,28 30,41 M24,29 L24,39" stroke={p.dark} strokeWidth={1.8} fill="none" strokeLinecap="round" />
      <path d="M13,34 Q24,39 35,34 L34.5,38 Q24,43 13.5,38 Z" fill={p.trim} {...outline} strokeWidth={1.4} />
      <path d="M15,8 Q4,7 3,20 Q7,19 9,23 Q12,19 15,21 Q18,13 15,8 Z" fill={MOSS} {...outline} />
      <path d="M33,8 Q44,7 45,20 Q41,19 39,23 Q36,19 33,21 Q30,13 33,8 Z" fill={MOSS} {...outline} />
      <path d="M14,9 Q24,15 34,9 L32,14 Q24,20 16,14 Z" fill={p.trim} {...outline} strokeWidth={1.5} />
      {gem(24, 24, 4, p)}
    </>
  ),
  oakHelm: (p) => (
    <>
      <path d="M13,20 Q6,17 5,8 L8,11 L9,2 L13,10 L16,7 Q15,15 19,18 Z" fill={p.main} {...outline} strokeWidth={1.6} />
      <path d="M35,20 Q42,17 43,8 L40,11 L39,2 L35,10 L32,7 Q33,15 29,18 Z" fill={p.main} {...outline} strokeWidth={1.6} />
      <path d="M10,31 Q10,14 24,14 Q38,14 38,31 L36,43 L29,39 L29,30 L19,30 L19,39 L12,43 Z" fill={p.main} {...outline} />
      <path d="M13,28 Q14,18 22,16" stroke={p.light} strokeWidth={1.8} fill="none" strokeLinecap="round" />
      <path d="M11,27 Q24,22 37,27 L37,31 Q24,26.5 11,31 Z" fill={p.trim} {...outline} strokeWidth={1.4} />
      <path d="M15,18 Q19,11 24,15 Q29,11 33,18 Q28,20 24,18 Q20,20 15,18 Z" fill={MOSS} {...outline} strokeWidth={1.4} />
      <path d="M20,31 L28,31 L26,36 L26,44 L22,44 L22,36 Z" fill="#171020" />
      {gem(24, 25.5, 2.8, p)}
    </>
  ),
  leafCloak: (p) => (
    <>
      <path d="M16,7 L32,7 Q39,22 43,39 L37,36 L35,45 L29,39 L24,47 L19,39 L13,45 L11,36 L5,39 Q9,22 16,7 Z" fill={MOSS_DARK} {...outline} />
      <path d="M17,11 Q14,24 12,34 M31,11 Q34,24 36,34 M24,14 L24,40" stroke={MOSS} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <path d="M24,21 L19,17 M24,28 L18,24 M24,28 L30,24 M24,35 L29,32" stroke={MOSS} strokeWidth={1.6} strokeLinecap="round" />
      <path d="M14,6 Q24,15 34,6 L34,12 Q24,21 14,12 Z" fill={p.main} {...outline} />
      <circle cx={15} cy={10} r={3.4} fill={p.trim} {...outline} strokeWidth={1.4} />
      <circle cx={33} cy={10} r={3.4} fill={p.trim} {...outline} strokeWidth={1.4} />
      {gem(24, 15, 3, p)}
    </>
  ),
  rootJar: (p) => (
    <>
      <path d="M14,13 L34,13 L34,17 Q39,20 39,26 L39,40 Q39,45 33,45 L15,45 Q9,45 9,40 L9,26 Q9,20 14,17 Z" fill="#cfe8e4" opacity={0.55} {...outline} />
      <path d="M24,18 Q20,25 24,29 Q29,34 22,41 M23,27 Q16,28 15,36 M25,31 Q32,31 32,39" stroke="#5a3b28" strokeWidth={4} fill="none" strokeLinecap="round" />
      <circle cx={24} cy={29} r={2.6} fill="#2a1d30" />
      <circle cx={16} cy={36} r={2} fill="#2a1d30" />
      <circle cx={30} cy={37} r={1.6} fill={p.glow} />
      <path d="M13,24 L13,39" stroke="#fff" strokeWidth={2.2} strokeLinecap="round" opacity={0.8} />
      <rect x={13} y={5} width={22} height={9} rx={2} fill={p.trim} {...outline} />
    </>
  ),
  shardSliver: (p) => (
    <>
      <circle cx={25} cy={21} r={18} fill={p.glow} opacity={0.22} />
      <path d="M37,2 L31,20 L19,39 L17,27 L27,11 Z" fill={p.main} {...outline} />
      <path d="M36,4 L27,19 L20,35 L19.5,27 L27.6,13 Z" fill={p.light} opacity={0.7} />
      <path d="M9,32 Q16,28 22,34 Q28,38 30,44 Q20,48 12,44 Q6,39 9,32 Z" fill="#cbb894" {...outline} />
      <path d="M11,37 Q19,36 27,43" stroke="#8a7350" strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <path d="M39,22 L42,26 L39,30 L36,26 Z" fill={p.main} {...outline} strokeWidth={1.4} />
    </>
  ),
  parcel: (p) => (
    <>
      <path d="M6,17 L25,9 L43,16 L43,35 L24,45 L6,36 Z" fill={p.main} {...outline} />
      <path d="M6,17 L24,25 L43,16 L25,9 Z" fill={p.light} opacity={0.5} />
      <path d="M6,17 L24,25 L43,16 M24,25 L24,45" stroke={p.dark} strokeWidth={1.6} fill="none" strokeLinejoin="round" />
      <path d="M15,13 L33.5,21 L33.5,40 M34,12.5 L15,21.5 L15,40" stroke="#e8d5a5" strokeWidth={2.4} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M24,17 Q15,7 19,6 Q23,6 24,17 Q25,6 29,6 Q33,8 24,17 Z" fill="#e8d5a5" {...outline} strokeWidth={1.3} />
      <circle cx={24} cy={17} r={3.6} fill="#c0392b" {...outline} strokeWidth={1.4} />
    </>
  ),
} satisfies Record<string, (p: Paint) => ReactNode>;
