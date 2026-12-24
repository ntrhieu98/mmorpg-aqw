// Upgraded 5-Layer HD (2400x1080) Painterly Inked-Vector Parallax Backdrops for the 4 Adventure/Raid Biomes:
// - oakwood-trail: asymmetrical gnarled forest, mossy ruins, sunbeams, ferns & perspective dirt trail
// - sunspire-keep: grand gothic marble arches, stained glass windows, asymmetrical banners & gold-inlaid floor
// - dreadkeep: twisted dead trees, gothic obsidian cathedral spires, rune braziers & cracked slate flagstones
// - fracture-rift: torn magenta-violet vortex, shattered floating rock islands, cracked Chaos gate & causeway
import type { ParallaxLayerSvg } from './parallax-citadel.js';

const W = 2400;
const H = 1080;

const wrap = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" shape-rendering="geometricPrecision">${body}</svg>`;

function perspectiveGround(baseColor: string, topLip: string, tiles: string[], lineCol: string): string {
  const rows: string[] = [];
  let ry = 768;
  for (let r = 0; r < 8; r++) {
    const t = r / 7;
    const rh = 18 + t * 34;
    const sw = 96 + t * 120;
    const off = (r % 2) * (sw * 0.5);
    for (let x = -sw + off; x < W + sw; x += sw) {
      const seed = Math.abs(Math.sin(r * 41.7 + x * 0.083));
      const fill = tiles[Math.floor(seed * tiles.length) % tiles.length]!;
      const pad = 4 + t * 3;
      rows.push(`<rect x="${(x + pad).toFixed(1)}" y="${(ry + pad * 0.6).toFixed(1)}" width="${(sw - pad * 2).toFixed(1)}" height="${(rh - pad).toFixed(1)}" rx="${(4 + t * 5).toFixed(1)}" fill="${fill}" stroke="${lineCol}" stroke-width="${(1.8 + t * 1.4).toFixed(1)}"/>`);
    }
    ry += rh;
  }
  return wrap(`
    <rect x="0" y="738" width="${W}" height="32" fill="${topLip}" stroke="${lineCol}" stroke-width="4"/>
    <rect x="0" y="766" width="${W}" height="${H - 766}" fill="${baseColor}"/>
    ${rows.join('')}
    <rect x="0" y="766" width="${W}" height="24" fill="#000000" opacity="0.24"/>
  `);
}

