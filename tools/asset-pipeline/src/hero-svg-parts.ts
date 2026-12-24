// Hand-crafted 2x HD Inked-Vector SVG pairs (diffuse + discrete chroma-key ID mask)
// traced closely from docs/concepts/target_hero_vanguard.jpg proportions (~6.0 heads tall,
// 3/4 heroic view facing right, tapered calligraphic #120f1c ink, hard-edged 3-step cel shading).
//
// Articulated 2-bone segments per gear set:
//   arm (upper + elbow cop), forearm (bracer/gauntlet + gloved fist),
//   leg (thigh + thigh guard), shin (knee cop + tapered greave), boot (plated sabaton).
//
// Neutral calibrated diffuse tones for GPU RecolorMaskShader:
//   BASE ~60% (#a0a0ad), SHADE ~35% (#5a5670), DEEP ~24% (#3b374d), SPEC ~94% (#f2f6ff)
// Fixed non-recolorable tones (mask = #000000):
//   INK (#120f1c), STEEL (#c7d0e4), STEEL_SHADE (#6f7996), STEEL_SPEC (#f5f9ff), LEATHER (#493933)
// Mask ID channels (crispEdges + snapped in build-assets.ts, zero bleed):
//   #ff0000=Base | #00ff00=Trim | #0000ff=Acc/Glow | #ffff00=Hair | #ff00ff=Skin | #00ffff=Eyes

export interface PartSpec {
  name: string;
  width: number;  // 2x HD pixels
  height: number; // 2x HD pixels
  attachX: number; // Spine logical offset (+X right)
  attachY: number; // Spine logical offset (+Y up)
  diffuseSvg: string;
  maskSvg: string;
}

export const INK = '#120f1c';
export const BASE = '#a0a0ad';
export const SHADE = '#5b5670';
export const DEEP = '#3b374e';
export const SPEC = '#f2f6ff';
export const DARK = '#2d2838';
export const LEATHER = '#4b372c';
export const LEATHER_SHADE = '#2f211b';
export const STEEL = '#c6cfe3';
export const STEEL_SHADE = '#727c99';
export const STEEL_SPEC = '#f5f8ff';

export const M_BASE = '#ff0000';
export const M_TRIM = '#00ff00';
export const M_ACC = '#0000ff';
export const M_HAIR = '#ffff00';
export const M_SKIN = '#ff00ff';
export const M_EYE = '#00ffff';
export const M_NONE = '#000000';

/** Variable-weight inked vector path helper (outer thick stroke sits cleanly behind fill). */
function inkPath(d: string, fill: string, sw: number, isMask: boolean, maskColor: string): string {
  if (isMask) {
    return `<path d="${d}" fill="${maskColor}"/>`;
  }
  return `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="${sw}" stroke-linejoin="round" stroke-linecap="round" style="paint-order:stroke fill"/>`;
}

function wrap(w: number, h: number, body: string, isMask: boolean): string {
  const sr = isMask ? 'crispEdges' : 'geometricPrecision';
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" shape-rendering="${sr}">${body}</svg>`;
}

function pair(
  name: string,
  width: number,
  height: number,
  attachX: number,
  attachY: number,
  render: (isMask: boolean) => string,
): PartSpec {
  return {
    name,
    width,
    height,
    attachX,
    attachY,
    diffuseSvg: wrap(width, height, render(false), false),
    maskSvg: wrap(width, height, render(true), true),
  };
}

