// Hand-crafted 5-Layer 2x HD Inked-Vector Parallax for `citadel-hub` (Hearthspire Plaza — Square).
// Traced closely from docs/concepts/target_hub_square.jpg:
//   - L0 sky: sunlit azure gradient + billowing outline-free cumulus clouds + golden sun glow
//   - L1 far: hazy rolling hills + distant white-and-cobalt royal castle keep (no dark outlines!)
//   - L2 mid: cozy left half-timbered tavern inn (barrels, lantern, smoke, amber windows),
//             center tiered stone knight fountain (cascading turquoise water, heraldic banners,
//             organic layered oak trees, benches), right stone blacksmith forge (blazing hearth,
//             anvil on wood stump, weapon rack, stone steps), side rune stone exit archways!
//   - L3 ground: stone terrace curb apron + TRUE perspective-foreshortened cobblestone plaza
//   - L4 fg: diagonal golden sunbeams + subtle extreme-corner oak foliage (zero walkmesh blockage)

export interface ParallaxLayerSvg {
  filename: string;
  alias: string;
  width: number;
  height: number;
  opaque: boolean;
  svg: string;
}

const INK = '#241b16';
const SOFT_INK = '#3a2f2a';

/** Generates an organic multi-lobe leafy oak tree crown with warm sunlit top & cool shaded base. */
function oakTree(cx: number, cy: number, s: number, trunkH: number): string {
  const tw = 30 * s;
  const trunkTop = cy + 25 * s;
  return `
    <g>
      <path d="M${cx - tw * 0.6},${trunkTop + trunkH} C${cx - tw * 0.45},${trunkTop + trunkH * 0.5} ${cx - tw * 0.4},${trunkTop + 20} ${cx - tw * 0.35},${trunkTop} L${cx + tw * 0.35},${trunkTop} C${cx + tw * 0.4},${trunkTop + 20} ${cx + tw * 0.48},${trunkTop + trunkH * 0.5} ${cx + tw * 0.65},${trunkTop + trunkH} Z"
        fill="#5b412c" stroke="${SOFT_INK}" stroke-width="2.6"/>
      <path d="M${cx - tw * 0.42},${trunkTop} L${cx + tw * 0.05},${trunkTop} L${cx + tw * 0.02},${trunkTop + trunkH} L${cx - tw * 0.55},${trunkTop + trunkH} Z" fill="#432f20" opacity="0.55"/>
      <!-- Deep shadow underside foliage cluster -->
      <path d="M${cx - 96 * s},${cy + 26 * s} C${cx - 118 * s},${cy - 8 * s} ${cx - 88 * s},${cy - 68 * s} ${cx - 32 * s},${cy - 78 * s} C${cx + 4 * s},${cy - 108 * s} ${cx + 76 * s},${cy - 90 * s} ${cx + 96 * s},${cy - 44 * s} C${cx + 124 * s},${cy - 10 * s} ${cx + 106 * s},${cy + 42 * s} ${cx + 58 * s},${cy + 48 * s} C${cx + 22 * s},${cy + 62 * s} ${cx - 64 * s},${cy + 58 * s} ${cx - 96 * s},${cy + 26 * s} Z"
        fill="#4f7438" stroke="${SOFT_INK}" stroke-width="2.8" stroke-linejoin="round"/>
      <!-- Mid green leaf body -->
      <path d="M${cx - 82 * s},${cy + 8 * s} C${cx - 96 * s},${cy - 30 * s} ${cx - 58 * s},${cy - 76 * s} ${cx - 10 * s},${cy - 78 * s} C${cx + 24 * s},${cy - 96 * s} ${cx + 78 * s},${cy - 72 * s} ${cx + 84 * s},${cy - 28 * s} C${cx + 96 * s},${cy + 2 * s} ${cx + 68 * s},${cy + 26 * s} ${cx + 30 * s},${cy + 20 * s} C${cx - 8 * s},${cy + 34 * s} ${cx - 56 * s},${cy + 26 * s} ${cx - 82 * s},${cy + 8 * s} Z"
        fill="#6f9c45"/>
      <!-- Warm sunlit top-left leaf puffs -->
      <path d="M${cx - 68 * s},${cy - 16 * s} C${cx - 68 * s},${cy - 54 * s} ${cx - 32 * s},${cy - 78 * s} ${cx + 8 * s},${cy - 74 * s} C${cx + 32 * s},${cy - 84 * s} ${cx + 56 * s},${cy - 68 * s} ${cx + 50 * s},${cy - 44 * s} C${cx + 18 * s},${cy - 52 * s} ${cx - 26 * s},${cy - 42 * s} ${cx - 48 * s},${cy - 12 * s} Z"
        fill="#9dc25c" opacity="0.88"/>
      <path d="M${cx - 48 * s},${cy - 46 * s} C${cx - 30 * s},${cy - 68 * s} ${cx + 2 * s},${cy - 68 * s} ${cx + 16 * s},${cy - 52 * s} C${cx - 8 * s},${cy - 56 * s} ${cx - 32 * s},${cy - 52 * s} ${cx - 48 * s},${cy - 46 * s} Z"
        fill="#c8e07c" opacity="0.72"/>
    </g>
  `;
}