function buildOakwood(): ParallaxLayerSvg[] {
  const l0 = wrap(`
    <defs>
      <linearGradient id="okSky" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#2c6f80"/><stop offset="52%" stop-color="#76bfae"/><stop offset="100%" stop-color="#f2e6b1"/>
      </linearGradient>
    </defs>
    <rect width="${W}" height="${H}" fill="url(#okSky)"/>
    <circle cx="520" cy="210" r="260" fill="#fff8cc" opacity="0.42"/>
    <path d="M120,240 C170,180 280,166 340,210 C400,154 510,160 555,216 C610,206 660,235 660,268 L90,268 Z" fill="#fffdf0" opacity="0.72"/>
  `);
  const l1 = wrap(`
    <path d="M0,780 L0,440 Q280,320 620,430 Q1040,290 1440,410 Q1880,295 2400,425 L2400,780 Z" fill="#3a6b59"/>
    <path d="M0,780 L0,520 Q360,415 780,505 Q1220,395 1660,495 Q2040,420 2400,500 L2400,780 Z" fill="#4f8254"/>
    <!-- Distant mossy stone tower ruin peeking right -->
    <path d="M1740,510 L1752,320 L1798,320 L1798,348 L1824,348 L1838,510 Z" fill="#63806a" opacity="0.82"/>
  `);
  const l2 = wrap(`
    <g stroke="#1b261d" stroke-width="4" stroke-linejoin="round">
      <!-- Massive gnarled oak tree left -->
      <path d="M110,775 C138,620 144,470 112,240 L292,240 C268,450 282,610 342,775 L248,775 L210,690 L182,775 Z" fill="#5e3e28"/>
      <path d="M126,260 L204,260 L190,690 L116,770 Z" fill="#432b1c" opacity="0.58"/>
      <!-- Lush overhanging canopy clusters -->
      <path d="M-40,340 C-30,140 220,90 420,175 C510,205 560,290 500,365 C390,410 110,415 -40,340 Z" fill="#336139"/>
      <path d="M40,260 C90,145 270,120 420,195 C310,220 180,270 40,260 Z" fill="#6fa34b"/>
      <!-- Ancient mossy stone trail shrine center-right -->
      <path d="M1180,762 L1196,520 L1248,476 L1336,476 L1388,520 L1404,762 Z" fill="#8b9485"/>
      <path d="M1226,758 L1226,574 C1226,526 1358,526 1358,574 L1358,758 Z" fill="#2c3d34"/>
      <circle cx="1292" cy="542" r="24" fill="#9bf274" opacity="0.82"/>
      <!-- Asymmetric mid woodland tree right -->
      <path d="M1890,775 C1920,610 1945,420 1930,220 L2115,220 C2085,430 2125,600 2210,775 Z" fill="#5c3d26"/>
      <path d="M1740,320 C1760,120 2180,90 2440,220 L2440,390 C2220,420 1840,410 1740,320 Z" fill="#2e5934"/>
      <path d="M1820,250 C1920,135 2170,130 2320,220 C2160,235 1980,260 1820,250 Z" fill="#639c44"/>
      <!-- Foreground ferns & glowing forest mushrooms -->
      <path d="M620,764 C610,700 660,690 676,764 C690,680 755,692 746,764 Z" fill="#4f8f45"/>
      <ellipse cx="880" cy="744" rx="22" ry="12" fill="#e69e47"/><rect x="874" y="744" width="12" height="22" fill="#f0e4cc"/>
    </g>
  `);
  const l3 = perspectiveGround('#5e4630', '#5a8f40', ['#8a6a4a', '#9c7852', '#7a5d40', '#8f7250'], '#3d2c1e');
  const l4 = wrap(`
    <defs><linearGradient id="okBeam" x1="0" y1="0" x2="0.5" y2="1"><stop offset="0%" stop-color="#f7ffc9" stop-opacity="0.28"/><stop offset="100%" stop-color="#f7ffc9" stop-opacity="0"/></linearGradient></defs>
    <polygon points="340,0 600,0 1080,1080 740,1080" fill="url(#okBeam)"/>
    <polygon points="1080,0 1280,0 1780,1080 1520,1080" fill="url(#okBeam)"/>
  `);
  return [
    { alias: 'oakwood-trail_sky', filename: 'l0_sky.webp', width: W, height: H, opaque: true, svg: l0 },
    { alias: 'oakwood-trail_far', filename: 'l1_far.webp', width: W, height: H, opaque: false, svg: l1 },
    { alias: 'oakwood-trail_mid', filename: 'l2_mid.webp', width: W, height: H, opaque: false, svg: l2 },
    { alias: 'oakwood-trail_ground', filename: 'l3_ground.webp', width: W, height: H, opaque: false, svg: l3 },
    { alias: 'oakwood-trail_atmo', filename: 'l4_atmo.webp', width: W, height: H, opaque: false, svg: l4 },
  ];
}

