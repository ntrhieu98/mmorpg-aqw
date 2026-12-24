// Skill and HUD icons: bold inked vector drawings.
import type { ReactNode } from 'react';

const INK = '#120f1c';
const o = { stroke: INK, strokeWidth: 2, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const };
const line = (stroke: string, width: number) => ({ stroke, strokeWidth: width, fill: 'none', strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

/** One drawing per skill of the four starter classes, on a 36 x 36 box. */
const STARTER_ICONS: Record<string, ReactNode> = {
  // Vanguard Cleave: a greatsword and, apart from it, the arc it sweeps
  vg_auto: (
    <>
      <path d="M3,16 Q5,4 19,2 Q9,7 3,16 Z" fill="#9cc4ff" {...o} strokeWidth={1.4} />
      <path d="M32,3 L32,11 L18,28 L9,19 L24,4 Z" fill="#e2e8f0" {...o} />
      <path d="M28,7 L14,23" {...line('#94a3b8', 1.6)} />
      <path d="M6,18 L18,30 M11,25 L5,31" {...line(INK, 5.5)} />
      <path d="M6,18 L18,30 M11,25 L5,31" {...line('#f2b431', 2.8)} />
    </>
  ),
  // Armor Break: a breastplate split in two
  vg_break: (
    <>
      <path d="M6,8 L13,5 L18,9 L15,16 L19,21 L15,31 Q7,26 7,18 Z" fill="#94a3b8" {...o} />
      <path d="M30,8 L23,5 L20,9 L18,16 L22,21 L19,31 Q29,26 29,18 Z" fill="#cbd5e1" {...o} />
      <path d="M20,2 L16,13 L21,15 L17,27" {...line('#ff5a3d', 2.6)} />
    </>
  ),
  // Shield Slam: a shield driven forward into an impact
  vg_taunt: (
    <>
      <polygon points="27,5 29,13 35,11 31,18 35,25 28,23 27,31 23,24 23,12" fill="#ffc93d" {...o} strokeWidth={1.4} />
      <path d="M9,7 L24,9 L24,20 Q23,27 16,31 Q9,27 9,20 Z" fill="#3b82f6" {...o} />
      <circle cx={16.5} cy={18} r={3.4} fill="#e2e8f0" {...o} strokeWidth={1.4} />
      <path d="M2,12 L6,13 M1,19 L5,19 M2,26 L6,25" {...line('#e2e8f0', 2)} />
    </>
  ),
  // Battle Focus: a locked-on eye under rising chevrons
  vg_focus: (
    <>
      <path d="M11,10 L18,3 L25,10 M12,15 L18,9 L24,15" {...line(INK, 5)} />
      <path d="M11,10 L18,3 L25,10 M12,15 L18,9 L24,15" {...line('#ffd466', 2.6)} />
      <path d="M3,24 Q18,11 33,24 Q18,37 3,24 Z" fill="#fff3c4" {...o} />
      <circle cx={18} cy={24} r={5.6} fill="#f59e0b" {...o} />
      <circle cx={18} cy={24} r={2.2} fill={INK} />
    </>
  ),
  // Bulwark Cleave: a heavy blade over a fortress wall
  vg_bulwark: (
    <>
      <path d="M6,13 Q17,-1 33,8 Q20,7 13,18 Z" fill="#ff3d52" {...o} />
      <path d="M4,33 L4,19 L10,19 L10,23 L15,23 L15,19 L21,19 L21,23 L26,23 L26,19 L32,19 L32,33 Z" fill="#d9a836" {...o} />
      <path d="M4,28 L32,28 M13,28 L13,33 M23,28 L23,33" {...line(INK, 1.6)} />
    </>
  ),
  // Arcane Bolt: a violet missile with a streaming tail
  ar_auto: (
    <>
      <path d="M3,33 L17,13 L20,18 L25,20 Z" fill="#8b5cf6" {...o} />
      <path d="M8,25 L16,17 M13,28 L22,21" {...line('#c4b5fd', 1.8)} />
      <polygon points="24,3 27,10 34,12 28,17 29,24 23,20 16,21 19,15 17,8 23,10" fill="#7de3ff" {...o} />
      <circle cx={23.5} cy={14.5} r={3} fill="#fff" />
    </>
  ),
  // Pyroclasm: a falling fireball
  ar_pyro: (
    <>
      <path d="M33,3 Q28,7 25,6 Q25,11 20,11 Q10,13 8,21 Q7,31 17,32 Q28,31 27,20 Q33,15 30,11 Q34,8 33,3 Z" fill="#f4511e" {...o} />
      <circle cx={17} cy={23} r={6.6} fill="#ffb02e" />
      <circle cx={16} cy={24} r={3.2} fill="#fff3a0" />
    </>
  ),
  // Frostbite: a snowflake
  ar_frost: (
    <>
      <circle cx={18} cy={18} r={15} fill="#16405c" {...o} />
      <path d="M18,5 L18,31 M6.7,11.5 L29.3,24.5 M29.3,11.5 L6.7,24.5 M14.5,7 L18,10.5 L21.5,7 M14.5,29 L18,25.5 L21.5,29 M7,16.5 L11.8,15 L10.5,10 M29,19.5 L24.2,21 L25.5,26 M29,16.5 L24.2,15 L25.5,10 M7,19.5 L11.8,21 L10.5,26" {...line('#bdf0ff', 2.2)} />
    </>
  ),
  // Nova Detonation: a blast ring bursting in every direction
  ar_nova: (
    <>
      <polygon points="18,1 21,11 30,6 25,15 35,18 25,21 30,30 21,25 18,35 15,25 6,30 11,21 1,18 11,15 6,6 15,11" fill="#c084fc" {...o} strokeWidth={1.6} />
      <circle cx={18} cy={18} r={8.5} fill="none" stroke="#f9e8ff" strokeWidth={2.4} />
      <circle cx={18} cy={18} r={3.6} fill="#fff" />
    </>
  ),
  // Aether Barrier: a hex dome around the caster
  ar_shield: (
    <>
      <path d="M3,30 Q3,4 18,4 Q33,4 33,30 Z" fill="#3b5bdb" {...o} />
      <path d="M12,13 L18,9.5 L24,13 L24,20 L18,23.5 L12,20 Z M12,20 L6,23.5 L6,29 M24,20 L30,23.5 L30,29 M18,23.5 L18,29" {...line('#9fe8ff', 1.8)} />
      <path d="M2,31 L34,31" {...line('#7de3ff', 3)} />
    </>
  ),
  // Twin Strike: two crossed daggers
  sb_auto: (
    <>
      <path d="M4,4 L11,6 L27,24 L23,28 L6,11 Z" fill="#c4b5fd" {...o} />
      <path d="M32,4 L25,6 L9,24 L13,28 L30,11 Z" fill="#8ef0e0" {...o} />
      <path d="M19,30 L29,21 M17,30 L7,21" {...line(INK, 5)} />
      <path d="M19,30 L29,21 M17,30 L7,21" {...line('#8b5cf6', 2.6)} />
      <path d="M26,28 L31,33 M10,28 L5,33" {...line('#e2e8f0', 3)} />
    </>
  ),
  // Nightshade: the flower and its dripping venom
  sb_venom: (
    <>
      <path d="M18,3 L22,11 L31,9 L27,17 L32,23 L22,22 L18,29 L14,22 L4,23 L9,17 L5,9 L14,11 Z" fill="#7c3aed" {...o} />
      <circle cx={18} cy={16} r={4.6} fill="#facc15" {...o} strokeWidth={1.6} />
      <path d="M28,24 Q33,30 29,33 Q24,32 28,24 Z" fill="#7cff6b" {...o} strokeWidth={1.6} />
    </>
  ),
  // Shadow Veil: a hooded shape slipping aside
  sb_veil: (
    <>
      <path d="M11,5 Q2,12 3,31 L12,28 Z" fill="#3b2470" opacity={0.65} />
      <path d="M21,3 Q33,8 32,22 L34,33 L27,29 L22,34 L17,29 L9,32 L11,20 Q10,8 21,3 Z" fill="#4c2d8f" {...o} />
      <path d="M15,13 Q21,7 27,13 Q28,21 21,23 Q14,21 15,13 Z" fill={INK} />
      <path d="M17,15 L20,16.5 M25,15 L22,16.5" {...line('#4fd8c9', 2.2)} />
    </>
  ),
  // Heartseeker: a dagger through a heart
  sb_exec: (
    <>
      <path d="M18,33 Q4,23 4,14 Q5,6 12,7 Q17,8 18,13 Q19,8 24,7 Q31,6 32,14 Q32,23 18,33 Z" fill="#e11d48" {...o} />
      <path d="M33,2 L30,11 L15,26 L12,23 L25,6 Z" fill="#e2e8f0" {...o} strokeWidth={1.6} />
      <path d="M9,20 L18,29 M13,25 L7,31" {...line(INK, 4.6)} />
      <path d="M9,20 L18,29 M13,25 L7,31" {...line('#facc15', 2.2)} />
    </>
  ),
  // Eviscerate: a hooked blade and three open gashes
  sb_evis: (
    <>
      <path d="M5,9 L19,31 M12,6 L27,28 M20,4 L33,22" {...line(INK, 6)} />
      <path d="M5,9 L19,31 M12,6 L27,28 M20,4 L33,22" {...line('#ff3d62', 3)} />
      <path d="M32,4 Q33,23 15,27 L7,33 L4,29 L12,23 Q25,19 32,4 Z" fill="#b9ffb0" {...o} />
    </>
  ),
  // Radiant Ray: a lance of light from a small sun
  lu_auto: (
    <>
      <path d="M9,21 L32,2 L34,4 L15,27 Z" fill="#ffe27a" {...o} />
      <path d="M13,23 L31,5" {...line('#fff', 2)} />
      <circle cx={10} cy={26} r={6} fill="#ffb52e" {...o} />
      <path d="M10,16 L10,18 M1,26 L3,26 M3,19 L5,21 M3,33 L5,31 M10,34 L10,35 M17,33 L15,31" {...line('#ffe9a8', 2)} />
    </>
  ),
  // Mending Light: a green cross with sparks
  lu_heal: (
    <>
      <path d="M13,5 L23,5 L23,13 L31,13 L31,23 L23,23 L23,31 L13,31 L13,23 L5,23 L5,13 L13,13 Z" fill="#34d399" {...o} />
      <path d="M18,9 L18,27 M9,18 L27,18" {...line('#d8ffe8', 3)} />
      <path d="M29,3 L29,9 M26,6 L32,6 M7,27 L7,33 M4,30 L10,30" {...line('#fff3a0', 2)} />
    </>
  ),
  // Pulse of Life: a heart with a heartbeat
  lu_pulse: (
    <>
      <path d="M18,32 Q3,22 3,13 Q4,4 11,5 Q16,6 18,11 Q20,6 25,5 Q32,4 33,13 Q33,22 18,32 Z" fill="#ff6f91" {...o} />
      <path d="M2,19 L11,19 L14,12 L19,26 L23,16 L25,19 L34,19" {...line(INK, 5)} />
      <path d="M2,19 L11,19 L14,12 L19,26 L23,16 L25,19 L34,19" {...line('#fff3a0', 2.4)} />
    </>
  ),
  // Radiant Link: two locked links of light
  lu_link: (
    <>
      <g transform="rotate(-42 18 18)">
        <rect x={1} y={12} width={20} height={12} rx={6} {...line(INK, 7)} />
        <rect x={15} y={12} width={20} height={12} rx={6} {...line(INK, 7)} />
        <rect x={1} y={12} width={20} height={12} rx={6} {...line('#ffc93d', 3.4)} />
        <rect x={15} y={12} width={20} height={12} rx={6} {...line('#fff0a8', 3.4)} />
      </g>
    </>
  ),
  // Sanctuary Nova: a sheltering dome of light over the ground
  lu_nova: (
    <>
      <path d="M18,2 L18,7 M5,7 L9,11 M31,7 L27,11 M1,19 L6,20 M35,19 L30,20" {...line('#ffe27a', 2.6)} />
      <path d="M7,27 Q7,11 18,11 Q29,11 29,27 Z" fill="#ffd86a" {...o} />
      <path d="M18,15 L18,25 M13,19 L23,19" {...line('#fff', 3)} />
      <ellipse cx={18} cy={29} rx={16} ry={5} {...line(INK, 5)} />
      <ellipse cx={18} cy={29} rx={16} ry={5} {...line('#fff3c4', 2.4)} />
    </>
  ),
};

export function SkillIcon({ skillId, slot }: { skillId: string; slot: number }) {
  const id = skillId.toLowerCase();

  if (slot === 6) {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
        <path d="M14,6 L22,6 L21,12 L28,22 C30,27 25,31 18,31 C11,31 6,27 8,22 L15,12 Z" fill="#e11d48" stroke="#120f1c" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M12,23 C12,20 15,18 18,18 C21,18 24,20 24,23 C24,27 21,28 18,28 C15,28 12,27 12,23 Z" fill="#fb7185" />
        <rect x="13" y="4" width="10" height="4" rx="1.5" fill="#d97706" stroke="#120f1c" strokeWidth="2" />
        <circle cx="14" cy="21" r="2.2" fill="#ffe4e6" />
      </svg>
    );
  }
  if (Object.hasOwn(STARTER_ICONS, id)) {
    return (
      <svg viewBox="0 0 36 36" className="h-10 w-10 drop-shadow">
        {STARTER_ICONS[id]}
      </svg>
    );
  }
  if (id.includes('fire') || id.includes('pyro')) {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
        <path d="M18,4 C21,11 29,14 28,23 C27,29 23,32 18,32 C12,32 8,28 8,22 C8,16 14,13 13,8 C16,10 17,12 18,4 Z" fill="#f97316" stroke="#120f1c" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M18,14 C21,18 24,20 23,25 C22,28 20,30 18,30 C15,30 13,27 13,24 C13,20 16,18 18,14 Z" fill="#fde047" />
      </svg>
    );
  }
  if (id.includes('frost') || id.includes('ice')) {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
        <polygon points="18,3 28,18 18,33 8,18" fill="#38bdf8" stroke="#120f1c" strokeWidth="2.4" strokeLinejoin="round" />
        <polygon points="18,7 24,18 18,28 12,18" fill="#bae6fd" />
        <line x1="18" y1="6" x2="18" y2="30" stroke="#ffffff" strokeWidth="2" />
      </svg>
    );
  }
  if (id.includes('heal') || id.includes('mend') || id.includes('life')) {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
        <path d="M14,6 L22,6 L22,14 L30,14 L30,22 L22,22 L22,30 L14,30 L14,22 L6,22 L6,14 L14,14 Z" fill="#34d399" stroke="#120f1c" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M16,9 L20,9 L20,16 L27,16 L27,20 L20,20 L20,27 L16,27 L16,20 L9,20 L9,16 L16,16 Z" fill="#a7f3d0" />
      </svg>
    );
  }
  if (id.includes('shield') || id.includes('taunt') || id.includes('oath') || id.includes('barrier') || id.includes('bulwark')) {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
        <path d="M7,6 L29,6 L28,20 C26,27 18,32 18,32 C18,32 10,27 8,20 Z" fill="#eab308" stroke="#120f1c" strokeWidth="2.4" strokeLinejoin="round" />
        <path d="M11,10 L25,10 L24,19 C23,24 18,27 18,27 C18,27 13,24 12,19 Z" fill="#2563eb" />
        <polygon points="18,12 21,18 18,24 15,18" fill="#7dd3fc" />
      </svg>
    );
  }
  if (id.includes('venom') || id.includes('curse') || id.includes('wither') || id.includes('shadow') || id.includes('veil')) {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
        <path d="M18,5 C25,5 30,11 30,19 C30,27 24,31 18,31 C12,31 6,27 6,19 C6,11 11,5 18,5 Z" fill="#9333ea" stroke="#120f1c" strokeWidth="2.4" />
        <circle cx="13.5" cy="18" r="3" fill="#4ade80" stroke="#120f1c" strokeWidth="1.6" />
        <circle cx="22.5" cy="18" r="3" fill="#4ade80" stroke="#120f1c" strokeWidth="1.6" />
        <path d="M13,25 Q18,22 23,25" stroke="#e9d5ff" strokeWidth="2" fill="none" strokeLinecap="round" />
      </svg>
    );
  }
  if (id.includes('nova') || id.includes('explosion') || id.includes('reaper') || id.includes('reckon') || id.includes('judge')) {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
        <polygon points="18,2 22,12 33,10 25,18 33,26 22,24 18,34 14,24 3,26 11,18 3,10 14,12" fill="#facc15" stroke="#120f1c" strokeWidth="2.2" strokeLinejoin="round" />
        <circle cx="18" cy="18" r="5" fill="#fef08a" stroke="#dc2626" strokeWidth="2" />
      </svg>
    );
  }
  if (id.includes('bolt') || id.includes('ray') || id.includes('lash') || id.includes('pulse') || id.includes('link') || id.includes('drain')) {
    return (
      <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
        <polygon points="21,3 9,20 17,20 15,33 27,16 19,16" fill="#38bdf8" stroke="#120f1c" strokeWidth="2.2" strokeLinejoin="round" />
        <polygon points="19,8 13,18 18,18 17,27 23,17 18,17" fill="#e0f2fe" />
      </svg>
    );
  }
  // Classic Sword / Cleave / Auto-Attack / Execute
  return (
    <svg viewBox="0 0 36 36" className="h-8 w-8 drop-shadow">
      <path d="M27,4 L31,8 L16,23 L12,19 Z" fill="#e2e8f0" stroke="#120f1c" strokeWidth="2.3" strokeLinejoin="round" />
      <path d="M26,7 L15,18" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" />
      <path d="M9,16 L20,27 L17,30 L6,19 Z" fill="#eab308" stroke="#120f1c" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M10,24 L6,28 L8,30 L12,26 Z" fill="#7c2d12" stroke="#120f1c" strokeWidth="2" strokeLinejoin="round" />
      <circle cx="5" cy="30" r="2.2" fill="#facc15" stroke="#120f1c" strokeWidth="1.5" />
    </svg>
  );
}