/** Generates terracotta roof shingle courses with perspective slant. */
function roofShingles(x1: number, y1: number, x2: number, y2: number, x3: number, y3: number, x4: number, y4: number, rows: number, cols: number): string {
  const lines: string[] = [];
  for (let r = 1; r < rows; r++) {
    const t = r / rows;
    const lx = x1 + (x4 - x1) * t;
    const ly = y1 + (y4 - y1) * t;
    const rx = x2 + (x3 - x2) * t;
    const ry = y2 + (y3 - y2) * t;
    lines.push(`<line x1="${lx.toFixed(1)}" y1="${ly.toFixed(1)}" x2="${rx.toFixed(1)}" y2="${ry.toFixed(1)}" stroke="#6e2e1d" stroke-width="1.6" opacity="0.6"/>`);
    const rowOff = (r % 2) * 0.5;
    for (let c = 1; c < cols; c++) {
      const u = Math.min(1, Math.max(0, (c + rowOff) / cols));
      const sx = lx + (rx - lx) * u;
      const sy = ly + (ry - ly) * u;
      const prevT = (r - 1) / rows;
      const px = (x1 + (x4 - x1) * prevT) + ((x2 + (x3 - x2) * prevT) - (x1 + (x4 - x1) * prevT)) * u;
      const py = (y1 + (y4 - y1) * prevT) + ((y2 + (y3 - y2) * prevT) - (y1 + (y4 - y1) * prevT)) * u;
      lines.push(`<line x1="${sx.toFixed(1)}" y1="${sy.toFixed(1)}" x2="${px.toFixed(1)}" y2="${py.toFixed(1)}" stroke="#6e2e1d" stroke-width="1.3" opacity="0.45"/>`);
    }
  }
  return lines.join('');
}

