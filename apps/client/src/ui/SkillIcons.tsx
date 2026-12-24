// Crisp fantasy vector skill & HUD icons (AQW-style bold inked metallic badges!)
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
