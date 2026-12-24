import type { ReactNode } from 'react';
import { INK, type Paint, classCrest, gem, hilt, outline, tilted } from './paint.js';

const WOOD = '#7a4d2b';
const STEEL = '#b9c4d6';
const BONE = '#efe5c8';

/** A coloured line with an ink rim, for straps, rings and bows. */
const band = (d: string, color: string, width: number) => (
  <>
    <path d={d} fill="none" stroke={INK} strokeWidth={width + 2.6} strokeLinecap="round" />
    <path d={d} fill="none" stroke={color} strokeWidth={width} strokeLinecap="round" />
  </>
);

const spark = (x: number, y: number, r: number, fill: string) => (
  <path d={`M${x},${y - r} Q${x},${y} ${x + r},${y} Q${x},${y} ${x},${y + r} Q${x},${y} ${x - r},${y} Q${x},${y} ${x},${y - r} Z`} fill={fill} />
);

export const GEAR_SHAPES = {
  notchedBlade: (p) =>
    tilted(
      <>
        <path d="M17,1 L31,-7 L31,4 L23.4,9 L31,12.6 L31,30 L17,30 L17,22 L21,19.6 L17,15.6 Z" fill={p.main} {...outline} />
        <path d="M18.4,2 L23,-0.6 L23,29 L18.4,29 L18.4,22.6 L22.4,19.8 L18.4,14.8 Z" fill={p.light} opacity={0.5} />
        <path d="M27,14 L27,27" stroke={p.dark} strokeWidth={2.4} strokeLinecap="round" />
        <path d="M28,0 L25,4.4 M19,25 L22.6,27 M31,19 L28,21" stroke={INK} strokeWidth={1.2} fill="none" strokeLinecap="round" />
        {hilt(p)}
        <path d="M10,27 L18,30 L30,30 L38,27 L37,35.5 L30,34 L24,38 L18,34 L11,35.5 Z" fill={p.trim} {...outline} />
        {gem(24, 33, 2.6, p)}
      </>,
    ),
  sunstaff: (p) =>
    tilted(
      <>
        <rect x={22.4} y={16} width={3.2} height={31} fill={STEEL} {...outline} strokeWidth={1.6} />
        <path d="M21.6,45 L26.4,45 L24,52 Z" fill={p.main} {...outline} strokeWidth={1.5} />
        <path d="M24,-11 L27,-3 L24,1 L21,-3 Z" fill={STEEL} {...outline} strokeWidth={1.6} />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <path key={a} d="M20.6,4 L24,-4.4 L27.4,4 Z" transform={`rotate(${a} 24 9)`} fill={p.main} {...outline} strokeWidth={1.5} />
        ))}
        <circle cx={24} cy={9} r={7.4} fill={p.trim} {...outline} />
        {gem(24, 9, 4.2, p)}
        <rect x={16} y={23} width={16} height={4.4} rx={1.6} fill={p.main} {...outline} strokeWidth={1.6} />
        <path d="M20.6,31 L27.4,31 L25.8,35 L22.2,35 Z" fill={p.main} {...outline} strokeWidth={1.4} />
      </>,
    ),
  orbitSphere: (p) => (
    <>
      <circle cx={24} cy={22} r={19} fill={p.glow} opacity={0.2} />
      <ellipse cx={24} cy={44} rx={10} ry={2.4} fill={p.glow} opacity={0.4} />
      <g transform="rotate(-18 24 23)">{band('M1,23 A23,8.5 0 0 1 47,23', p.trimDark, 2.6)}</g>
      <circle cx={24} cy={22} r={13.5} fill={p.main} {...outline} />
      <path d="M13.6,21 A10.4,10.4 0 0 1 27,12" stroke={p.light} strokeWidth={2.2} fill="none" strokeLinecap="round" />
      {spark(24, 21, 9, p.glow)}
      {spark(24, 21, 4.6, '#fff')}
      <circle cx={31} cy={16} r={1.1} fill="#fff" />
      <circle cx={17.6} cy={27} r={0.9} fill="#fff" />
      <g transform="rotate(-18 24 23)">
        {band('M1,23 A23,8.5 0 0 0 47,23', p.trim, 2.8)}
        <circle cx={13} cy={30.4} r={3} fill={p.glow} {...outline} strokeWidth={1.4} />
      </g>
      {spark(7, 7, 4.4, '#fff')}
      {spark(42, 36, 3, p.trim)}
    </>
  ),
  sledgehammer: (p) =>
    tilted(
      <g transform="translate(0 4)">
        <rect x={21.8} y={17} width={4.4} height={31} fill="#4a3530" {...outline} strokeWidth={1.6} />
        <path d="M22,33 L26,35 M22,37.5 L26,39.5 M22,42 L26,44" stroke={p.trim} strokeWidth={1.8} />
        <rect x={20.6} y={45.6} width={6.8} height={4.4} rx={1.4} fill={STEEL} {...outline} strokeWidth={1.5} />
        <path d="M13,0 L35,0 L35,19 L13,19 Z" fill={p.main} {...outline} />
        <path d="M14.4,1.4 L33.6,1.4 L33.6,6 L14.4,6 Z" fill={p.light} opacity={0.35} />
        <path d="M8,0 L13,-2 L13,21 L8,19 Z" fill={STEEL} {...outline} />
        <path d="M40,0 L35,-2 L35,21 L40,19 Z" fill={STEEL} {...outline} />
        {band('M17,3 L24,10 L31,3 M24,10 L24,16', p.glow, 2.2)}
        <rect x={20} y={17.6} width={8} height={5} rx={1.2} fill={p.trim} {...outline} strokeWidth={1.5} />
      </g>,
    ),
  archmageRobe: (p) => (
    <>
      <path d="M16,13 L3,33 L13,38 L19,24 Z M32,13 L45,33 L35,38 L29,24 Z" fill={p.main} {...outline} />
      <path d="M4.6,32 L13.6,36.4 M43.4,32 L34.4,36.4" stroke={p.trim} strokeWidth={2.6} />
      <path d="M16,12 L32,12 L33.5,27 L38,45 Q24,49 10,45 L14.5,27 Z" fill={p.main} {...outline} />
      <path d="M17,14 L22,14 L20,45.4 L12,44 L16,27 Z" fill={p.light} opacity={0.3} />
      <path d="M20,29 L28,29 L28,41 L24,46 L20,41 Z" fill={p.dark} stroke={p.trim} strokeWidth={1.6} />
      <path d="M24,31.6 L26,34 L24,36.4 L22,34 Z M22,39 L24,41 L26,39" stroke={p.glow} strokeWidth={1.5} fill="none" strokeLinejoin="round" />
      <path d="M14.4,26 L33.6,26 L34,30 L14,30 Z" fill={p.trim} {...outline} strokeWidth={1.5} />
      <path d="M17,12 L12,0 L20,6 L24,10 L28,6 L36,0 L31,12 Z" fill={p.dark} {...outline} />
      <path d="M15,8 Q24,15 33,8 L42,20 L33,18.6 L24,25 L15,18.6 L6,20 Z" fill={p.main} {...outline} />
      <path d="M8.4,18.8 L15.4,17.2 L24,23 L32.6,17.2 L39.6,18.8" stroke={p.trim} strokeWidth={2} fill="none" strokeLinejoin="round" />
      {gem(24, 16.6, 3.4, p)}
    </>
  ),
  dragonPlate: (p) => (
    <>
      <path d="M13,14 Q-1,13 3,-1 Q6,9 17,9 Z M35,14 Q49,13 45,-1 Q42,9 31,9 Z" fill={p.trim} {...outline} />
      <path d="M15,10 L24,15 L33,10 L37,20 L33,31 L37,43 L29,40 L24,47 L19,40 L11,43 L15,31 L11,20 Z" fill={p.main} {...outline} />
      <path d="M19.6,34 Q20,41 24,42 Q28,41 28.4,34 Z M14.6,33 Q15,39 19,40 Q22,39 22,34 Z M33.4,33 Q33,39 29,40 Q26,39 26,34 Z" fill={p.trim} {...outline} strokeWidth={1.3} />
      <path d="M15,27.6 Q15.6,34 19.6,35 Q24,34 24,28 Q24,34 28.4,35 Q32.4,34 33,27.6 Z" fill={p.trim} {...outline} strokeWidth={1.3} />
      <path d="M17,9 Q5,7 2,21 L7.6,20 L8,27 L13,22.6 L16,24 Q19,15 17,9 Z M31,9 Q43,7 46,21 L40.4,20 L40,27 L35,22.6 L32,24 Q29,15 31,9 Z" fill={p.main} {...outline} />
      <path d="M5,18 Q8,11 15,11 M43,18 Q40,11 33,11" stroke={p.trim} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <path d="M24,21 L18,18 M24,21 L30,18 M24,21 L18.6,26 M24,21 L29.4,26" stroke={p.glow} strokeWidth={1.6} strokeLinecap="round" />
      <path d="M24,14 L26.4,19 L30,21.5 L26.4,24 L24,29 L21.6,24 L18,21.5 L21.6,19 Z" fill={p.glow} {...outline} strokeWidth={1.3} />
      <circle cx={24} cy={21.5} r={2} fill="#fff" />
    </>
  ),
  spikedPlate: (p) => (
    <>
      <path d="M15,29 L33,29 L36,46 L31,41 L28,47 L24,39 L20,46 L18,40 L12,44 Z" fill={p.dark} {...outline} />
      <path d="M3,15 L1,2 L10,11 Z M9,11 L14,-1 L17,10 Z M38,12 L45,4 L43,16 Z" fill={BONE} {...outline} strokeWidth={1.6} />
      <path d="M15,10 Q24,16 33,10 L37,21 L33,33 L29,30.6 L26,35 L22,31 L18,35 L15,32 L11,21 Z" fill={p.main} {...outline} />
      <path d="M16,12 L22,14.6 L22,30 L18.4,33 L15.8,30.6 L12.6,21 Z" fill={p.light} opacity={0.3} />
      <path d="M17,21 L24,25 L31,21 M18,26 L24,29.4 L30,26" stroke={BONE} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M31,29 L28,26 L29.6,24" stroke={INK} strokeWidth={1.3} fill="none" strokeLinecap="round" />
      <path d="M17,8 Q3,8 1,24 L8,22 L11,26 L17,22 Q20,14 17,8 Z" fill={p.main} {...outline} />
      <path d="M32,10 Q43,10 45,22 L39,21 L36,24 L32,21 Q30,15 32,10 Z" fill={p.main} {...outline} />
      <path d="M3,21 Q6,13 15,11.6 M42.6,19 Q40,13 33,12.6" stroke={p.trim} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <circle cx={8.5} cy={17} r={1.3} fill={BONE} />
      <circle cx={13} cy={17.6} r={1.3} fill={BONE} />
      {gem(24, 19, 3.2, p)}
    </>
  ),
  giltPlate: (p) => (
    <>
      <path d="M14,32 L23,35 L20,45 L10,41 Z M34,32 L25,35 L28,45 L38,41 Z" fill={p.main} {...outline} />
      <path d="M20,34 L28,34 L29,43 L24,48 L19,43 Z" fill={p.glow} {...outline} strokeWidth={1.6} />
      <path d="M16,8 Q24,12 32,8 L37,19 L33,34 Q24,38 15,34 L11,19 Z" fill={p.main} {...outline} />
      <path d="M14.4,33 Q24,37 33.6,33" stroke={p.trimDark} strokeWidth={2.4} fill="none" />
      <path d="M17,31 Q14,27 17,26 Q19,27 17.6,28.4 M31,31 Q34,27 31,26 Q29,27 30.4,28.4" stroke={p.trimDark} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      {[1, -1].map((side) => (
        <g key={side} transform={side === 1 ? undefined : 'translate(48 0) scale(-1 1)'}>
          <path d="M14,18 Q3,19 3,28 L15,25 Z" fill={p.main} {...outline} />
          <path d="M17,6 Q2,4 1,21 Q9,22 17,17 Z" fill={p.main} {...outline} />
          <path d="M2.6,19 Q9,19.6 15.6,16" stroke={p.trim} strokeWidth={2.4} fill="none" strokeLinecap="round" />
          <path d="M6,14 Q7,9 11.6,10 Q13.6,12.6 10.6,13.4" stroke={p.trimDark} strokeWidth={1.5} fill="none" strokeLinecap="round" />
        </g>
      ))}
      <circle cx={24} cy={21} r={7.2} fill={p.trim} {...outline} strokeWidth={1.7} />
      <circle cx={24} cy={21} r={5} fill={p.trimDark} />
      {gem(24, 21, 3.8, p)}
    </>
  ),
  oracleGown: (p) => (
    <>
      <path d="M17,9 L12,12 Q11,22 1,34 Q7,40 14,34 Q13,25 19,17 Z M31,9 L36,12 Q37,22 47,34 Q41,40 34,34 Q35,25 29,17 Z" fill={p.main} {...outline} />
      <path d="M2.4,33.4 Q7.6,37.6 13.4,33 M45.6,33.4 Q40.4,37.6 34.6,33" stroke={p.trim} strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <path d="M20,23 L28,23 Q30,35 38,45 Q24,50 10,45 Q18,35 20,23 Z" fill={p.main} {...outline} />
      <path d="M20.6,25 Q19,35 13,44" stroke={p.light} opacity={0.6} strokeWidth={1.8} fill="none" strokeLinecap="round" />
      <path d="M22,25 L26,25 L30,46.4 Q24,48 18,46.4 Z" fill={p.dark} stroke={p.trim} strokeWidth={1.6} strokeLinejoin="round" />
      {spark(24, 40, 4, p.glow)}
      {spark(15, 42, 2, '#fff')}
      {spark(33, 40, 2, '#fff')}
      <path d="M16,8 Q24,15 32,8 L28,23 L20,23 Z" fill={p.main} {...outline} />
      <path d="M22.6,16 L25.4,18.4 M25.4,16 L22.6,18.4 M22.6,19.4 L25.4,21.6" stroke={p.trim} strokeWidth={1.1} />
      {band('M20.4,23.4 L27.6,23.4', p.trimDark, 2)}
      {band('M13,9.6 Q18,7 24,13 Q30,7 35,9.6', p.trim, 2.4)}
      {gem(24, 12.6, 2.6, p)}
    </>
  ),
  smithApron: (p) => (
    <>
      {band('M17.6,11 Q15,0 24,0 Q33,0 30.4,11', p.trim, 3)}
      <path d="M15,27 L33,27 L39,45 L31,43.6 L24,47 L17,43.6 L9,45 Z" fill={p.main} {...outline} />
      <path d="M15,9 L33,9 Q31,22 36,27 L12,27 Q17,22 15,9 Z" fill={p.main} {...outline} />
      <path d="M16.6,10.4 L31.4,10.4 Q30.4,21 34,26 L37.4,43 L31,42 L24,45.4 L17,42 L10.8,43.2 L14,26 Q17.6,21 16.6,10.4 Z" fill={p.light} opacity={0.18} />
      <path d="M17.4,10.6 L22,10.6 L21,24.4 L16.6,24.4 Q19,20 17.4,10.6 Z M15.8,29 L20,29 L17,42.4 L11.6,43 Z" fill={p.light} opacity={0.3} />
      <path d="M18,12 L30,12 M12,42 L17,40.8 L24,44 L31,40.8 L36,42" stroke={p.trim} strokeWidth={1.3} strokeDasharray="2.4 2" fill="none" />
      <path d="M24,23 Q17,18.6 18,15.6 Q20.6,12.4 24,16 Q27.4,12.4 30,15.6 Q31,18.6 24,23 Z" fill={p.glow} {...outline} strokeWidth={1.4} />
      <circle cx={17} cy={11.6} r={1.6} fill={STEEL} />
      <circle cx={31} cy={11.6} r={1.6} fill={STEEL} />
      <rect x={12.4} y={25} width={23.2} height={5} rx={1.4} fill="#4a3530" {...outline} strokeWidth={1.6} />
      <rect x={20.6} y={24} width={6.8} height={7} rx={1.2} fill={STEEL} {...outline} strokeWidth={1.5} />
      <rect x={22.8} y={26.2} width={2.4} height={2.6} fill={INK} />
      <path d="M11,30 L19,30 L18.6,39 Q15,41 11.4,39 Z" fill={p.dark} {...outline} strokeWidth={1.5} />
      <path d="M11,33.4 Q15,36 19,33.4" stroke={p.trim} strokeWidth={1.6} fill="none" />
      <rect x={30.6} y={30} width={3.2} height={11} rx={1.2} fill={WOOD} {...outline} strokeWidth={1.4} />
      <path d="M27.6,37 L36.8,37 L36.8,42 L27.6,42 Z" fill={STEEL} {...outline} strokeWidth={1.5} />
    </>
  ),
  crestTemplar: (p) =>
    classCrest(
      p,
      <>
        <path d="M15,11 L33,11 L33,20 Q32,28 24,31 Q16,28 15,20 Z" fill={STEEL} {...outline} strokeWidth={1.8} />
        {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => (
          <path key={a} d="M22.6,15.6 L24,12.4 L25.4,15.6 Z" transform={`rotate(${a} 24 19.6)`} fill={p.glow} stroke={INK} strokeWidth={0.6} />
        ))}
        <circle cx={24} cy={19.6} r={4} fill={p.glow} stroke={INK} strokeWidth={1.3} />
      </>,
    ),
  crestSoulbinder: (p) =>
    classCrest(
      p,
      <>
        {band('M21,12 Q24,7 27,12', BONE, 1.6)}
        <path d="M17,15 L24,10.6 L31,15 Z" fill={BONE} {...outline} strokeWidth={1.5} />
        <rect x={17.6} y={15} width={12.8} height={13} fill={p.dark} {...outline} strokeWidth={1.6} />
        <path d="M24,16 Q29,21 28,24 Q27,27 24,27 Q21,27 20,24 Q19,21 22,20 Q22,22 23,22 Q22,19 24,16 Z" fill={p.glow} />
        <circle cx={24} cy={24.4} r={1.8} fill="#fff" />
        <rect x={16} y={28} width={16} height={3.6} rx={1.2} fill={BONE} {...outline} strokeWidth={1.5} />
      </>,
    ),
  crestTrailwarden: (p) =>
    classCrest(
      p,
      <g transform="rotate(-45 24 20)">
        <path d="M20,11 L20,29" stroke={BONE} strokeWidth={1.3} />
        {band('M17.6,10 Q20,11.6 22.6,12.6 Q28,15 28,20 Q28,25 22.6,27.4 Q20,28.4 17.6,30', '#d9a05b', 2.4)}
        {band('M16,20 L31,20', BONE, 1.8)}
        <path d="M35,20 L29,16.2 L30.4,20 L29,23.8 Z" fill={BONE} {...outline} strokeWidth={1.4} />
        <path d="M17.6,20 L13.6,16.4 L17,16.6 L20.6,20 L17,23.4 L13.6,23.6 Z" fill={p.glow} {...outline} strokeWidth={1.2} />
      </g>,
    ),
  crestRunesmith: (p) =>
    classCrest(
      p,
      <>
        <rect x={21.8} y={20} width={4.4} height={12} rx={1.4} fill="#d9a05b" {...outline} strokeWidth={1.5} />
        <path d="M17,10.6 L31,10.6 L34,13 L34,20 L31,22.4 L17,22.4 L14,20 L14,13 Z" fill={STEEL} {...outline} strokeWidth={1.8} />
        {band('M24,13.6 L26.6,16.5 L24,19.4 L21.4,16.5 Z', p.glow, 1.5)}
      </>,
    ),
  crestBloodreaver: (p) =>
    classCrest(
      p,
      <>
        {band('M14.6,28.4 L19,24', '#4a3530', 3.2)}
        <path d="M18,22 Q21,12.6 34,11 Q32,21 22.6,26.6 Z" fill={STEEL} {...outline} strokeWidth={1.6} />
        <path d="M20.4,21 Q23.6,14.6 30.6,12.8" stroke="#fff" strokeWidth={1.4} fill="none" strokeLinecap="round" />
        {band('M16.8,21 L23.6,27.8', p.trim, 2)}
        <path d="M29.6,21.4 Q33,25.4 32.8,27 Q32.4,29.6 29.6,29.6 Q26.8,29.6 26.4,27 Q26.2,25.4 29.6,21.4 Z" fill={p.dark} stroke={BONE} strokeWidth={1.4} />
      </>,
    ),
  crestStarcaller: (p) =>
    classCrest(
      p,
      <>
        <path d="M26,11 Q17,17 13.6,29 Q19,26 20,24.6 Q19,27 18.6,29 Q27,26 33,18 Z" fill={p.glow} {...outline} strokeWidth={1.4} />
        <path d="M28,7.6 L30.6,13.6 L37,14.2 L32.2,18.4 L33.6,24.8 L28,21.4 L22.4,24.8 L23.8,18.4 L19,14.2 L25.4,13.6 Z" fill={BONE} {...outline} strokeWidth={1.6} />
      </>,
    ),
} satisfies Record<string, (p: Paint) => ReactNode>;