export function buildCitadelHubParallaxSvgs(): ParallaxLayerSvg[] {
  const W = 1600;
  const H = 720;
  const wrap = (body: string) =>
    `<svg xmlns="http://www.w3.org/2000/svg" width="${W * 1.5}" height="${H * 1.5}" viewBox="0 0 ${W} ${H}" shape-rendering="geometricPrecision">${body}</svg>`;

  // L0: Warm Sunlit Azure Sky + Soft Outline-Free Billowing Cumulus Clouds
  const l0 = wrap(`
    <defs>
      <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#4e8ed4"/>
        <stop offset="46%" stop-color="#84bde8"/>
        <stop offset="78%" stop-color="#c9e4f5"/>
        <stop offset="100%" stop-color="#f3ead4"/>
      </linearGradient>
      <radialGradient id="sun" cx="0.10" cy="0.06" r="0.48">
        <stop offset="0%" stop-color="#fff8d9" stop-opacity="0.92"/>
        <stop offset="30%" stop-color="#ffeab0" stop-opacity="0.34"/>
        <stop offset="100%" stop-color="#ffeab0" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#sky)"/>
    <rect width="${W}" height="${H}" fill="url(#sun)"/>
    <!-- Outline-free painterly cumulus clouds -->
    <g>
      <path d="M240,210 C252,160 318,140 356,162 C384,96 472,82 518,128 C556,112 606,136 616,174 C658,176 686,204 684,234 L220,234 Z" fill="#ffffff" opacity="0.94"/>
      <path d="M236,234 C312,208 552,206 684,234 Z" fill="#c7daeb" opacity="0.65"/>
      <path d="M560,240 C580,192 648,178 692,196 C722,152 798,148 830,192 C868,186 912,210 916,242 L540,242 Z" fill="#f7fbff" opacity="0.9"/>
      <path d="M558,242 C648,220 828,220 916,242 Z" fill="#c2d7e8" opacity="0.58"/>
      <path d="M1040,185 C1060,126 1138,108 1190,136 C1232,74 1344,68 1388,126 C1434,114 1492,144 1502,188 C1548,194 1584,224 1582,256 L1018,256 Z" fill="#ffffff" opacity="0.93"/>
      <path d="M1024,256 C1132,226 1418,224 1582,256 Z" fill="#c4d9eb" opacity="0.62"/>
      <path d="M-20,275 C28,236 106,238 148,275 C182,252 246,262 272,298 L-20,298 Z" fill="#f7fbff" opacity="0.78"/>
    </g>
  `);

  // L1: Atmospheric Hazy Hills + White-and-Cobalt Royal Castle Keep (NO dark ink outlines!)
  const l1 = wrap(`
    <defs>
      <linearGradient id="hillFar" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#96c2b4"/>
        <stop offset="100%" stop-color="#7ca892"/>
      </linearGradient>
      <linearGradient id="hillNear" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#87b56b"/>
        <stop offset="100%" stop-color="#608f4c"/>
      </linearGradient>
    </defs>
    <!-- Far misty ridge -->
    <path d="M0,455 Q230,360 470,420 Q720,340 940,395 Q1190,295 1440,370 Q1540,390 1600,365 L1600,560 L0,560 Z" fill="url(#hillFar)"/>
    <!-- Royal Castle Citadel rising atop north hill (clean sunlit planes, atmospheric blue shadows) -->
    <g opacity="0.94">
      <!-- Side curtain walls & ramparts -->
      <rect x="888" y="294" width="224" height="120" fill="#d9dfe8"/>
      <rect x="888" y="294" width="76" height="120" fill="#b4c0d2"/>
      <rect x="974" y="220" width="90" height="175" fill="#e6e8ec"/>
      <rect x="974" y="220" width="32" height="175" fill="#bcc7d9"/>
      <!-- Left flanking turret -->
      <rect x="866" y="256" width="34" height="150" fill="#e0e3e8"/>
      <rect x="866" y="256" width="12" height="150" fill="#b1bdd0"/>
      <polygon points="860,256 883,196 906,256" fill="#5e7fa8"/>
      <polygon points="860,256 883,196 883,256" fill="#466287"/>
      <!-- Tall central keep spire -->
      <rect x="988" y="162" width="46" height="230" fill="#ebeef2"/>
      <rect x="988" y="162" width="16" height="230" fill="#b8c4d6"/>
      <polygon points="980,162 1011,76 1042,162" fill="#5577a3"/>
      <polygon points="980,162 1011,76 1011,162" fill="#3f5b80"/>
      <path d="M1011,76 L1011,54 L1046,60 L1011,68" fill="#4d6d96"/>
      <!-- Secondary right turrets -->
      <rect x="942" y="218" width="28" height="165" fill="#dde1e8"/>
      <polygon points="937,218 956,162 975,218" fill="#5e7fa8"/>
      <rect x="1062" y="242" width="32" height="162" fill="#dce0e7"/>
      <polygon points="1057,242 1078,188 1099,242" fill="#5e7fa8"/>
      <rect x="1104" y="284" width="24" height="130" fill="#cfd6e2"/>
      <polygon points="1100,284 1116,242 1132,284" fill="#4e6f99"/>
      <!-- Tiny arched castle windows -->
      <g fill="#5b7291" opacity="0.65">
        <rect x="1006" y="182" width="7" height="14" rx="3"/>
        <rect x="1006" y="216" width="7" height="14" rx="3"/>
        <rect x="952" y="236" width="6" height="12" rx="3"/>
        <rect x="1030" y="264" width="8" height="16" rx="4"/>
        <rect x="1074" y="264" width="6" height="12" rx="3"/>
      </g>
    </g>
    <!-- Soft green sunlit rolling hills with distant cypress tufts -->
    <path d="M0,470 Q320,398 690,446 Q990,350 1320,425 Q1480,442 1600,420 L1600,560 L0,560 Z" fill="url(#hillNear)"/>
    <path d="M0,486 Q410,432 840,468 Q1190,418 1600,462 L1600,560 L0,560 Z" fill="#5d8c47" opacity="0.82"/>
  `);

  // L2: Full Asymmetrical Storytelling Town Square Architecture (matching target_hub_square.jpg!)
  const l2 = wrap(`
    <!-- Distant neighboring cottages peeking past side walls -->
    <g stroke="#5a4b40" stroke-width="2" stroke-linejoin="round" opacity="0.88">
      <rect x="-10" y="330" width="128" height="160" fill="#dfd2b8"/>
      <polygon points="-24,330 58,248 134,330" fill="#a8684e"/>
      <line x1="20" y1="330" x2="20" y2="490" stroke="#7d5f46" stroke-width="6"/>
      <line x1="78" y1="330" x2="78" y2="490" stroke="#7d5f46" stroke-width="6"/>
      <rect x="44" y="352" width="24" height="32" rx="2" fill="#9ea3a8"/>
      <rect x="1450" y="318" width="170" height="172" fill="#dfd2b8"/>
      <polygon points="1434,318 1538,244 1624,318" fill="#a66146"/>
      <line x1="1508" y1="318" x2="1508" y2="490" stroke="#7d5f46" stroke-width="6"/>
      <line x1="1568" y1="318" x2="1568" y2="490" stroke="#7d5f46" stroke-width="6"/>
      <rect x="1474" y="348" width="24" height="34" rx="2" fill="#8b949e"/>
      <rect x="1532" y="348" width="24" height="34" rx="2" fill="#8b949e"/>
    </g>

    <!-- Stone town perimeter walls & left/right carved RUNE EXIT ARCHWAYS -->
    <g stroke="${SOFT_INK}" stroke-width="2.6" stroke-linejoin="round">
      <rect x="0" y="424" width="210" height="84" fill="#c4b89f"/>
      <rect x="1390" y="424" width="210" height="84" fill="#c4b89f"/>
      <!-- Left rune archway -->
      <path d="M-10,508 L-10,418 C-10,334 114,334 114,418 L114,508 L82,508 L82,422 C82,368 20,368 20,422 L20,508 Z" fill="#b8ae99"/>
      <path d="M-6,418 C-6,342 110,342 110,418" fill="none" stroke="#857b6a" stroke-width="5" stroke-dasharray="18 6"/>
      <!-- Right rune archway -->
      <path d="M1486,508 L1486,418 C1486,334 1610,334 1610,418 L1610,508 L1580,508 L1580,422 C1580,368 1518,368 1518,422 L1518,508 Z" fill="#b8ae99"/>
      <path d="M1490,418 C1490,342 1606,342 1606,418" fill="none" stroke="#857b6a" stroke-width="5" stroke-dasharray="18 6"/>
    </g>

    <!-- Flanking organic multi-cluster leafy oak trees -->
    ${oakTree(620, 326, 0.92, 165)}
    ${oakTree(995, 316, 1.0, 175)}

    <!-- Gentle smoke puff rising from Tavern chimney -->
    <g fill="#f0f2f7" opacity="0.72">
      <circle cx="318" cy="126" r="14"/>
      <circle cx="332" cy="108" r="18"/>
      <circle cx="352" cy="92" r="21"/>
      <circle cx="372" cy="76" r="15" opacity="0.5"/>
    </g>

    <!-- LEFT LANDMARK: Cozy Hearthspire Half-Timbered Tavern Inn -->
    <g stroke="${INK}" stroke-width="3" stroke-linejoin="round">
      <!-- Stone chimney -->
      <rect x="292" y="138" width="44" height="84" fill="#a8a093"/>
      <rect x="286" y="130" width="56" height="14" fill="#c2b9ab"/>
      <!-- Ground stone masonry base + warm cream plaster upper walls -->
      <rect x="190" y="256" width="386" height="248" fill="#e5d6b7"/>
      <rect x="190" y="256" width="126" height="248" fill="#cfc0a2"/>
      <rect x="190" y="388" width="386" height="116" fill="#bab2a2"/>
      <!-- Subtle masonry block accents -->
      <g fill="none" stroke="#8f8676" stroke-width="1.6" opacity="0.65">
        <path d="M190,418 L576,418 M190,448 L576,448 M190,478 L576,478 M234,388 L234,418 M288,418 L288,448 M222,448 L222,478"/>
      </g>
      <!-- Timber framing beams -->
      <g stroke="#5c3b22" stroke-width="9" fill="none">
        <path d="M190,262 L190,504 M316,256 L316,504 M448,256 L448,504 M576,262 L576,504"/>
        <path d="M190,384 L576,384 M190,262 L316,262 L448,262"/>
        <path d="M190,384 L316,262 M316,384 L448,262 M448,262 L576,384"/>
      </g>
      <!-- Steep layered terracotta tiled roof -->
      <polygon points="154,274 268,144 486,144 598,274" fill="#c25838"/>
      <polygon points="154,274 268,144 374,274" fill="#9e432a"/>
      ${roofShingles(268, 144, 486, 144, 598, 274, 374, 274, 8, 12)}
      <!-- Gabled plaster front dormer over porch -->
      <polygon points="338,268 456,162 568,268" fill="#e8dab9" stroke="#5c3b22" stroke-width="7"/>
      <line x1="452" y1="168" x2="452" y2="268" stroke="#5c3b22" stroke-width="7"/>
      <polygon points="318,274 456,146 592,274 574,278 456,172 336,278" fill="#b34c30"/>
      <!-- Glowing warm amber leaded windows -->
      <g>
        <rect x="226" y="286" width="54" height="58" rx="3" fill="#ffbe55"/>
        <path d="M226,315 L280,315 M253,286 L253,344 M236,286 L280,330 M226,300 L270,344" stroke="#5e3a1f" stroke-width="2.2"/>
        <rect x="424" y="288" width="54" height="56" rx="3" fill="#ffbe55"/>
        <path d="M424,316 L478,316 M451,288 L451,344" stroke="#5e3a1f" stroke-width="2.6"/>
        <rect x="228" y="408" width="52" height="54" rx="3" fill="#ffbd52"/>
        <path d="M228,435 L280,435 M254,408 L254,462" stroke="#5e3a1f" stroke-width="2.6"/>
      </g>
      <!-- Cozy wooden covered porch & steps -->
      <polygon points="312,390 582,390 594,368 326,368" fill="#9c452b"/>
      <rect x="330" y="390" width="12" height="114" fill="#633e23"/>
      <rect x="412" y="390" width="12" height="114" fill="#633e23"/>
      <rect x="526" y="390" width="12" height="114" fill="#633e23"/>
      <!-- Heavy oak door & wrought-iron hanging lantern -->
      <rect x="444" y="418" width="48" height="86" rx="4" fill="#704425"/>
      <circle cx="482" cy="462" r="4" fill="#e8bd55"/>
      <rect x="434" y="492" width="68" height="12" fill="#9e9688"/>
      <line x1="176" y1="316" x2="176" y2="352" stroke="${INK}" stroke-width="3.2"/>
      <rect x="164" y="352" width="24" height="28" rx="5" fill="#ffd966"/>
      <!-- 3 cozy oak tavern barrels -->
      <g fill="#7c5230">
        <ellipse cx="182" cy="474" rx="18" ry="30"/>
        <ellipse cx="218" cy="476" rx="18" ry="28"/>
        <ellipse cx="254" cy="478" rx="17" ry="26"/>
        <path d="M165,462 L199,462 M165,486 L199,486 M201,464 L235,464 M201,488 L235,488 M238,468 L270,468 M238,488 L270,488" stroke="#363238" stroke-width="3"/>
      </g>
    </g>

    <!-- CENTER LANDMARK: Tiered Carved Stone Knight Fountain + Heraldic Banners + Benches -->
    <g stroke="${SOFT_INK}" stroke-width="2.6" stroke-linejoin="round">
      <!-- Wooden plaza benches -->
      <rect x="598" y="470" width="56" height="10" rx="2" fill="#7c5230"/>
      <rect x="602" y="454" width="48" height="12" rx="2" fill="#8f5f38"/>
      <rect x="944" y="470" width="56" height="10" rx="2" fill="#7c5230"/>
      <rect x="948" y="454" width="48" height="12" rx="2" fill="#8f5f38"/>
      <!-- Heraldic Crimson-Gold Pennant Banners -->
      <rect x="668" y="330" width="7" height="162" fill="#634227"/>
      <polygon points="650,342 694,342 694,424 672,438 650,424" fill="#b82c32"/>
      <polygon points="657,349 687,349 687,417 672,427 657,417" fill="none" stroke="#f0c352" stroke-width="2.8"/>
      <rect x="928" y="330" width="7" height="162" fill="#634227"/>
      <polygon points="910,342 954,342 954,424 932,438 910,424" fill="#b82c32"/>
      <polygon points="917,349 947,349 947,417 932,427 917,417" fill="none" stroke="#f0c352" stroke-width="2.8"/>
      <!-- Multi-tier stone fountain basin -->
      <ellipse cx="800" cy="492" rx="134" ry="30" fill="#a8a296"/>
      <path d="M666,492 L666,512 C738,538 862,538 934,512 L934,492 Z" fill="#999287"/>
      <ellipse cx="800" cy="484" rx="120" ry="22" fill="#52b6de"/>
      <ellipse cx="800" cy="483" rx="92" ry="14" fill="#9ee7ff" stroke="none"/>
      <path d="M778,484 L786,420 L814,420 L822,484 Z" fill="#a69f94"/>
      <ellipse cx="800" cy="422" rx="64" ry="16" fill="#bfb8ab"/>
      <ellipse cx="800" cy="418" rx="52" ry="10" fill="#70c9ed" stroke="none"/>
      <path d="M786,418 L792,374 L808,374 L814,418 Z" fill="#b3aca0"/>
      <!-- Cascading sparkling turquoise waterfalls -->
      <path d="M754,426 C744,448 742,468 746,484 M778,428 C772,450 770,470 772,486 M822,428 C828,450 830,470 828,486 M846,426 C856,448 858,468 854,484"
        fill="none" stroke="#d9f7ff" stroke-width="5" stroke-linecap="round" opacity="0.88"/>
      <!-- Carved Stone Heroic Knight Statue holding sword + shield -->
      <path d="M782,372 L784,322 L816,322 L818,372 Z" fill="#b8b4aa"/>
      <path d="M780,322 L772,294 L828,294 L820,322 Z" fill="#c7c3b8"/>
      <circle cx="800" cy="282" r="14" fill="#d1cdc2"/>
      <polygon points="794,268 800,256 806,268" fill="#b0aba0"/>
      <!-- Raised Sword & Heater Shield -->
      <polygon points="768,302 773,254 779,302" fill="#d9d5cc"/>
      <path d="M816,296 L840,296 L838,326 C834,336 828,342 828,342 C828,342 820,336 818,326 Z" fill="#ada99f"/>
    </g>

    <!-- RIGHT LANDMARK: Rugged Stone Blacksmith Forge (blazing hearth, anvil, weapon rack, steps!) -->
    <g stroke="${INK}" stroke-width="3" stroke-linejoin="round">
      <!-- Stone forge wall & chimney -->
      <rect x="1118" y="198" width="52" height="106" fill="#9c9589"/>
      <rect x="1110" y="188" width="68" height="16" fill="#bab2a4"/>
      <rect x="1032" y="294" width="356" height="210" fill="#d6c8ad"/>
      <rect x="1032" y="294" width="166" height="210" fill="#b8ad99"/>
      <!-- Steep tiled smithy roof -->
      <polygon points="1008,308 1118,214 1396,214 1424,308" fill="#bd5436"/>
      <polygon points="1008,308 1118,214 1216,308" fill="#963f27"/>
      ${roofShingles(1118, 214, 1396, 214, 1424, 308, 1216, 308, 7, 10)}
      <!-- Timber open-air porch roof -->
      <polygon points="1014,394 1228,394 1212,350 1030,350" fill="#a8492e"/>
      <rect x="1028" y="394" width="12" height="110" fill="#5c3b22"/>
      <rect x="1210" y="394" width="12" height="110" fill="#5c3b22"/>
      <!-- Blazing vaulted stone furnace hearth -->
      <path d="M1076,502 L1076,418 C1076,384 1172,384 1172,418 L1172,502 Z" fill="#807970"/>
      <path d="M1092,494 L1092,428 C1092,402 1156,402 1156,428 L1156,494 Z" fill="#2e1915"/>
      <path d="M1098,488 C1096,448 1118,430 1126,418 C1136,434 1154,448 1150,488 Z" fill="#ff6a1c" stroke="none"/>
      <path d="M1108,488 C1106,462 1120,446 1125,436 C1132,448 1144,462 1142,488 Z" fill="#ffd94a" stroke="none"/>
      <!-- Heavy Iron Anvil on timber stump -->
      <rect x="1170" y="476" width="44" height="28" rx="4" fill="#6b4528"/>
      <path d="M1156,460 L1228,460 L1214,478 L1174,478 L1166,470 Z" fill="#4f5463"/>
      <!-- Side weapon rack holding swords -->
      <g>
        <rect x="1246" y="444" width="48" height="58" fill="none" stroke="#5c3b22" stroke-width="5"/>
        <line x1="1256" y1="428" x2="1256" y2="494" stroke="#b8c4d9" stroke-width="5"/>
        <line x1="1270" y1="422" x2="1270" y2="494" stroke="#c8d4e8" stroke-width="5"/>
        <line x1="1284" y1="432" x2="1284" y2="494" stroke="#a6b2c7" stroke-width="5"/>
      </g>
      <!-- Timber upper side door + stone stairs -->
      <rect x="1312" y="346" width="44" height="82" rx="3" fill="#6e4426"/>
      <rect x="1306" y="428" width="60" height="18" fill="#b8b0a1"/>
      <rect x="1302" y="446" width="70" height="18" fill="#aba394"/>
      <rect x="1298" y="464" width="80" height="20" fill="#9e9687"/>
      <rect x="1294" y="484" width="90" height="20" fill="#91897a"/>
    </g>
  `);

  // L3: Perspective-Foreshortened Cobblestone Plaza (rows widen toward foreground!)
  const stones: string[] = [];
  let rowY = 528;
  const rowCount = 9;
  for (let r = 0; r < rowCount; r++) {
    const t = r / (rowCount - 1);
    const rowH = 12 + t * 22;
    const stoneW = 34 + t * 44;
    const offset = (r % 2) * (stoneW * 0.5);
    for (let x = -stoneW + offset; x < W + stoneW; x += stoneW) {
      const seed = Math.abs(Math.sin((r * 73 + x * 0.13) * 1.37));
      const palette = ['#cbb796', '#d6c4a5', '#c1ad8c', '#bfa886', '#d0be9e'];
      const col = palette[Math.floor(seed * palette.length) % palette.length]!;
      const inset = 2 + t * 1.8;
      stones.push(
        `<rect x="${(x + inset).toFixed(1)}" y="${(rowY + inset * 0.7).toFixed(1)}" width="${(stoneW - inset * 2).toFixed(1)}" height="${(rowH - inset).toFixed(1)}" rx="${(2 + t * 3).toFixed(1)}" fill="${col}" stroke="#78664e" stroke-width="${(1.1 + t * 0.9).toFixed(1)}"/>`,
      );
      // Warm subtle top-edge highlight bevel
      stones.push(
        `<line x1="${(x + inset + 3).toFixed(1)}" y1="${(rowY + inset * 0.7 + 2).toFixed(1)}" x2="${(x + stoneW - inset - 3).toFixed(1)}" y2="${(rowY + inset * 0.7 + 2).toFixed(1)}" stroke="#f0e4cc" stroke-width="1.3" opacity="0.48"/>`,
      );
    }
    rowY += rowH;
  }

  const l3 = wrap(`
    <!-- Upper stone terrace curb separating architecture & walkable lane -->
    <rect x="0" y="498" width="${W}" height="24" fill="#d9cbb0" stroke="#6e5e49" stroke-width="2.6"/>
    <rect x="0" y="518" width="${W}" height="10" fill="#a8987e" stroke="#63533f" stroke-width="2.2"/>
    <!-- Low-noise warm cobblestone plaza base -->
    <rect x="0" y="526" width="${W}" height="${H - 526}" fill="#8c7a62"/>
    ${stones.join('')}
    <!-- Subtle dark contact shadow under terrace lip -->
    <rect x="0" y="526" width="${W}" height="16" fill="#4f4030" opacity="0.26"/>
  `);

  // L4: Diagonal Golden Sunbeams + Extreme-Corner Soft Oak Leaves (zero walkmesh overlap)
  const l4 = wrap(`
    <defs>
      <linearGradient id="beam" x1="0" y1="0" x2="0.55" y2="1">
        <stop offset="0%" stop-color="#fff6cc" stop-opacity="0.28"/>
        <stop offset="70%" stop-color="#fff4c4" stop-opacity="0.06"/>
        <stop offset="100%" stop-color="#fff4c4" stop-opacity="0"/>
      </linearGradient>
    </defs>
    <polygon points="40,0 260,0 590,720 310,720" fill="url(#beam)"/>
    <polygon points="340,0 470,0 820,720 650,720" fill="url(#beam)"/>
    <polygon points="620,0 710,0 1080,720 960,720" fill="url(#beam)"/>
  `);

  return [
    { filename: 'square_l0_sky.webp', alias: 'citadel_l0_sky', width: W * 1.5, height: H * 1.5, opaque: true, svg: l0 },
    { filename: 'square_l1_far.webp', alias: 'citadel_l1_far', width: W * 1.5, height: H * 1.5, opaque: false, svg: l1 },
    { filename: 'square_l2_mid.webp', alias: 'citadel_l2_mid', width: W * 1.5, height: H * 1.5, opaque: false, svg: l2 },
    { filename: 'square_l3_ground.webp', alias: 'citadel_l3_ground', width: W * 1.5, height: H * 1.5, opaque: false, svg: l3 },
    { filename: 'square_l4_fg.webp', alias: 'citadel_l4_fg', width: W * 1.5, height: H * 1.5, opaque: false, svg: l4 },
  ];
}