function buildSunspire(): ParallaxLayerSvg[] {
  const l0 = wrap(`
    <defs><linearGradient id="ssSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#224b94"/><stop offset="56%" stop-color="#5c9de3"/><stop offset="100%" stop-color="#fcecc2"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#ssSky)"/>
    <circle cx="1200" cy="240" r="300" fill="#fff5cc" opacity="0.45"/>
    <path d="M260,260 C320,180 480,170 560,224 C630,150 790,152 850,224 L230,260 Z" fill="#ffffff" opacity="0.88"/>
    <path d="M1560,220 C1620,140 1790,130 1860,188 C1940,120 2120,128 2180,220 Z" fill="#ffffff" opacity="0.88"/>
  `);
  const l1 = wrap(`
    <path d="M0,780 L0,490 L380,440 L620,260 L720,110 L820,260 L1140,410 L1460,240 L1560,70 L1660,240 L2040,440 L2400,490 L2400,780 Z" fill="#7c96c2"/>
    <polygon points="692,265 720,140 748,265" fill="#f0c859"/>
    <polygon points="1532,248 1560,108 1588,248" fill="#f0c859"/>
  `);
  const l2 = wrap(`
    <g stroke="#29324a" stroke-width="4" stroke-linejoin="round">
      <!-- Grand curved marble arcade wall & flying buttresses -->
      <path d="M0,770 L0,250 L2400,250 L2400,770 L2120,770 L2120,440 C2120,330 1880,330 1880,440 L1880,770 L1440,770 L1440,410 C1440,260 960,260 960,410 L960,770 L520,770 L520,440 C520,330 280,330 280,440 L280,770 Z" fill="#e1e6f0"/>
      <!-- Ornate golden trim cornice -->
      <rect x="0" y="220" width="${W}" height="38" fill="#eab946"/>
      <!-- Towering sunlit stained glass rose-arch centerpiece -->
      <path d="M1040,762 L1040,430 C1040,320 1360,320 1360,430 L1360,762 Z" fill="#4f95eb" opacity="0.62"/>
      <circle cx="1200" cy="445" r="90" fill="#ffe682" opacity="0.72"/>
      <!-- Asymmetric royal blue banners -->
      <polygon points="170,260 250,260 250,590 210,636 170,590" fill="#2554b8"/>
      <polygon points="184,274 236,274 236,578 210,612 184,578" fill="none" stroke="#f5ca56" stroke-width="6"/>
      <polygon points="1540,260 1620,260 1620,620 1580,664 1540,620" fill="#2554b8"/>
      <polygon points="1554,274 1606,274 1606,608 1580,640 1554,608" fill="none" stroke="#f5ca56" stroke-width="6"/>
      <!-- Carved golden sun brazier plinths -->
      <rect x="640" y="640" width="90" height="122" fill="#cfd8e8"/>
      <ellipse cx="685" cy="636" rx="54" ry="18" fill="#eab946"/>
      <rect x="1670" y="640" width="90" height="122" fill="#cfd8e8"/>
      <ellipse cx="1715" cy="636" rx="54" ry="18" fill="#eab946"/>
    </g>
  `);
  const l3 = perspectiveGround('#9aa6bf', '#f0c859', ['#dce3f0', '#cdd7e8', '#e6ecf7', '#c5cfe0'], '#5c6985');
  const l4 = wrap(`
    <defs><linearGradient id="ssBeam" x1="0" y1="0" x2="0.4" y2="1"><stop offset="0%" stop-color="#fff8d6" stop-opacity="0.3"/><stop offset="100%" stop-color="#fff8d6" stop-opacity="0"/></linearGradient></defs>
    <polygon points="1040,0 1360,0 1640,1080 960,1080" fill="url(#ssBeam)"/>
  `);
  return [
    { alias: 'sunspire-keep_sky', filename: 'l0_sky.webp', width: W, height: H, opaque: true, svg: l0 },
    { alias: 'sunspire-keep_far', filename: 'l1_far.webp', width: W, height: H, opaque: false, svg: l1 },
    { alias: 'sunspire-keep_mid', filename: 'l2_mid.webp', width: W, height: H, opaque: false, svg: l2 },
    { alias: 'sunspire-keep_ground', filename: 'l3_ground.webp', width: W, height: H, opaque: false, svg: l3 },
    { alias: 'sunspire-keep_atmo', filename: 'l4_atmo.webp', width: W, height: H, opaque: false, svg: l4 },
  ];
}