export function buildAllHeroParts(): PartSpec[] {
  const parts: PartSpec[] = [];

  // =========================================================================
  // 1. BIOLOGICAL HEAD, 3/4 ANIME-FANTASY FACE, LAYERED SPIKY HAIR, AURA, PET
  // =========================================================================
  parts.push(
    pair('head_base', 100, 108, 0, 26, (m) => `
      <!-- Strong neck with under-chin cast shadow -->
      ${inkPath('M34,74 L60,74 L58,100 L33,98 Z', SHADE, 6, m, M_SKIN)}
      ${m ? '' : `<path d="M35,76 L58,76 L56,88 L35,84 Z" fill="${DEEP}" opacity="0.55"/>`}
      <!-- Sculpted 3/4 ear tucked left -->
      ${inkPath('M23,46 C12,44 10,64 23,67 C27,67 28,58 27,50 Z', SHADE, 5.5, m, M_SKIN)}
      ${m ? '' : `<path d="M18,52 C15,56 17,62 22,62" fill="none" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>`}
      <!-- 3/4 Heroic Jawline facing right (sharper jaw, subtle cheek plane) -->
      ${inkPath('M22,34 C22,10 78,8 82,36 L81,56 C78,70 67,83 56,87 C45,87 28,74 23,58 Z', BASE, 6.5, m, M_SKIN)}
      ${m ? '' : `
        <!-- Left cheek/jaw core shadow wedge -->
        <path d="M25,46 C26,68 42,84 55,85 C46,75 37,62 34,44 Z" fill="${SHADE}" opacity="0.45"/>
        <!-- Nose bridge & crisp cel shadow -->
        <path d="M68,46 L72,56 L66,59" fill="none" stroke="${INK}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M66,57 L71,57 L66,62 Z" fill="${SHADE}" opacity="0.55"/>
        <!-- Crisp warm specular highlight on right cheek & brow -->
        <path d="M74,30 C79,38 80,48 77,56 C74,47 74,38 71,32 Z" fill="${SPEC}" opacity="0.5"/>
        <path d="M40,81 C46,85 52,86 58,84" fill="none" stroke="${SHADE}" stroke-width="2.2" opacity="0.6"/>
      `}
    `),

    pair('eyes_hero', 76, 40, 12, 27, (m) => `
      <!-- 3/4 Heroic Anime-Fantasy Eyes (rear right eye foreshortened) -->
      ${inkPath('M12,17 L34,19 L32,29 L13,27 Z', '#ffffff', 3.5, m, M_NONE)}
      ${inkPath('M48,19 L65,18 L63,28 L49,29 Z', '#ffffff', 3.5, m, M_NONE)}
      <!-- Irises -->
      <path d="M20,18 L31,19 L29,28 L20,27 Z" fill="${m ? M_EYE : BASE}"/>
      <path d="M54,19 L63,19 L61,28 L54,28 Z" fill="${m ? M_EYE : BASE}"/>
      ${m ? '' : `
        <ellipse cx="26" cy="23" rx="2.6" ry="3.8" fill="${INK}"/>
        <ellipse cx="59" cy="23" rx="2.2" ry="3.5" fill="${INK}"/>
        <circle cx="24" cy="20.5" r="1.8" fill="#ffffff"/>
        <circle cx="57.5" cy="20.5" r="1.6" fill="#ffffff"/>
        <!-- Upper lash weight -->
        <path d="M9,16 Q23,14 36,19" fill="none" stroke="${INK}" stroke-width="4.2" stroke-linecap="round"/>
        <path d="M46,18 Q56,15 67,17" fill="none" stroke="${INK}" stroke-width="4.0" stroke-linecap="round"/>
        <!-- Determined tapered brows -->
        <path d="M8,8 L36,14 L34,17 L9,13 Z" fill="${INK}"/>
        <path d="M46,14 L68,9 L67,13 L48,17 Z" fill="${INK}"/>
      `}
    `),

    pair('mouth_hero', 48, 24, 13, 12, (m) =>
      m
        ? ''
        : `<path d="M12,11 Q24,13 34,9" fill="none" stroke="${INK}" stroke-width="3.2" stroke-linecap="round"/>
           <path d="M18,16 Q23,18 28,15" fill="none" stroke="${SHADE}" stroke-width="2.0" opacity="0.7" stroke-linecap="round"/>`,
    ),

    pair('hair_front_hero', 142, 120, -2, 46, (m) => `
      <!-- Dynamic Spiky Layered Anime-Fantasy Hair matching target_hero_vanguard.jpg -->
      ${inkPath('M12,86 L4,68 L22,64 L8,44 L34,42 L26,20 L54,28 L66,6 L78,24 L106,12 L98,32 L126,28 L112,50 L134,58 L110,68 L118,86 L98,64 L96,48 L78,66 L70,48 L56,64 L48,48 L36,70 L28,58 Z', BASE, 6.8, m, M_HAIR)}
      ${m ? '' : `
        <!-- Deep cel shadow bangs & locks -->
        <path d="M12,86 L4,68 L22,64 L10,45 L38,44 L44,58 L36,70 L28,58 Z" fill="${SHADE}" opacity="0.75"/>
        <path d="M110,68 L118,86 L98,64 L96,48 L112,50 L134,58 Z" fill="${SHADE}" opacity="0.72"/>
        <!-- Glossy anime crescent hair highlight -->
        <path d="M40,28 Q64,18 96,26 L90,34 Q64,28 42,36 Z" fill="${SPEC}" opacity="0.65"/>
        <!-- Crisp interior tuft separation lines -->
        <path d="M54,28 L60,46 M78,24 L76,46 M98,32 L92,48 M34,42 L42,56" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
      `}
    `),

    pair('hair_back_hero', 112, 128, -24, 18, (m) => `
      <!-- Flowing tapered rear hair spikes -->
      ${inkPath('M34,12 L84,16 L96,60 L78,94 L66,76 L50,114 L42,84 L20,104 L22,68 L6,76 L18,38 Z', SHADE, 6.5, m, M_HAIR)}
      ${m ? '' : `
        <path d="M32,18 L54,20 L48,96 L24,96 Z" fill="${DEEP}" opacity="0.6"/>
        <path d="M56,22 L66,76 M36,36 L26,88" stroke="${INK}" stroke-width="2.4" stroke-linecap="round"/>
      `}
    `),

    pair('aura_ring', 240, 82, 0, 0, (m) => `
      <ellipse cx="120" cy="41" rx="108" ry="30" fill="none" stroke="${m ? M_ACC : SPEC}" stroke-width="7" opacity="0.82"/>
      <ellipse cx="120" cy="41" rx="88" ry="22" fill="none" stroke="${m ? M_TRIM : BASE}" stroke-width="3.5" stroke-dasharray="20 12" opacity="0.72"/>
    `),

    pair('pet_wisp', 112, 112, 0, 0, (m) => `
      <!-- Feathered winged luminous sprite companion -->
      ${inkPath('M52,58 L10,22 C6,38 14,56 32,64 L22,74 L48,70 Z', SPEC, 5, m, M_TRIM)}
      ${inkPath('M60,58 L102,22 C106,38 98,56 80,64 L90,74 L64,70 Z', SPEC, 5, m, M_TRIM)}
      ${inkPath('M56,30 C74,30 82,46 80,64 C78,80 68,90 56,90 C44,90 34,80 32,64 C30,46 38,30 56,30 Z', BASE, 5.5, m, M_ACC)}
      ${inkPath('M56,8 L65,24 L56,34 L47,24 Z', SPEC, 4.5, m, M_TRIM)}
      ${m ? '' : `
        <path d="M36,54 C36,38 48,34 56,36 C46,42 42,54 44,72 Z" fill="${SPEC}" opacity="0.65"/>
        <ellipse cx="48" cy="58" rx="4" ry="5.5" fill="${INK}"/>
        <ellipse cx="64" cy="58" rx="4" ry="5.5" fill="${INK}"/>
        <circle cx="47" cy="55.5" r="1.8" fill="#ffffff"/>
        <circle cx="63" cy="55.5" r="1.8" fill="#ffffff"/>
      `}
    `),
  );

  // =========================================================================
  // 2. SET 1 — VANGUARD BROADPLATE (traced from target_hero_vanguard.jpg!)
  // =========================================================================
  parts.push(
    pair('torso_vanguard', 136, 134, 2, 26, (m) => `
      <!-- Dark ribbed under-armor waist core -->
      ${inkPath('M34,82 L102,82 L94,126 L42,126 Z', DARK, 5.5, m, M_NONE)}
      ${m ? '' : `<path d="M40,94 L96,94 M42,106 L94,106 M44,118 L92,118" stroke="${INK}" stroke-width="2.5"/>`}
      <!-- Tapered V-shape beveled cuirass -->
      ${inkPath('M12,24 L42,8 L96,8 L124,26 L104,96 L68,112 L34,94 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `
        <path d="M14,26 L56,22 L54,104 L34,94 Z" fill="${SHADE}" opacity="0.72"/>
        <path d="M74,16 L116,28 L104,64 L74,56 Z" fill="${SPEC}" opacity="0.45"/>
        <!-- Sharp chest bevel crease -->
        <path d="M22,48 L68,66 L114,48 M34,74 L68,90 L102,74" fill="none" stroke="${INK}" stroke-width="2.6" stroke-linejoin="round"/>
      `}
      <!-- Gold gorget collar & chevron trim plates -->
      ${inkPath('M34,12 L68,32 L102,12 L108,24 L68,46 L28,24 Z', BASE, 5, m, M_TRIM)}
      ${inkPath('M26,56 L68,72 L110,56 L106,68 L68,84 L30,68 Z', BASE, 4.5, m, M_TRIM)}
      <!-- Winged diamond cyan chest core -->
      ${inkPath('M38,44 L56,38 L68,24 L80,38 L98,44 L80,52 L68,66 L56,52 Z', BASE, 4.5, m, M_TRIM)}
      ${inkPath('M68,28 L80,45 L68,62 L56,45 Z', SPEC, 4.5, m, M_ACC)}
      ${m ? '' : `<polygon points="68,33 74,44 68,48 62,44" fill="#ffffff" opacity="0.88"/>`}
    `),

    pair('belt_vanguard', 136, 114, 2, -16, (m) => `
      <!-- Leather belt & angled fauld tassets -->
      ${inkPath('M14,10 L122,10 L118,30 L18,30 Z', LEATHER, 5.5, m, M_NONE)}
      ${m ? '' : `<path d="M18,22 L118,22 L118,30 L18,30 Z" fill="${LEATHER_SHADE}"/>`}
      <!-- Side armored waist tassets -->
      ${inkPath('M12,28 L46,30 L42,84 L8,74 Z', BASE, 5.5, m, M_BASE)}
      ${inkPath('M12,28 L46,30 L44,40 L10,38 Z M10,64 L43,72 L42,84 L8,74 Z', BASE, 4, m, M_TRIM)}
      ${inkPath('M90,30 L124,28 L128,74 L94,84 Z', BASE, 5.5, m, M_BASE)}
      ${inkPath('M90,30 L124,28 L126,38 L92,40 Z M93,72 L126,64 L128,74 L94,84 Z', BASE, 4, m, M_TRIM)}
      <!-- Center pointed royal knight tabard -->
      ${inkPath('M44,28 L92,28 L86,92 L68,108 L50,92 Z', BASE, 6, m, M_BASE)}
      ${m ? '' : `<path d="M46,30 L66,30 L66,104 L50,92 Z" fill="${SHADE}" opacity="0.65"/>`}
      ${inkPath('M52,32 L84,32 L79,86 L68,96 L57,86 Z', 'none', 0, m, M_NONE)}
      <path d="M52,32 L84,32 L79,86 L68,96 L57,86 Z" fill="none" stroke="${m ? M_TRIM : SPEC}" stroke-width="5" stroke-linejoin="round"/>
      <!-- Hexagonal beveled gold buckle -->
      ${inkPath('M52,8 L84,8 L90,20 L84,32 L52,32 L46,20 Z', BASE, 5, m, M_TRIM)}
      ${m ? '' : `<polygon points="56,12 80,12 84,20 56,20" fill="${SPEC}" opacity="0.55"/>`}
    `),

    pair('shoulder_vanguard', 102, 86, -2, 8, (m) => `
      <!-- Layered curved multi-plate heroic pauldron -->
      ${inkPath('M8,64 C6,18 40,4 82,14 C96,26 96,54 80,72 L18,74 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `
        <path d="M10,60 C10,24 38,10 68,16 C44,22 28,40 28,68 Z" fill="${SHADE}" opacity="0.72"/>
        <path d="M44,12 C62,14 78,22 86,34 C68,28 52,26 36,30 Z" fill="${SPEC}" opacity="0.65"/>
        <path d="M14,44 Q52,32 90,46" fill="none" stroke="${INK}" stroke-width="3"/>
      `}
      <!-- Gold curved outer rim & corner star crest -->
      ${inkPath('M12,56 Q52,44 88,58 L82,72 L18,74 Z', BASE, 5, m, M_TRIM)}
      ${inkPath('M42,8 L56,12 L52,30 L34,26 Z', BASE, 4.5, m, M_TRIM)}
      ${inkPath('M62,38 L72,46 L62,54 L52,46 Z', SPEC, 4, m, M_ACC)}
    `),

    // Articulated 2-bone upper arm
    pair('arm_vanguard', 56, 72, 0, -14, (m) => `
      ${inkPath('M12,6 L44,6 L46,54 L10,54 Z', DARK, 5.5, m, M_NONE)}
      ${inkPath('M10,16 L46,16 L44,44 L12,44 Z', BASE, 5.5, m, M_BASE)}
      ${inkPath('M10,36 L46,36 L44,48 L12,48 Z', BASE, 4.5, m, M_TRIM)}
      <!-- Elbow guard -->
      ${inkPath('M8,46 L48,46 L42,64 L28,68 L14,64 Z', BASE, 5, m, M_TRIM)}
      ${m ? '' : `<path d="M12,18 L24,18 L22,42 L12,42 Z" fill="${SHADE}" opacity="0.65"/>`}
    `),

    // Articulated 2-bone armored forearm + gauntleted fist
    pair('forearm_vanguard', 56, 74, 2, -14, (m) => `
      <!-- Sculpted flared vambrace cuff -->
      ${inkPath('M8,6 L48,6 L44,50 L12,50 Z', BASE, 5.5, m, M_BASE)}
      ${inkPath('M6,6 L50,6 L48,18 L8,18 Z', BASE, 4.5, m, M_TRIM)}
      ${m ? '' : `
        <path d="M10,18 L26,18 L24,48 L12,48 Z" fill="${SHADE}" opacity="0.7"/>
        <path d="M32,20 L44,20 L42,40 L32,40 Z" fill="${SPEC}" opacity="0.5"/>
        <path d="M22,22 L38,34 L22,46" fill="none" stroke="${INK}" stroke-width="2.4"/>
      `}
      <!-- Armored gloved fist -->
      ${inkPath('M12,46 L44,46 L46,62 C44,68 34,70 28,70 C18,70 12,66 10,60 Z', DARK, 5, m, M_NONE)}
      ${inkPath('M12,48 L44,48 L42,56 L14,56 Z', BASE, 3.8, m, M_TRIM)}
    `),

    // Articulated 2-bone upper thigh
    pair('leg_vanguard', 62, 86, 0, -18, (m) => `
      ${inkPath('M12,6 L50,6 L46,74 L14,74 Z', DARK, 5.8, m, M_NONE)}
      <!-- Angled thigh armor plate -->
      ${inkPath('M10,16 L52,12 L48,66 L12,62 Z', BASE, 5.5, m, M_BASE)}
      ${inkPath('M12,54 L48,58 L46,68 L14,64 Z', BASE, 4.2, m, M_TRIM)}
      ${m ? '' : `
        <path d="M12,16 L28,16 L26,62 L14,60 Z" fill="${SHADE}" opacity="0.7"/>
        <path d="M36,16 L48,14 L46,50 L36,48 Z" fill="${SPEC}" opacity="0.52"/>
      `}
    `),

    // Articulated 2-bone knee cop + tall tapered greave
    pair('shin_vanguard', 64, 84, 2, -16, (m) => `
      <!-- Tapered armored greave -->
      ${inkPath('M14,18 L50,18 L54,74 L12,74 Z', BASE, 5.8, m, M_BASE)}
      ${m ? '' : `
        <path d="M14,20 L30,20 L28,72 L14,72 Z" fill="${SHADE}" opacity="0.72"/>
        <path d="M36,24 L46,24 L48,68 L38,68 Z" fill="${SPEC}" opacity="0.56"/>
        <path d="M34,20 L36,72" stroke="${INK}" stroke-width="2.5"/>
      `}
      <!-- Flared gold-trimmed knee cop -->
      ${inkPath('M10,10 L32,2 L54,10 L50,34 L32,42 L14,34 Z', BASE, 5.5, m, M_BASE)}
      ${inkPath('M14,10 L32,4 L50,10 L46,18 L32,12 L18,18 Z', BASE, 4.2, m, M_TRIM)}
      ${inkPath('M12,62 L54,62 L56,74 L10,74 Z', BASE, 4.2, m, M_TRIM)}
    `),

    pair('boot_vanguard', 82, 48, 12, -2, (m) => `
      <!-- Heavy 3/4 plated fantasy sabaton facing right -->
      ${inkPath('M10,10 L46,10 L74,26 C78,32 76,40 68,42 L10,42 C6,34 6,20 10,10 Z', BASE, 5.8, m, M_BASE)}
      ${m ? '' : `
        <path d="M10,12 L34,12 L34,40 L10,40 Z" fill="${SHADE}" opacity="0.75"/>
        <path d="M40,14 L68,28 L66,34 L40,24 Z" fill="${SPEC}" opacity="0.52"/>
        <path d="M32,18 L52,40 M46,20 L62,40" stroke="${INK}" stroke-width="2.4"/>
      `}
      ${inkPath('M10,8 L48,8 L48,18 L10,18 Z', BASE, 4.2, m, M_TRIM)}
      ${inkPath('M8,36 L74,36 L72,42 L8,42 Z', DARK, 4, m, M_NONE)}
    `),

    pair('helm_vanguard', 152, 152, -4, 34, (m) => `
      <!-- Sweeping heroic knight plume -->
      ${inkPath('M68,26 C34,-2 -2,22 8,70 C24,52 44,44 74,52 Z', BASE, 6.2, m, M_BASE)}
      ${m ? '' : `<path d="M12,66 C6,36 26,18 52,18 C36,30 28,44 26,58 Z" fill="${SHADE}" opacity="0.7"/>`}
      <!-- Sculpted visored 3/4 greathelm -->
      ${inkPath('M38,44 C38,16 114,16 120,48 L124,104 C118,128 96,138 78,138 C56,138 40,124 38,100 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `
        <path d="M40,48 L66,44 L64,128 L42,112 Z" fill="${SHADE}" opacity="0.72"/>
        <path d="M90,32 C108,38 116,56 118,86 L104,86 C102,60 98,46 86,36 Z" fill="${SPEC}" opacity="0.62"/>
      `}
      <!-- Gold keel crest & horned cheek trims -->
      ${inkPath('M74,20 L92,24 L94,132 L76,134 Z', BASE, 5, m, M_TRIM)}
      ${inkPath('M52,72 L122,68 L120,88 L52,90 Z', DARK, 5, m, M_NONE)}
      ${inkPath('M66,76 L112,74 L110,83 L66,84 Z', SPEC, 3, m, M_ACC)}
    `),

    pair('cape_vanguard', 218, 260, -48, -48, (m) => `
      <!-- Dramatic sweeping tattered crimson-and-gold cape flowing left behind hero -->
      ${inkPath('M152,10 L204,16 L186,134 L154,198 L138,184 L116,222 L94,194 L72,226 L60,204 L28,242 L10,192 L58,108 L108,42 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `
        <!-- Deep interior dark cape lining folds -->
        <path d="M126,38 L10,192 L28,242 L60,204 L72,226 L124,132 Z" fill="${DEEP}" opacity="0.72"/>
        <path d="M138,48 L88,184 L116,222 L150,148 Z" fill="${SHADE}" opacity="0.62"/>
        <path d="M168,26 L196,26 L180,126 L154,126 Z" fill="${SPEC}" opacity="0.35"/>
        <path d="M148,54 L66,188 M168,66 L124,186" stroke="${INK}" stroke-width="3" stroke-linecap="round"/>
      `}
      <!-- Ornate gold embroidered hem border -->
      ${inkPath('M16,186 L34,230 L60,194 L74,214 L96,184 L118,210 L140,174 L154,188 L178,128 L166,130 L148,174 L134,162 L114,196 L94,170 L72,200 L58,182 L32,216 Z', BASE, 3.8, m, M_TRIM)}
    `),

    pair('weapon_vanguard', 102, 336, 0, 88, (m) => `
      <!-- Massive Heroic Sunforged Runed Claymore (tip at top, hilt at bottom) -->
      ${inkPath('M51,8 L72,56 L66,232 L36,232 L30,56 Z', STEEL, 6.8, m, M_NONE)}
      ${m ? '' : `
        <!-- Sharp beveled blade light/shadow split -->
        <path d="M51,14 L68,56 L63,228 L51,228 Z" fill="${STEEL_SPEC}" opacity="0.78"/>
        <path d="M51,14 L34,56 L39,228 L51,228 Z" fill="${STEEL_SHADE}" opacity="0.6"/>
        <line x1="51" y1="16" x2="51" y2="228" stroke="${INK}" stroke-width="2.5"/>
      `}
      <!-- Glowing cyan fuller & runes -->
      ${inkPath('M51,48 L56,196 L51,208 L46,196 Z', SPEC, 2.5, m, M_ACC)}
      ${m ? '' : `<path d="M48,76 L54,82 M47,104 L55,98 M47,132 L54,138 M47,160 L54,154" stroke="#ffffff" stroke-width="2.5" stroke-linecap="round"/>`}
      <!-- Winged beveled gold crossguard -->
      ${inkPath('M8,218 L34,228 L68,228 L94,218 L84,252 L64,248 L51,260 L38,248 L18,252 Z', BASE, 6, m, M_TRIM)}
      ${inkPath('M51,226 L61,238 L51,250 L41,238 Z', SPEC, 4, m, M_ACC)}
      <!-- Wrapped leather grip & faceted pommel -->
      ${inkPath('M43,252 L59,252 L58,300 L44,300 Z', LEATHER, 5.5, m, M_NONE)}
      ${m ? '' : `<path d="M43,262 L59,268 M43,276 L59,282 M43,290 L59,296" stroke="${INK}" stroke-width="2.8"/>`}
      ${inkPath('M51,296 L64,310 L51,326 L38,310 Z', BASE, 5.5, m, M_TRIM)}
      ${inkPath('M51,304 L56,310 L51,316 L46,310 Z', SPEC, 3, m, M_ACC)}
    `),

    pair('offhand_vanguard_shield', 112, 146, 12, -16, (m) => `
      <!-- Angled 3/4 Knight Heater Shield (clean rear strap free of clipping!) -->
      ${inkPath('M12,18 L96,12 L94,88 C86,118 54,138 54,138 C54,138 22,118 14,88 Z', BASE, 6.8, m, M_TRIM)}
      ${inkPath('M24,28 L84,24 L82,84 C76,108 54,124 54,124 C54,124 32,108 26,84 Z', BASE, 5, m, M_BASE)}
      ${m ? '' : `
        <path d="M26,30 L54,26 L54,122 C36,110 28,92 26,84 Z" fill="${SHADE}" opacity="0.65"/>
        <path d="M58,28 L82,26 L80,76 L58,72 Z" fill="${SPEC}" opacity="0.45"/>
      `}
      ${inkPath('M54,42 L68,66 L54,94 L40,66 Z', SPEC, 4.5, m, M_ACC)}
    `),
  );

  // =========================================================================
  // 3. SET 2 — ASTRAL ARCHMAGE REGALIA (3/4 Heroic Spellcaster)
  // =========================================================================
  parts.push(
    pair('torso_arcanist', 140, 140, 2, 26, (m) => `
      ${inkPath('M16,24 L42,6 L70,22 L98,6 L124,24 L106,122 L70,130 L34,122 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `
        <path d="M20,26 L60,24 L56,122 L34,118 Z" fill="${SHADE}" opacity="0.7"/>
        <path d="M80,24 L116,28 L104,76 L80,72 Z" fill="${SPEC}" opacity="0.45"/>
      `}
      <!-- Gold rune stole sash -->
      ${inkPath('M44,18 L60,18 L64,124 L46,122 Z', BASE, 4.5, m, M_TRIM)}
      ${inkPath('M80,18 L96,18 L94,122 L76,124 Z', BASE, 4.5, m, M_TRIM)}
      ${inkPath('M70,38 L86,58 L70,78 L54,58 Z', SPEC, 4.5, m, M_ACC)}
      ${m ? '' : `<circle cx="70" cy="54" r="5" fill="#ffffff" opacity="0.88"/>`}
    `),

    pair('belt_arcanist', 152, 134, 2, -22, (m) => `
      <!-- Sweeping asymmetric split archmage coat tail -->
      ${inkPath('M26,10 L126,10 L146,114 L104,98 L82,126 L58,100 L10,118 Z', BASE, 6.5, m, M_BASE)}
      ${m ? '' : `<path d="M26,12 L68,12 L56,98 L12,114 Z" fill="${SHADE}" opacity="0.68"/>`}
      <path d="M16,106 L58,90 L82,114 L104,88 L140,104" fill="none" stroke="${m ? M_TRIM : SPEC}" stroke-width="6.5" stroke-linejoin="round"/>
      ${inkPath('M26,8 L126,8 L122,28 L30,28 Z', BASE, 5, m, M_TRIM)}
      ${inkPath('M76,6 L90,20 L76,34 L62,20 Z', SPEC, 4.5, m, M_ACC)}
    `),

    pair('shoulder_arcanist', 102, 86, -2, 8, (m) => `
      ${inkPath('M8,62 L24,18 L66,6 L94,28 L80,70 L18,70 Z', BASE, 6.5, m, M_BASE)}
      ${inkPath('M24,18 L66,6 L94,28 L86,40 L60,22 L28,32 Z', BASE, 4.8, m, M_TRIM)}
      ${inkPath('M52,38 L66,50 L52,62 L38,50 Z', SPEC, 4.2, m, M_ACC)}
    `),

    pair('arm_arcanist', 58, 72, 0, -14, (m) => `
      ${inkPath('M12,6 L46,6 L50,58 L8,58 Z', BASE, 5.5, m, M_BASE)}
      ${inkPath('M8,46 L50,46 L48,58 L10,58 Z', BASE, 4.2, m, M_TRIM)}
      ${m ? '' : `<path d="M12,8 L26,8 L24,54 L10,54 Z" fill="${SHADE}" opacity="0.68"/>`}
    `),

    pair('forearm_arcanist', 60, 74, 2, -14, (m) => `
      ${inkPath('M6,6 L54,6 L50,50 L10,50 Z', BASE, 5.5, m, M_BASE)}
      ${inkPath('M8,36 L52,36 L48,50 L12,50 Z', BASE, 4.5, m, M_TRIM)}
      ${inkPath('M16,48 L44,48 L44,64 C40,70 20,70 16,64 Z', BASE, 4.8, m, M_SKIN)}
    `),

    pair('leg_arcanist', 58, 86, 0, -18, (m) => `
      ${inkPath('M12,6 L46,6 L44,76 L14,76 Z', SHADE, 5.5, m, M_BASE)}
      ${m ? '' : `<path d="M14,8 L26,8 L24,74 L14,74 Z" fill="${DEEP}" opacity="0.6"/>`}
    `),

    pair('shin_arcanist', 60, 84, 2, -16, (m) => `
      ${inkPath('M14,8 L46,8 L48,74 L12,74 Z', SHADE, 5.5, m, M_BASE)}
      ${inkPath('M10,12 L50,12 L48,26 L12,26 Z', BASE, 4.5, m, M_TRIM)}
    `),

    pair('boot_arcanist', 82, 48, 12, -2, (m) => `
      ${inkPath('M10,10 L44,10 L76,30 L72,42 L10,42 Z', BASE, 5.5, m, M_BASE)}
      ${inkPath('M10,8 L46,8 L46,18 L10,18 Z', BASE, 4.2, m, M_TRIM)}
    `),

    pair('helm_arcanist', 216, 174, -6, 56, (m) => `
      <!-- Classic sweeping curved Archmage hat -->
      ${inkPath('M14,132 C38,108 176,108 202,132 C178,158 38,158 14,132 Z', SHADE, 6.5, m, M_BASE)}
      ${inkPath('M46,128 C58,76 74,28 128,8 C114,34 116,52 168,128 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `<path d="M90,34 C112,20 120,16 126,12 C110,40 116,58 152,120 L110,120 Z" fill="${SPEC}" opacity="0.48"/>`}
      ${inkPath('M52,106 Q108,120 164,106 L170,126 Q108,140 46,126 Z', BASE, 5, m, M_TRIM)}
      ${inkPath('M108,98 L122,116 L108,134 L94,116 Z', SPEC, 4.5, m, M_ACC)}
    `),

    pair('cape_arcanist', 210, 260, -44, -48, (m) => `
      ${inkPath('M148,10 L200,14 L182,172 L144,228 L108,196 L64,236 L14,186 L62,88 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `<path d="M62,88 L14,186 L64,236 L102,94 Z" fill="${DEEP}" opacity="0.65"/>`}
      <circle cx="112" cy="130" r="24" fill="none" stroke="${m ? M_ACC : SPEC}" stroke-width="5.5"/>
      <path d="M22,182 L64,226 L108,186 L144,218 L174,168" fill="none" stroke="${m ? M_TRIM : SPEC}" stroke-width="6"/>
    `),

    pair('weapon_arcanist', 132, 344, 0, 88, (m) => `
      <!-- Ornate crescent moon Astral Staff cradling floating crystal -->
      ${inkPath('M59,98 L73,98 L72,326 L60,326 Z', LEATHER, 5.8, m, M_NONE)}
      ${inkPath('M66,12 C18,14 6,78 46,106 C30,78 40,40 74,38 C100,40 108,66 92,88 C122,68 112,12 66,12 Z', BASE, 6.5, m, M_TRIM)}
      ${inkPath('M66,44 L86,70 L66,96 L46,70 Z', SPEC, 5, m, M_ACC)}
      ${m ? '' : `<polygon points="66,50 76,68 66,76 56,68" fill="#ffffff" opacity="0.9"/>`}
      ${inkPath('M46,94 L86,94 L82,110 L50,110 Z', BASE, 4.8, m, M_TRIM)}
      ${inkPath('M66,320 L78,334 L66,342 L54,334 Z', BASE, 4.5, m, M_TRIM)}
    `),

    pair('offhand_arcanist_tome', 96, 114, 12, -16, (m) => `
      ${inkPath('M14,14 L82,10 L86,98 L18,104 Z', BASE, 6, m, M_BASE)}
      <path d="M26,24 L74,22 L76,88 L28,92 Z" fill="none" stroke="${m ? M_TRIM : SPEC}" stroke-width="5"/>
      ${inkPath('M50,36 L64,56 L50,76 L36,56 Z', SPEC, 4, m, M_ACC)}
    `),
  );

  // =========================================================================
  // 4. SET 3 — DREADLORD CHAMPION (traced from target_monsters.jpg dark plate!)
  // =========================================================================
  parts.push(
    pair('torso_dreadlord', 148, 138, 2, 26, (m) => `
      ${inkPath('M14,22 L46,6 L74,22 L102,6 L134,22 L110,118 L74,132 L38,118 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `
        <path d="M16,24 L62,22 L56,118 L38,118 Z" fill="${DEEP}" opacity="0.72"/>
        <path d="M84,22 L124,24 L112,72 L84,68 Z" fill="${SPEC}" opacity="0.48"/>
      `}
      ${inkPath('M34,42 L74,60 L114,42 L108,58 L74,76 L40,58 Z', BASE, 4.8, m, M_TRIM)}
      ${inkPath('M42,78 L74,94 L106,78 L100,92 L74,108 L48,92 Z', BASE, 4.5, m, M_TRIM)}
      ${inkPath('M74,26 L92,50 L74,74 L56,50 Z', SPEC, 4.8, m, M_ACC)}
    `),

    pair('belt_dreadlord', 144, 122, 2, -18, (m) => `
      ${inkPath('M14,10 L130,10 L118,34 L26,34 Z', BASE, 5.8, m, M_TRIM)}
      ${inkPath('M30,32 L114,32 L134,96 L96,86 L72,116 L48,86 L10,96 Z', BASE, 6, m, M_BASE)}
      ${m ? '' : `<path d="M30,34 L66,34 L54,88 L12,94 Z" fill="${DEEP}" opacity="0.65"/>`}
      ${inkPath('M72,10 L86,24 L72,38 L58,24 Z', SPEC, 4.5, m, M_ACC)}
    `),

    pair('shoulder_dreadlord', 120, 102, -2, 10, (m) => `
      <!-- Spiked obsidian dragon-wing pauldron -->
      ${inkPath('M8,70 L20,24 L56,4 L54,28 L108,16 L96,78 L16,78 Z', BASE, 6.8, m, M_BASE)}
      ${inkPath('M20,24 L56,4 L54,28 L34,40 Z M54,28 L108,16 L98,38 L58,42 Z', BASE, 4.8, m, M_TRIM)}
      ${inkPath('M56,44 L72,56 L56,68 L40,56 Z', SPEC, 4.2, m, M_ACC)}
    `),

    pair('arm_dreadlord', 58, 72, 0, -14, (m) => `
      ${inkPath('M10,8 L48,8 L46,56 L12,56 Z', BASE, 5.5, m, M_BASE)}
      ${inkPath('M8,44 L52,44 L44,68 L28,60 L12,68 Z', BASE, 4.8, m, M_TRIM)}
    `),

    pair('forearm_dreadlord', 60, 76, 2, -14, (m) => `
      ${inkPath('M8,6 L54,6 L48,52 L12,52 Z', BASE, 5.8, m, M_BASE)}
      ${inkPath('M4,12 L24,6 L52,18 L48,30 L10,26 Z', BASE, 4.5, m, M_TRIM)}
      ${inkPath('M12,48 L48,48 L50,66 L36,72 L24,66 L10,70 Z', DARK, 5, m, M_NONE)}
      ${inkPath('M28,28 L38,38 L28,48 L18,38 Z', SPEC, 3.5, m, M_ACC)}
    `),

    pair('leg_dreadlord', 64, 86, 0, -18, (m) => `
      ${inkPath('M10,8 L52,8 L48,72 L12,72 Z', BASE, 5.8, m, M_BASE)}
      ${inkPath('M10,54 L52,58 L46,72 L12,68 Z', BASE, 4.5, m, M_TRIM)}
    `),

    pair('shin_dreadlord', 66, 86, 2, -16, (m) => `
      ${inkPath('M14,18 L52,18 L56,76 L10,76 Z', BASE, 6, m, M_BASE)}
      ${inkPath('M6,10 L32,-2 L58,10 L50,38 L32,46 L14,38 Z', BASE, 5.5, m, M_TRIM)}
      ${inkPath('M32,12 L42,24 L32,36 L22,24 Z', SPEC, 3.5, m, M_ACC)}
    `),

    pair('boot_dreadlord', 86, 50, 12, -2, (m) => `
      ${inkPath('M8,10 L46,8 L80,30 L76,44 L8,44 Z', BASE, 5.8, m, M_BASE)}
      ${inkPath('M8,8 L48,8 L52,20 L10,20 Z', BASE, 4.5, m, M_TRIM)}
    `),

    pair('helm_dreadlord', 200, 182, -2, 38, (m) => `
      <!-- Sweeping curved obsidian crown horns -->
      ${inkPath('M54,66 C12,40 4,6 34,6 C28,28 46,44 74,54 Z', BASE, 6.2, m, M_TRIM)}
      ${inkPath('M146,66 C188,40 196,6 166,6 C172,28 154,44 126,54 Z', BASE, 6.2, m, M_TRIM)}
      <!-- Spiked sovereign helm -->
      ${inkPath('M50,58 L76,22 L100,44 L124,22 L150,58 L148,134 C138,158 118,168 100,168 C82,168 62,158 52,134 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `<path d="M106,46 L144,64 L142,122 L116,122 Z" fill="${SPEC}" opacity="0.45"/>`}
      ${inkPath('M62,92 L138,88 L134,116 L66,116 Z', DARK, 5, m, M_NONE)}
      ${inkPath('M74,98 L98,106 L74,110 Z M126,98 L102,106 L126,110 Z', SPEC, 3, m, M_ACC)}
    `),

    pair('cape_dreadlord', 320, 260, -14, -4, (m) => `
      <!-- Sweeping Sovereign Tattered Dragon Wings (target_monsters.jpg silhouette!) -->
      ${inkPath('M156,120 L52,10 L8,118 C48,114 74,136 86,188 C108,154 134,154 156,170 Z', BASE, 6.8, m, M_BASE)}
      ${inkPath('M164,120 L268,10 L312,118 C272,114 246,136 234,188 C212,154 186,154 164,170 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `<path d="M156,120 L52,10 L8,118 L86,188 Z" fill="${DEEP}" opacity="0.5"/>`}
      <path d="M156,120 L52,10 M112,74 L86,182 M164,120 L268,10 M208,74 L234,182" fill="none" stroke="${m ? M_TRIM : SPEC}" stroke-width="9" stroke-linecap="round"/>
      ${inkPath('M82,92 L96,112 L82,132 L68,112 Z', SPEC, 4, m, M_ACC)}
      ${inkPath('M238,92 L252,112 L238,132 L224,112 Z', SPEC, 4, m, M_ACC)}
    `),

    pair('weapon_dreadlord', 136, 356, 0, 92, (m) => `
      <!-- Jagged Fracture Soulreaver Greatblade -->
      ${inkPath('M68,10 L108,68 L84,96 L108,136 L86,168 L98,244 L38,244 L50,168 L28,136 L52,96 L28,68 Z', BASE, 6.8, m, M_BASE)}
      ${m ? '' : `<path d="M68,16 L100,68 L78,96 L100,136 L82,240 L68,240 Z" fill="${SPEC}" opacity="0.58"/>`}
      ${inkPath('M68,34 L80,98 L68,154 L78,228 L68,236 L58,228 L68,154 L56,98 Z', SPEC, 3, m, M_ACC)}
      ${inkPath('M8,222 L44,238 L92,238 L128,222 L108,268 L28,268 Z', BASE, 6.2, m, M_TRIM)}
      ${inkPath('M68,236 L82,250 L68,264 L54,250 Z', SPEC, 4, m, M_ACC)}
      ${inkPath('M58,268 L78,268 L76,318 L60,318 Z', DARK, 5.5, m, M_NONE)}
      ${inkPath('M68,312 L86,330 L68,348 L50,330 Z', BASE, 5.5, m, M_TRIM)}
    `),

    pair('offhand_dreadlord_buckler', 100, 124, 12, -16, (m) => `
      <!-- Spiked obsidian dragon buckler (fills missing Dreadlord offhand slot!) -->
      ${inkPath('M50,6 L88,26 L94,76 L50,118 L6,76 L12,26 Z', BASE, 6.5, m, M_TRIM)}
      ${inkPath('M50,20 L76,36 L80,72 L50,104 L20,72 L24,36 Z', BASE, 5, m, M_BASE)}
      ${inkPath('M50,40 L64,62 L50,84 L36,62 Z', SPEC, 4, m, M_ACC)}
    `),
  );

  return parts;
}
