import type { ReactNode } from 'react';
import { INK, gem, outline, tilted, type Paint } from './paint.js';

export const MISC_SHAPES = {
  oakEssence: (p) => (
    <>
      <circle cx={24} cy={26} r={20} fill={p.glow} opacity={0.2} />
      <path d="M23,11 Q17,1 4,3 Q8,7 5,10 Q11,10 9,16 Q15,14 15,19 Q22,19 23,11 Z" fill={p.main} {...outline} strokeWidth={1.6} />
      <path d="M21,11 Q14,9 8,6" stroke={p.light} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <path d="M13,22 Q12,39 25,46 Q39,39 38,22 Z" fill={p.main} {...outline} />
      <path d="M16,25 Q16,37 23,42" stroke={p.light} strokeWidth={2.4} fill="none" strokeLinecap="round" />
      <path d="M10,23 Q10,10 26,10 Q41,10 41,23 Q26,27 10,23 Z" fill={p.trim} {...outline} />
      <path d="M15,21 L24,12 M22,23 L34,13 M31,23 L38,17 M37,21 L28,12 M29,23 L18,13 M20,22 L14,17" stroke={p.trimDark} strokeWidth={1.2} />
      <path d="M25,10 Q25,5 31,3" stroke={INK} strokeWidth={3.4} fill="none" strokeLinecap="round" />
      <path d="M26,28 Q33,36 29.6,39 Q26,42 22.4,39 Q19,36 26,28 Z" fill={p.glow} {...outline} strokeWidth={1.4} />
      <circle cx={24.4} cy={36.6} r={1.4} fill="#fff" />
    </>
  ),
  dawnCrest: (p) => (
    <>
      <path d="M7,5 Q16,8 24,3 Q32,8 41,5 L41,24 Q39,38 24,46 Q9,38 7,24 Z" fill={p.trim} {...outline} />
      <path d="M11,10 Q18,11.5 24,8 Q30,11.5 37,10 L37,24 Q35.5,35 24,41.5 Q12.500,35 11,24 Z" fill={p.dark} {...outline} strokeWidth={1.6} />
      <path d="M24,13 L24,18 M15,17 L18.6,21 M33,17 L29.4,21 M12.5,24 L16,26 M35.5,24 L32,26" stroke={p.glow} strokeWidth={2.4} strokeLinecap="round" />
      <path d="M15,31 A9,9 0 0 1 33,31 Z" fill={p.main} {...outline} strokeWidth={1.6} />
      <path d="M18.6,29 A6,6 0 0 1 23,25" stroke={p.light} strokeWidth={1.6} fill="none" strokeLinecap="round" />
      <path d="M12.5,31.5 H35.5 M17,36 H31" stroke={p.glow} strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  shadowSigil: (p) => (
    <>
      <path d="M24,2 Q31,1 34,7 Q43,7 43,15 Q48,22 43,28 Q45,37 36,39 Q35,42 34,44 Q31,48 29,44 L28,42 Q21,47 15,41 Q6,41 6,32 Q1,25 6,19 Q4,10 13,9 Q16,2 24,2 Z" fill={p.main} {...outline} />
      <path d="M9,18 Q11,11 19,8" stroke={p.light} strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <circle cx={24} cy={23} r={14} fill={p.dark} {...outline} strokeWidth={1.6} />
      <path d="M12,23 Q24,9 36,23 Q24,37 12,23 Z" fill={p.glow} {...outline} strokeWidth={1.6} />
      <path d="M24,16.5 Q28.6,23 24,29.5 Q19.4,23 24,16.5 Z" fill={INK} />
      <circle cx={21} cy={20} r={1.5} fill="#fff" />
    </>
  ),
  brinePearl: (p) => (
    <>
      <path d="M17,30 Q2,23 4,14 Q9,13 11,9 Q15,9 18,5 Q21,6 24,3 Q27,6 30,5 Q33,9 37,9 Q39,13 44,14 Q46,23 31,30 Z" fill={p.main} {...outline} />
      <path d="M22,27 L8,15 M23,26 L15,9 M24,25 L24,7 M25,26 L33,9 M26,27 L40,15" stroke={p.dark} strokeWidth={1.5} strokeLinecap="round" />
      <path d="M3,29 Q24,37 45,29 Q42,43 30,45 L18,45 Q6,43 3,29 Z" fill={p.main} {...outline} />
      <path d="M4.6,30.6 Q24,39 43.4,30.6" stroke={p.trim} strokeWidth={2.6} fill="none" strokeLinecap="round" />
      <path d="M11,37 Q14,41.5 20,42.5 M24,38 V42.5 M37,37 Q34,41.5 28,42.5" stroke={p.light} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <circle cx={24} cy={27} r={9.5} fill="#f4fbff" {...outline} />
      <path d="M31,25 Q31,34 22,34.6 Q28,32 31,25 Z" fill={p.glow} />
      <circle cx={20.6} cy={23.4} r={2.6} fill="#fff" />
    </>
  ),
  sunGlyph: (p) => (
    <>
      <path d="M14,3 L34,3 L45,14 L45,29 L40,32 L44,35 L34,45 L14,45 L3,34 L3,14 Z" fill={p.main} {...outline} />
      <path d="M14.8,5.4 L33,5.4 M5.6,15 L14,6.4 M5.4,15 V32" stroke={p.light} strokeWidth={2} strokeLinecap="round" />
      <circle cx={24} cy={24} r={16} fill="none" stroke={p.dark} strokeWidth={1.6} />
      <path d="M24,9.5 L27,17 L34.3,13.7 L31,21 L38.5,24 L31,27 L34.3,34.3 L27,31 L24,38.5 L21,31 L13.7,34.3 L17,27 L9.5,24 L17,21 L13.7,13.7 L21,17 Z" fill={p.trimDark} {...outline} strokeWidth={1.4} />
      {gem(24, 24, 5.5, p)}
    </>
  ),
  frostCore: (p) => (
    <>
      <circle cx={24} cy={24} r={20} fill={p.glow} opacity={0.18} />
      <path d="M24,1 L27.5,13 L38,6 L34.5,18 L47,22 L36,27 L43,40 L31,35 L28,47 L22,36 L11,43 L14,31 L1,28 L12,22 L6,9 L19,13 Z" fill={p.trim} {...outline} />
      <path d="M24,12 L34,18 L34,30 L24,36 L14,30 L14,18 Z" fill={p.main} {...outline} />
      <path d="M24,13.4 L24,24 L15.4,29 L15.4,19 Z" fill={p.light} opacity={0.8} />
      <path d="M14.6,18.4 L24,24 L33.4,18.4 M24,24 L24,35" stroke={p.light} strokeWidth={1.4} fill="none" />
      {gem(24, 24, 4, p)}
    </>
  ),
  emberHeart: (p) => (
    <>
      <circle cx={24} cy={26} r={21} fill={p.glow} opacity={0.2} />
      <path d="M16,13 Q11,7 17,1 Q17,6 21,7 Q20,2 27,-1 Q25,4 30,6 Q33,5 33,3 Q37,9 31,13 Z" fill={p.glow} {...outline} strokeWidth={1.5} />
      <path d="M22,10 Q22,7 25,4 Q25,8 28,10 L26,13 Z" fill="#fff" opacity={0.75} />
      <path d="M24,16 L29,9 L37,8 L45,14 L46,24 L40,30 L37,37 L30,40 L24,47 L18,40 L11,37 L8,30 L2,24 L3,14 L11,8 L19,9 Z" fill="#5b4a48" {...outline} />
      <path d="M5,16 L11,10.5 L18,11 M30,11 L36,10" stroke="#8d7672" strokeWidth={2.2} fill="none" strokeLinecap="round" />
      <path d="M24,17 L21,24 L26,29 L22,35 L24,44 M21,24 L13,22 L8,25 M26,29 L34,27 L36,21 L42,19 M22,35 L15,34" stroke={p.main} strokeWidth={5} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <path d="M24,17 L21,24 L26,29 L22,35 L24,44 M21,24 L13,22 L8,25 M26,29 L34,27 L36,21 L42,19 M22,35 L15,34" stroke={p.glow} strokeWidth={2} fill="none" strokeLinejoin="round" strokeLinecap="round" />
    </>
  ),
  goblinFang: (p) => (
    <>
      <path d="M15.5,18 Q5,2 24,2 Q43,2 32.5,18" stroke={INK} strokeWidth={5} fill="none" strokeLinecap="round" />
      <path d="M15.5,18 Q5,2 24,2 Q43,2 32.5,18" stroke="#c08a4e" strokeWidth={2.6} fill="none" strokeLinecap="round" />
      <g transform="translate(4.8 9) scale(0.8)">
        <path d="M13,14 Q24,8 35,14 Q38,31 26,39 Q18,45 7,46 Q19,35 16,28 Q14,22 13,14 Z" fill={p.main} {...outline} />
        <path d="M31,18 Q33,31 20,40" stroke="#b59f74" strokeWidth={2.4} fill="none" strokeLinecap="round" />
        <path d="M17,20 Q18,26 20,30" stroke="#fff" strokeWidth={2.2} fill="none" strokeLinecap="round" />
        <path d="M12,9 Q24,4 36,9 L35.5,18 Q24,13 12.5,18 Z" fill={p.trim} {...outline} />
        <path d="M17,8 L19,15 M24,7 L24,14 M31,8 L29,15" stroke={p.trimDark} strokeWidth={1.6} strokeLinecap="round" />
        {gem(24, 11, 3, p)}
      </g>
    </>
  ),
  ledger: (p) => (
    <g transform="rotate(-8 24 24)">
      <path d="M11,6 L40,6 L40,45 L11,45 Z" fill="#f3e6c4" {...outline} />
      <path d="M38,9 V42 M14,43 H37" stroke="#b59f74" strokeWidth={1} />
      <path d="M8,5 Q8,2 11,2 L36,2 L36,41 L11,41 Q8,41 8,38 Z" fill={p.main} {...outline} />
      <path d="M13,3 V40" stroke={p.dark} strokeWidth={2} />
      <path d="M16,5 H31" stroke={p.light} strokeWidth={1.5} strokeLinecap="round" />
      <path d="M28,3 L35,3 L35,10 Z M28,40 L35,40 L35,33 Z" fill={p.trim} {...outline} strokeWidth={1.3} />
      <circle cx={22} cy={21} r={5.5} fill="none" stroke={p.trimDark} strokeWidth={2} />
      <path d="M22,12.5 V29.5 M13.500,21 H30.5" stroke={p.trimDark} strokeWidth={1.6} strokeLinecap="round" />
      <path d="M31,17 L43,17 L43,25 L31,25 Z" fill={p.trim} {...outline} strokeWidth={1.6} />
      <circle cx={34.5} cy={21} r={1.8} fill={INK} />
    </g>
  ),
  tombTablet: (p) => (
    <>
      <path d="M9,45 L9,13 Q10,3 22,2 L25,9 L30,8 L31,14 L39,15 L39,45 Z" fill={p.main} {...outline} />
      <path d="M31,3 L38,4 Q41,7 41,11 L33,10 Z" fill={p.main} {...outline} strokeWidth={1.6} />
      <path d="M11.6,43 V13 Q13,6 20,5" stroke={p.light} strokeWidth={2} fill="none" strokeLinecap="round" />
      <path d="M15,14 H20 M15,20 L22,25 L29,20 M15,26 L22,31 L29,26 M15,38 H18 M28,38 H33" stroke={p.dark} strokeWidth={2} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M39,22 L32,24 L34,28" stroke={INK} strokeWidth={1.4} fill="none" strokeLinecap="round" />
      <circle cx={23} cy={37} r={1.6} fill={p.glow} />
      <path d="M5,45 H43" stroke={INK} strokeWidth={3} strokeLinecap="round" />
    </>
  ),
  rimeLantern: (p) => (
    <>
      <circle cx={24} cy={27} r={20} fill={p.glow} opacity={0.22} />
      <circle cx={24} cy={6} r={5} fill="none" stroke={INK} strokeWidth={4.4} />
      <circle cx={24} cy={6} r={5} fill="none" stroke="#8494ab" strokeWidth={2} />
      <path d="M13,18 L35,18 L33,39 L15,39 Z" fill={p.glow} {...outline} />
      <path d="M24,22 Q30,29 27,33 Q24,36 21,33 Q18,29 24,22 Z" fill={p.main} />
      <circle cx={24} cy={31} r={2.4} fill="#fff" />
      <path d="M18.5,19 L19.5,38 M29.500,19 L28.5,38" stroke="#4b586e" strokeWidth={2.2} />
      <path d="M8,19 L17,10 L31,10 L40,19 Z" fill="#6d7c94" {...outline} />
      <path d="M12,19 L14,26 L16.5,19 L19,23 L21,19 M30,19 L32,23 L34,19 L35.5,25 L37,19" fill="#e8fbff" stroke={INK} strokeWidth={1.2} strokeLinejoin="round" />
      <path d="M12,39 L36,39 L39,46 L9,46 Z" fill="#6d7c94" {...outline} />
      <path d="M16,13 L22,12" stroke="#e8fbff" strokeWidth={2} strokeLinecap="round" />
    </>
  ),
  cinderBrand: (p) =>
    tilted(
      <>
        <circle cx={24} cy={8} r={13} fill={p.glow} opacity={0.3} />
        <path d="M22.2,16 H25.8 V33 H22.2 Z" fill="#8494ab" {...outline} strokeWidth={1.5} />
        <path d="M21,32 H27 V46 Q24,48 21,46 Z" fill="#6b4226" {...outline} strokeWidth={1.6} />
        <path d="M21.4,36 L26.6,38 M21.4,40 L26.6,42" stroke="#c08a4e" strokeWidth={1.2} />
        <path d="M19,32 H29" stroke={INK} strokeWidth={3} strokeLinecap="round" />
        <path d="M24,18 L15,13 M24,18 L33,13 M24,18 V15" stroke={INK} strokeWidth={4.6} strokeLinecap="round" />
        <path d="M24,18 L15,13 M24,18 L33,13" stroke="#8494ab" strokeWidth={2} strokeLinecap="round" />
        <path d="M24,-8 Q27,-2 33,2 Q39,8 34,13 Q30,17 24,16 Q17,17 13.5,12 Q10,6 16,1 Q17,4 20,5 Q19,-2 24,-8 Z" fill="none" stroke={INK} strokeWidth={7} strokeLinejoin="round" />
        <path d="M24,-8 Q27,-2 33,2 Q39,8 34,13 Q30,17 24,16 Q17,17 13.5,12 Q10,6 16,1 Q17,4 20,5 Q19,-2 24,-8 Z" fill="none" stroke={p.main} strokeWidth={4} strokeLinejoin="round" />
        <path d="M24,-8 Q27,-2 33,2 Q39,8 34,13 Q30,17 24,16 Q17,17 13.5,12 Q10,6 16,1 Q17,4 20,5 Q19,-2 24,-8 Z" fill="none" stroke={p.glow} strokeWidth={1.6} strokeLinejoin="round" />
      </>,
    ),
} satisfies Record<string, (p: Paint) => ReactNode>;