function buildDreadkeep(): ParallaxLayerSvg[] {
  const stars = Array.from({ length: 48 }, (_, i) =>
    `<circle cx="${(i * 191 + 40) % W}" cy="${(i * 79 + 30) % 440}" r="${1.6 + (i % 3)}" fill="#efe3ff" opacity="${0.4 + (i % 4) * 0.14}"/>`,
  ).join('');
  const l0 = wrap(`
    <defs><linearGradient id="dkSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#12091f"/><stop offset="56%" stop-color="#2e154a"/><stop offset="100%" stop-color="#612052"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#dkSky)"/>
    ${stars}
    <circle cx="1520" cy="240" r="220" fill="#a855f7" opacity="0.28"/>
    <circle cx="1520" cy="240" r="78" fill="#efe6ff" opacity="0.9"/>
  `);
  const l1 = wrap(`
    <path d="M0,780 L0,470 L240,310 L350,470 L640,210 L700,80 L760,260 L1180,450 L1580,240 L1650,90 L1730,270 L2080,430 L2400,320 L2400,780 Z" fill="#231438"/>
    <!-- Floating citadel silhouette -->
    <polygon points="1040,360 1200,190 1360,360 1260,510 1140,510" fill="#1a0d2e"/>
  `);
  const l2 = wrap(`
    <g stroke="#0e0917" stroke-width="4.5" stroke-linejoin="round">
      <!-- Twisted dead tree left -->
      <path d="M180,775 C195,620 140,500 80,390 L120,375 C175,460 220,520 260,440 L310,330 L340,350 C310,460 280,540 296,775 Z" fill="#2c223b"/>
      <!-- Jagged obsidian gothic gatehouse right-center -->
      <path d="M1420,768 L1440,320 L1520,170 L1600,320 L1620,420 L1780,420 L1800,320 L1880,170 L1960,320 L1980,768 Z" fill="#291f3d"/>
      <path d="M1590,768 L1590,510 C1590,410 1810,410 1810,510 L1810,768 Z" fill="#130c21"/>
      <path d="M1610,760 L1610,520 C1610,436 1790,436 1790,520 L1790,760 Z" fill="#7c3aed" opacity="0.28"/>
      <!-- Wrought-iron graveyard fence & rune braziers -->
      <path d="M400,762 L400,590 M460,762 L460,570 M520,762 L520,590 M580,762 L580,570 M640,762 L640,590 M400,640 L640,640" stroke="#181224" stroke-width="10"/>
      <!-- Glowing crooked tombstones -->
      <path d="M740,762 L750,640 L790,610 L826,640 L836,762 Z" fill="#3a304f"/>
      <path d="M890,762 L910,660 L962,650 L982,762 Z" fill="#322847"/>
      <!-- Ghostly cyan rune braziers -->
      <rect x="1140" y="610" width="44" height="152" fill="#312445"/>
      <path d="M1134,610 C1140,560 1162,542 1162,542 C1162,542 1184,560 1190,610 Z" fill="#52ffe8" stroke="none"/>
      <rect x="2080" y="610" width="44" height="152" fill="#312445"/>
      <path d="M2074,610 C2080,560 2102,542 2102,542 C2102,542 2124,560 2130,610 Z" fill="#c084fc" stroke="none"/>
    </g>
  `);
  const l3 = perspectiveGround('#1d1629', '#4c3e66', ['#372c4d', '#2e2440', '#413559', '#2b223b'], '#140e1f');
  const l4 = wrap(`
    <defs><linearGradient id="dkMist" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#a855f7" stop-opacity="0"/><stop offset="100%" stop-color="#a855f7" stop-opacity="0.34"/></linearGradient></defs>
    <rect x="0" y="580" width="${W}" height="500" fill="url(#dkMist)"/>
  `);
  return [
    { alias: 'dreadkeep_sky', filename: 'l0_sky.webp', width: W, height: H, opaque: true, svg: l0 },
    { alias: 'dreadkeep_far', filename: 'l1_far.webp', width: W, height: H, opaque: false, svg: l1 },
    { alias: 'dreadkeep_mid', filename: 'l2_mid.webp', width: W, height: H, opaque: false, svg: l2 },
    { alias: 'dreadkeep_ground', filename: 'l3_ground.webp', width: W, height: H, opaque: false, svg: l3 },
    { alias: 'dreadkeep_atmo', filename: 'l4_atmo.webp', width: W, height: H, opaque: false, svg: l4 },
  ];
}

function buildFractureRift(): ParallaxLayerSvg[] {
  const l0 = wrap(`
    <defs><linearGradient id="rfSky" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#190524"/><stop offset="52%" stop-color="#4e0f5c"/><stop offset="100%" stop-color="#9e1c4a"/></linearGradient></defs>
    <rect width="${W}" height="${H}" fill="url(#rfSky)"/>
    <!-- Swirling Chaos Vortex -->
    <g opacity="0.72">
      <ellipse cx="1200" cy="310" rx="680" ry="210" fill="none" stroke="#ff2e7a" stroke-width="18" stroke-dasharray="90 30"/>
      <ellipse cx="1200" cy="310" rx="460" ry="145" fill="none" stroke="#c084fc" stroke-width="12" stroke-dasharray="60 20"/>
      <ellipse cx="1200" cy="310" rx="220" ry="80" fill="#ff52b8" opacity="0.5"/>
      <polygon points="1170,20 1245,260 1110,360 1280,580 1155,340 1218,220" fill="#ffd9f2"/>
    </g>
  `);
  const l1 = wrap(`
    <!-- Shattered floating obsidian islands of varied shapes & sizes -->
    <g>
      <polygon points="140,420 460,310 540,410 380,520 190,480" fill="#2c0b3d"/>
      <polygon points="1780,340 2180,250 2260,370 2060,480 1830,420" fill="#320e45"/>
      <polygon points="680,220 840,180 880,250 740,290" fill="#3c114f"/>
      <path d="M0,780 L0,520 L520,390 L1020,560 L1520,360 L1980,510 L2400,420 L2400,780 Z" fill="#541463"/>
    </g>
  `);
  const l2 = wrap(`
    <g stroke="#14061a" stroke-width="4.5" stroke-linejoin="round">
      <!-- Jagged fractured obsidian spires leaning toward vortex -->
      <polygon points="180,780 280,260 390,170 430,310 470,780" fill="#2e1040"/>
      <polygon points="295,350 375,240 385,430 315,520" fill="#ff2e7a" stroke="none"/>
      <polygon points="1960,780 1990,290 2110,160 2210,320 2240,780" fill="#2e1040"/>
      <polygon points="2050,360 2120,240 2145,450 2065,530" fill="#ff52b8" stroke="none"/>
      <!-- Monumental cracked Chaos Rift Portal Archway -->
      <path d="M890,770 L940,340 L1090,190 L1310,190 L1460,340 L1510,770 L1390,770 L1350,390 L1260,290 L1140,290 L1050,390 L1010,770 Z" fill="#36124a"/>
      <ellipse cx="1200" cy="520" rx="165" ry="220" fill="#ff2e7a" opacity="0.28" stroke="#ff66c4" stroke-width="8"/>
      <!-- Floating glowing shard crystals -->
      <polygon points="620,420 660,330 700,430 660,480" fill="#ff4da6"/>
      <polygon points="1720,460 1765,360 1805,470 1760,520" fill="#c084fc"/>
    </g>
  `);
  const l3 = perspectiveGround('#1f0a2e', '#7a1f63', ['#4a205c', '#361447', '#5a266e', '#2d103d'], '#16061f');
  const l4 = wrap(`
    <defs><linearGradient id="rfMist" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#ff3b9a" stop-opacity="0"/><stop offset="100%" stop-color="#ff3b9a" stop-opacity="0.32"/></linearGradient></defs>
    <rect x="0" y="540" width="${W}" height="540" fill="url(#rfMist)"/>
  `);
  return [
    { alias: 'fracture-rift_sky', filename: 'l0_sky.webp', width: W, height: H, opaque: true, svg: l0 },
    { alias: 'fracture-rift_far', filename: 'l1_far.webp', width: W, height: H, opaque: false, svg: l1 },
    { alias: 'fracture-rift_mid', filename: 'l2_mid.webp', width: W, height: H, opaque: false, svg: l2 },
    { alias: 'fracture-rift_ground', filename: 'l3_ground.webp', width: W, height: H, opaque: false, svg: l3 },
    { alias: 'fracture-rift_atmo', filename: 'l4_atmo.webp', width: W, height: H, opaque: false, svg: l4 },
  ];
}

export function buildExtraBiomeParallaxMap(): Record<string, ParallaxLayerSvg[]> {
  return {
    'oakwood-trail': buildOakwood(),
    'sunspire-keep': buildSunspire(),
    dreadkeep: buildDreadkeep(),
    'fracture-rift': buildFractureRift(),
  };
}
