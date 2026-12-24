// Draft paper-doll art. Every layer is drawn in the same 439x512 picture the joints are measured in,
// facing right, so any armor, helm, cape and weapon fit together without per-item offsets.
// Limbs end in round shapes centred on their joint and overlap the next one, which hides the seams.
import {
  BASE, DARK, DEEP, INK, LEATHER, LEATHER_SHADE, SHADE, SPEC, STEEL, STEEL_SHADE, STEEL_SPEC,
  M_ACC, M_BASE, M_EYE, M_HAIR, M_NONE, M_SKIN, M_TRIM,
} from './hero-svg-parts.js';

export const TEMPLATE = { width: 439, height: 512 };

/** Bone names are fixed by humanoid-animations.ts in the client. */
export const HUMANOID_BONES = [
  ['root', null, 252, 491],
  ['hips', 'root', 265, 270],
  ['torso', 'hips', 266, 236],
  ['head', 'torso', 268, 104],
  ['hair', 'head', 268, 50],
  ['capeA', 'torso', 215, 140],
  ['capeB', 'capeA', 160, 235],
  ['capeC', 'capeB', 100, 310],
  ['upperArmL', 'torso', 208, 148],
  ['forearmL', 'upperArmL', 186, 208],
  ['sword', 'forearmL', 182, 274],
  ['shieldArm', 'torso', 316, 148],
  ['thighL', 'hips', 240, 286],
  ['shinL', 'thighL', 213, 368],
  ['footL', 'root', 176, 458],
  ['thighR', 'hips', 290, 286],
  ['shinR', 'thighR', 321, 366],
  ['footR', 'root', 344, 458],
] as const;

type Skin = string | { origin: [number, number]; axis: [number, number]; stops: [number, string][] };

export interface HeroPart {
  /** 'body', 'hair_front', 'hair_back' or the item id that brings this layer. */
  item: string;
  skin: Skin;
  svg: (mask: boolean) => string;
}

const CAPE: Skin = { origin: [225, 130], axis: [-0.59, 0.81], stops: [[20, 'torso'], [75, 'capeA'], [150, 'capeB'], [225, 'capeC']] };
const TRUNK: Skin = { origin: [0, 0], axis: [0, 1], stops: [[214, 'torso'], [262, 'hips']] };

const IVORY = '#f3e9d2';
const IVORY_SHADE = '#9c8786';

let clipId = 0;
/** Inked shape; shade and light are loose shapes cut off at its edge. */
function ink(d: string, fill: string, id: string, o: { shade?: string; light?: string; glow?: [number, number, number]; sw?: number } = {}) {
  return (mask: boolean): string => {
    if (mask) return `<path d="${d}" fill="${id}"/>`;
    const clip = `c${clipId++}`;
    const dark = { [BASE]: SHADE, [STEEL]: STEEL_SHADE, [IVORY]: IVORY_SHADE, [LEATHER]: LEATHER_SHADE, [SHADE]: DEEP, [SPEC]: SHADE }[fill] ?? INK;
    const [gx, gy, gr] = o.glow ?? [0, 0, 0];
    const glow = gr ? `<radialGradient id="g${clip}"><stop offset="0.15" stop-color="#fff" stop-opacity="0.9"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient><circle cx="${gx}" cy="${gy}" r="${gr}" fill="url(#g${clip})"/>` : '';
    return `<clipPath id="${clip}"><path d="${d}"/></clipPath>
      <path d="${d}" fill="${INK}" stroke="${INK}" stroke-width="${o.sw ?? 6}" stroke-linejoin="round"/>
      <path d="${d}" fill="${fill}"/>
      <g clip-path="url(#${clip})">${o.shade ? `<path d="${o.shade}" fill="${dark}" opacity="0.45" transform="translate(7 -3)"/><path d="${o.shade}" fill="${dark}"/>` : ''}${o.light ? `<path d="${o.light}" fill="${fill === STEEL ? STEEL_SPEC : SPEC}" opacity="0.8"/>` : ''}${glow}</g>`;
  };
}
const line = (d: string, sw = 2.6, color = INK) => (mask: boolean) =>
  mask ? '' : `<path d="${d}" fill="none" stroke="${color}" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"/>`;
const gem = (x: number, y: number, w: number, h: number) =>
  ink(`M${x},${y - h} L${x + w},${y} L${x},${y + h} L${x - w},${y} Z`, SPEC, M_ACC, { sw: 5, shade: `M${x},${y + h} L${x - w},${y} L${x},${y - h} Z` });
const group = (transform: string, ...shapes: ((mask: boolean) => string)[]) => (mask: boolean) =>
  `<g transform="${transform}">${shapes.map((s) => s(mask)).join('')}</g>`;
/** Slants a leg out from its hip (y 286) for the wide stance; a foot moves by the same amount, still flat. */
const legL = (...shapes: ((mask: boolean) => string)[]) => group('matrix(1 0 -0.16 1 45.8 0)', ...shapes);
const legR = (...shapes: ((mask: boolean) => string)[]) => group('matrix(1 0 0.18 1 -51.5 0)', ...shapes);
const part = (item: string, skin: Skin, ...shapes: ((mask: boolean) => string)[]): HeroPart => ({
  item, skin, svg: (mask) => shapes.map((s) => s(mask)).join(''),
});

/** Every weapon lies along the same line through the hand, so one set of clips swings them all. */
const HELD = 'translate(182 274) rotate(20)';

const PLATE = 'armor_vanguard';
const ROBE = 'armor_arcanist';

/** Back to front. */
export const HERO_PARTS: HeroPart[] = [
  // --- capes ---
  part('cape_vanguard_royal', CAPE,
    ink('M218,120 L304,122 C308,200 300,300 292,392 L270,376 L252,410 L226,384 L196,420 L172,388 L136,414 L122,384 L84,398 C126,330 172,226 200,138 Z', BASE, M_BASE,
      { shade: 'M240,118 C226,230 200,320 172,430 L300,420 L320,118 Z' }),
    line('M214,170 C196,250 164,330 136,404 M250,160 C246,250 238,320 226,380 M280,160 C282,250 276,320 270,372'),
    ink('M84,398 L122,384 L136,414 L172,388 L196,420 L226,384 L252,410 L270,376 L292,392 L293,374 L270,358 L250,390 L226,366 L196,400 L172,370 L138,394 L126,368 L96,378 Z', BASE, M_TRIM, { sw: 4 })),
  part('cape_arcanist_mantle', CAPE,
    ink('M220,120 L302,122 C312,190 306,260 296,330 L262,352 L222,392 L166,350 L112,366 C146,300 176,220 202,138 Z', BASE, M_BASE,
      { shade: 'M236,118 C236,220 214,300 214,400 L330,380 L320,118 Z' }),
    line('M214,176 C200,240 176,300 160,344 M262,160 C264,230 264,290 260,344'),
    ink('M112,366 L166,350 L222,392 L262,352 L296,330 L297,316 L258,336 L221,374 L168,334 L122,348 Z', BASE, M_ACC, { sw: 4 }),
    gem(192, 292, 9, 15), gem(166, 318, 5, 9), gem(222, 326, 5, 9)),
  part('helm_vanguard_plumed', 'hair',
    ink('M286,14 C268,-34 212,-34 186,4 C172,28 176,60 188,86 C194,66 204,56 214,52 C214,64 218,72 226,78 C228,54 240,36 264,30 Z', BASE, M_BASE,
      { shade: 'M262,24 C230,20 204,34 190,90 L236,86 L268,40 Z', light: 'M262,-12 C240,-20 214,-14 200,4 C220,-6 242,-6 262,2 Z' }),
    line('M256,4 C228,2 208,18 200,46')),
  part('hair_back', 'hair',
    ink('M246,20 L232,30 L222,46 L230,52 L214,70 L230,72 L222,92 L240,88 L242,106 L262,92 L276,70 L272,24 Z', SHADE, M_HAIR, { shade: 'M250,40 L236,110 L280,110 L280,40 Z' })),

  // --- far arm, behind the body ---
  part(PLATE, 'shieldArm',
    ink('M304,142 C316,132 334,142 338,158 L352,202 C350,216 332,218 326,208 L306,172 Z', DEEP, M_NONE),
    ink('M326,200 C336,190 350,192 356,202 L370,244 L348,254 Z', IVORY, M_NONE, { shade: 'M320,200 L340,196 L356,256 L340,256 Z' }),
    ink('M344,242 L370,234 L374,248 L349,258 Z', BASE, M_TRIM, { sw: 4 }),
    ink('M350,256 C358,248 374,250 378,260 C380,272 374,282 364,282 C354,280 348,270 350,256 Z', LEATHER, M_NONE, { shade: 'M346,270 L382,268 L380,290 L350,290 Z' })),
  part(PLATE, 'torso',
    ink('M298,126 C314,112 340,122 346,146 C348,158 344,168 338,174 L310,164 Z', IVORY, M_NONE, { shade: 'M296,140 L346,160 L340,180 L300,170 Z' }),
    ink('M306,158 L345,158 L341,176 L310,170 Z', BASE, M_TRIM, { sw: 4 })),
  part(ROBE, 'shieldArm',
    ink('M302,138 C318,128 334,140 338,156 L352,200 C350,214 332,216 326,206 L306,172 Z', BASE, M_BASE, { shade: 'M298,150 L330,170 L348,220 L320,220 Z' }),
    group('translate(6 12)', ink('M352,238 C362,234 376,240 378,250 C380,264 372,272 362,272 C354,268 350,254 352,238 Z', BASE, M_SKIN, { shade: 'M346,256 L382,256 L380,280 L350,280 Z' })),
    ink('M326,196 C336,188 350,190 356,200 L390,246 C376,262 350,264 334,252 Z', BASE, M_BASE, { shade: 'M320,200 L338,196 L362,264 L330,262 Z' }),
    ink('M392,238 L396,250 C376,270 350,272 332,260 L332,248 C350,258 376,256 392,238 Z', BASE, M_TRIM, { sw: 4 })),

  // --- far leg ---
  part(ROBE, 'hips', ink('M236,262 L304,262 C322,310 338,350 342,382 L194,386 C202,350 216,310 236,262 Z', DEEP, M_BASE)),
  part(PLATE, 'thighR',
    legR(ink('M272,282 C284,270 306,274 310,292 L326,360 C326,378 300,384 291,370 C278,342 270,312 272,282 Z', DEEP, M_NONE),
    ink('M286,298 L312,296 L324,342 L300,350 Z', IVORY, M_NONE, { shade: 'M280,296 L300,296 L312,352 L290,352 Z' }))),
  part(PLATE, 'footR',
    group('translate(31 0)', ink('M297,444 L331,442 L335,464 C350,468 364,478 364,490 L296,492 C291,478 293,458 297,444 Z', IVORY, M_NONE, { shade: 'M288,472 L366,484 L366,496 L288,496 Z' }),
    line('M334,466 L322,476 M348,472 L338,482'),
    ink('M296,484 L364,482 L364,492 L295,493 Z', DARK, M_NONE, { sw: 4 }))),
  part(PLATE, 'shinR',
    legR(ink('M291,360 C300,348 320,350 326,364 C334,392 334,428 332,456 L298,458 C294,430 286,390 291,360 Z', IVORY, M_NONE, { shade: 'M284,350 L304,350 L312,464 L290,464 Z' }),
    ink('M296,442 L333,440 L333,456 L297,459 Z', BASE, M_TRIM, { sw: 4 }),
    ink('M288,352 L308,342 L328,350 L328,374 L312,388 L291,376 Z', BASE, M_TRIM, { shade: 'M284,350 L308,364 L312,392 L284,380 Z', sw: 5 }))),
  part(ROBE, 'thighR', legR(ink('M274,282 C286,272 304,276 308,292 L322,360 C322,376 300,380 293,370 C280,342 272,312 274,282 Z', DARK, M_NONE))),
  part(ROBE, 'footR',
    group('translate(31 0)', ink('M298,440 L329,438 L333,464 C348,468 366,474 370,488 L296,492 C292,478 294,456 298,440 Z', LEATHER, M_NONE, { shade: 'M288,474 L372,482 L372,496 L288,496 Z' }))),
  part(ROBE, 'shinR',
    legR(ink('M293,360 C300,350 318,350 323,364 C330,392 331,428 329,456 L299,458 C296,430 290,390 293,360 Z', LEATHER, M_NONE, { shade: 'M284,350 L304,350 L312,464 L290,464 Z' }),
    ink('M290,384 L328,380 L330,396 L293,400 Z', BASE, M_TRIM, { sw: 4 }))),

  // --- near leg ---
  part(PLATE, 'thighL',
    legL(ink('M222,280 C234,268 258,272 262,290 C264,318 254,350 244,372 C236,386 212,380 210,366 C210,340 212,306 222,280 Z', DEEP, M_NONE),
    ink('M220,298 L254,296 L246,346 L216,346 Z', IVORY, M_NONE, { shade: 'M212,296 L232,296 L228,350 L210,350 Z', glow: [246, 312, 12] }))),
  part(PLATE, 'footL',
    group('translate(-28 0)', ink('M187,444 L221,446 L224,466 C240,470 254,480 254,492 L186,495 C180,480 182,458 187,444 Z', IVORY, M_NONE, { shade: 'M178,474 L256,486 L256,500 L178,500 Z' }),
    line('M223,466 C214,468 208,474 206,484 M236,470 C228,472 222,478 220,485 M247,477 L236,485 M190,464 L206,466', 2.4),
    ink('M184,486 L254,484 L254,494 L185,496 Z', DARK, M_NONE, { sw: 4 }))),
  part(PLATE, 'shinL',
    legL(ink('M210,360 C220,348 242,352 246,366 C248,394 236,428 224,460 L188,456 C190,424 198,388 210,360 Z', IVORY, M_NONE,
      { shade: 'M200,350 L222,356 C216,390 208,424 206,464 L184,464 Z', light: 'M238,384 C236,402 230,420 224,438 L220,434 C226,416 230,400 232,384 Z' }),
    line('M232,392 C228,416 218,436 210,452 M206,396 L230,402 M200,418 L225,423', 2.2),
    ink('M188,446 L226,450 L223,461 L186,456 Z', BASE, M_TRIM, { sw: 4 }),
    ink('M202,374 L226,392 L250,376 L244,400 L226,412 L205,398 Z', BASE, M_BASE, { sw: 5, shade: 'M196,370 L222,388 L222,416 L198,404 Z' }),
    ink('M200,352 L226,334 L254,352 L249,380 L228,398 L204,380 Z', IVORY, M_NONE, { shade: 'M194,350 L222,362 L226,402 L196,386 Z', glow: [238, 356, 13], sw: 5 }),
    ink('M200,352 L226,334 L254,352 L252,362 L227,345 L201,363 Z', BASE, M_TRIM, { sw: 4 }))),
  part(ROBE, 'thighL', legL(ink('M224,280 C236,270 256,274 260,290 C262,318 252,350 242,372 C234,382 214,378 212,366 C212,340 214,306 224,280 Z', DARK, M_NONE))),
  part(ROBE, 'footL',
    group('translate(-28 0)', ink('M189,440 L220,442 L223,466 C240,470 258,476 262,490 L186,495 C181,480 184,456 189,440 Z', LEATHER, M_NONE, { shade: 'M178,476 L264,484 L264,500 L178,500 Z' }))),
  part(ROBE, 'shinL',
    legL(ink('M211,360 C220,350 240,352 244,366 C246,394 234,428 222,460 L189,456 C192,424 200,388 211,360 Z', LEATHER, M_NONE, { shade: 'M200,350 L222,356 C216,390 208,424 206,464 L184,464 Z' }),
    ink('M203,384 L245,388 L241,404 L199,400 Z', BASE, M_TRIM, { sw: 4 }))),

  // --- trunk ---
  part('body', 'head', ink('M252,82 L286,92 L288,128 L246,128 Z', SHADE, M_SKIN, { shade: 'M250,84 L290,96 L288,108 L256,104 Z' })),
  part(PLATE, TRUNK,
    ink('M216,130 C232,118 300,116 318,130 L314,184 L300,222 L306,296 L232,296 L236,222 L216,184 Z', DEEP, M_NONE),
    ink('M240,234 L276,246 L304,234 L304,254 L238,254 Z', IVORY, M_NONE, { sw: 5, shade: 'M232,230 L262,238 L262,260 L232,260 Z' }),
    ink('M238,216 L277,230 L308,216 L304,238 L277,249 L240,238 Z', IVORY, M_NONE, { sw: 5, shade: 'M232,210 L262,222 L262,250 L234,244 Z' }),
    ink('M234,196 L277,212 L313,196 L307,219 L277,233 L238,219 Z', IVORY, M_NONE, { sw: 5, shade: 'M230,190 L262,204 L262,232 L234,224 Z' }),
    ink('M212,132 C226,118 248,118 270,126 C290,117 308,120 320,130 C326,156 320,184 312,200 L277,216 L234,200 C220,186 208,160 212,132 Z', IVORY, M_NONE,
      { shade: 'M206,120 L240,122 C230,150 240,184 270,222 L230,210 L204,160 Z', glow: [302, 146, 17] }),
    line('M279,142 L277,214 M242,168 C254,182 266,186 276,186 M280,186 C294,184 306,176 314,164', 2.4),
    ink('M233,190 L277,206 L315,190 L311,201 L277,217 L234,201 Z', BASE, M_TRIM, { sw: 4 }),
    ink('M264,146 L284,136 L300,146 L296,168 L283,180 L268,168 Z', BASE, M_TRIM, { sw: 4, shade: 'M260,144 L283,150 L283,184 L262,170 Z' }),
    gem(283, 157, 7, 11),
    ink('M240,110 L256,120 L278,126 L298,116 L302,106 L314,122 L282,140 L248,134 L230,122 Z', BASE, M_BASE, { sw: 5, shade: 'M228,112 L262,122 L262,146 L228,130 Z' })),
  part(ROBE, TRUNK,
    ink('M214,132 C232,118 300,116 320,132 C322,162 308,192 301,214 L306,272 L230,272 L237,214 C224,192 210,162 214,132 Z', BASE, M_BASE,
      { shade: 'M208,120 L238,124 C234,170 250,210 252,280 L226,280 L206,160 Z' }),
    line('M296,196 C292,214 292,226 294,244 M256,206 C258,220 258,232 256,244'),
    ink('M236,116 L254,118 L280,168 L300,116 L314,122 L290,186 L280,246 L268,246 L268,186 Z', BASE, M_TRIM, { sw: 4, shade: 'M232,112 L248,116 L274,180 L272,250 L262,250 Z' }),
    gem(280, 182, 9, 14)),

  // --- hip armour, over the legs ---
  part(PLATE, 'thighR', legR(ink('M288,264 L308,262 L330,300 L322,320 L304,322 L290,306 Z', IVORY, M_NONE, { shade: 'M284,262 L300,262 L308,326 L286,316 Z' }),
    ink('M330,300 L322,320 L304,322 L290,306 L290,296 L306,311 L318,309 L325,292 Z', BASE, M_TRIM, { sw: 3 }))),
  part(PLATE, 'thighL', legL(ink('M230,262 L264,264 L264,312 L240,328 L212,308 Z', IVORY, M_NONE, { shade: 'M206,262 L240,262 L234,332 L206,312 Z' }),
    ink('M212,308 L240,328 L264,312 L264,300 L240,316 L217,298 Z', BASE, M_TRIM, { sw: 3 }))),
  part(PLATE, 'hips',
    ink('M262,262 L298,262 L302,334 L282,358 L261,334 Z', BASE, M_BASE, { shade: 'M256,262 L276,262 L278,360 L256,340 Z' }),
    ink('M302,334 L282,358 L261,334 L261,322 L282,344 L301,322 Z', BASE, M_TRIM, { sw: 3 }),
    ink('M230,250 L306,250 L308,270 L228,270 Z', LEATHER, M_NONE, { shade: 'M224,262 L312,262 L312,274 L224,274 Z' }),
    ink('M264,248 L294,248 L300,260 L294,274 L264,274 L258,260 Z', BASE, M_TRIM, { sw: 5, shade: 'M256,246 L278,248 L272,276 L256,276 Z' })),
  part(ROBE, 'thighR',
    legR(ink('M272,262 L306,262 C326,300 340,344 346,384 L312,396 L276,388 Z', BASE, M_BASE, { shade: 'M270,260 L292,262 C302,310 308,350 308,400 L270,400 Z' }),
    ink('M346,384 L312,396 L276,388 L275,374 L311,381 L343,370 Z', BASE, M_TRIM, { sw: 3 }))),
  part(ROBE, 'thighL',
    legL(ink('M230,262 L276,262 C276,310 272,352 266,390 L226,400 L184,386 C194,344 212,300 230,262 Z', BASE, M_BASE, { shade: 'M184,250 L240,262 C222,310 212,350 210,402 L176,396 Z' }),
    line('M252,284 C248,320 244,350 238,382'),
    ink('M184,386 L226,400 L266,390 L268,376 L227,385 L188,371 Z', BASE, M_TRIM, { sw: 3 }))),
  part(ROBE, 'hips',
    ink('M266,264 L296,264 L304,390 L286,410 L266,392 Z', SHADE, M_BASE, { shade: 'M260,262 L276,262 L284,414 L260,400 Z' }),
    ink('M304,390 L286,410 L266,392 L266,378 L286,395 L303,376 Z', BASE, M_ACC, { sw: 3 }),
    ink('M228,250 L307,250 L309,274 L226,274 Z', BASE, M_TRIM, { sw: 5, shade: 'M222,264 L312,264 L312,280 L222,280 Z' }),
    gem(282, 262, 10, 11)),

  // --- head ---
  part('body', 'head',
    ink('M248,54 C238,48 234,58 238,68 C241,76 248,78 252,74 Z', BASE, M_SKIN, { sw: 5, shade: 'M236,60 L252,62 L252,80 L236,80 Z' }),
    ink('M246,50 C244,26 262,16 282,18 C302,20 309,36 308,56 C308,68 307,76 303,84 C299,94 293,102 286,104 C276,104 262,96 255,86 C248,76 246,64 246,50 Z', BASE, M_SKIN,
      { shade: 'M240,30 L262,46 C258,66 266,88 292,110 L250,110 L238,60 Z M250,30 L312,34 L312,46 L250,48 Z' }),
    // whites, irises, lashes, brows
    (m) => m ? `<path d="M267,60 L278,61 L277,73 L268,72 Z M293,61 L302,60 L301,72 L294,73 Z" fill="${M_EYE}"/>`
      : `<path d="M262,60 L281,62 L279,73 L265,72 Z M289,62 L305,60 L303,72 L291,73 Z" fill="#ffffff"/>
         <path d="M267,60 L278,61 L277,73 L268,72 Z M293,61 L302,60 L301,72 L294,73 Z" fill="${BASE}"/>
         <path d="M270,62 L275,62 L274.500,70 L270.500,70 Z M296,62 L300,62 L299.500,70 L296.500,70 Z" fill="${INK}"/>
         <circle cx="270" cy="63.500" r="1.800" fill="#fff"/><circle cx="296" cy="63.500" r="1.800" fill="#fff"/>`,
    line('M260,60 L282,61.500 M288,61.500 L306,59', 4),
    line('M259,51 L281,56 M289,56 L306,50', 4.5),
    line('M288,72 L292,81 L286,83', 2.4),
    line('M276,92 L292,91', 3)),
  part('hair_front', 'hair',
    ink('M243,74 L236,58 L224,52 L236,42 L222,28 L240,26 L236,8 L254,14 L262,-6 L276,8 L294,-6 L296,10 L316,8 L308,22 L324,34 L311,40 L312,60 L300,44 L292,56 L282,42 L270,58 L264,44 L254,58 L252,72 Z', BASE, M_HAIR,
      { shade: 'M220,20 L250,34 L256,48 L300,40 L330,60 L300,64 L240,80 L216,60 Z', light: 'M250,24 C266,14 288,14 304,22 L298,28 C284,22 268,22 254,30 Z' }),
    line('M262,8 L266,24 M290,6 L286,24 M246,30 L254,40')),
  part('helm_vanguard_plumed', 'head',
    ink('M239,60 C234,22 258,6 282,8 C308,10 317,32 315,60 L311,92 L292,112 L264,106 L244,88 Z', STEEL, M_NONE,
      { shade: 'M230,20 L254,24 C250,60 258,90 284,116 L240,110 Z', glow: [304, 32, 15] }),
    ink('M262,54 L313,50 L312,66 L264,72 Z', INK, M_NONE, { sw: 5 }),
    (m) => `<path d="M270,60 L284,59 L283,65 L271,66 Z M296,58 L308,57 L307,63 L296,64 Z" fill="${m ? M_ACC : SPEC}"/>`,
    ink('M282,6 L295,8 L298,54 L296,110 L286,112 L284,72 L284,54 Z', BASE, M_TRIM, { sw: 4, shade: 'M278,4 L288,6 L290,114 L280,114 Z' }),
    ink('M238,46 L262,50 L262,62 L240,60 Z', BASE, M_TRIM, { sw: 4 }),
    line('M252,24 C250,40 250,50 252,58 M250,72 L262,100', 2.2),
    line('M268,80 L278,81 M268,88 L278,90 M303,79 L309,77 M302,88 L308,86', 3)),
  part('helm_arcanist_hat', 'head',
    ink('M198,40 C214,22 326,10 350,28 C356,42 326,54 276,58 C228,62 194,54 198,40 Z', SHADE, M_BASE, { shade: 'M190,46 C240,60 320,52 360,34 L360,70 L190,70 Z' }),
    ink('M234,38 C246,6 240,-22 206,-34 C246,-56 292,-26 316,26 C298,42 256,48 234,38 Z', BASE, M_BASE,
      { shade: 'M200,-40 L232,-34 C262,-10 262,20 262,50 L226,50 Z', light: 'M268,-22 C286,-6 296,8 302,20 L294,22 C288,8 278,-6 262,-18 Z' }),
    line('M246,-12 L262,-18 M252,4 L266,0'),
    ink('M236,24 C258,34 292,28 311,14 L317,28 C296,44 256,50 232,40 Z', BASE, M_TRIM, { sw: 4, shade: 'M230,20 L256,30 L254,52 L228,46 Z' }),
    gem(284, 30, 9, 12)),

  // --- near arm: the weapon lies between the arm and the fist ---
  part(PLATE, 'upperArmL', ink('M192,142 C204,128 226,136 226,154 C224,178 212,200 204,216 C194,224 174,220 172,206 C174,184 182,160 192,142 Z', DEEP, M_NONE),
    ink('M184,176 L214,184 L206,206 L176,198 Z', IVORY, M_NONE, { shade: 'M176,172 L194,178 L188,206 L172,204 Z' })),
  part(ROBE, 'upperArmL', ink('M190,140 C204,126 228,134 228,154 C226,178 214,200 206,216 C194,226 172,220 170,206 C172,184 180,158 190,140 Z', BASE, M_BASE, { shade: 'M176,130 L198,138 C190,170 186,200 190,226 L164,220 Z' })),
  part('weapon_vanguard_greatsword', 'sword', group(HELD,
    ink('M26,-13 L206,-13 L250,2 L206,15 L26,15 Z', STEEL, M_NONE, { shade: 'M20,3 L252,3 L206,20 L20,20 Z', light: 'M30,-9 L204,-9 L216,-5 L30,-5 Z' }),
    line('M34,2 L228,2', 2.4),
    gem(62, 2, 10, 5), gem(94, 2, 10, 5), gem(126, 2, 10, 5),
    ink('M-36,-5 L16,-5 L16,7 L-36,7 Z', LEATHER, M_NONE, { shade: 'M-36,2 L16,2 L16,8 L-36,8 Z' }),
    line('M-28,-5 L-24,7 M-18,-5 L-14,7'),
    ink('M14,-8 L8,-34 L24,-30 L34,-10 L34,12 L24,32 L8,36 L14,10 Z', BASE, M_TRIM, { shade: 'M4,2 L36,2 L36,38 L4,38 Z' }),
    gem(24, 1, 6, 8), gem(-42, 1, 8, 9))),
  part('weapon_arcanist_staff', 'sword', group(HELD,
    ink('M-112,-4 L176,-4 L176,6 L-112,6 Z', LEATHER, M_NONE, { shade: 'M-112,2 L176,2 L176,8 L-112,8 Z' }),
    ink('M-126,1 L-112,-8 L-100,1 L-112,10 Z', BASE, M_TRIM, { sw: 5 }),
    ink('M164,-9 L184,-12 L190,1 L184,14 L164,11 Z', BASE, M_TRIM, { sw: 5, shade: 'M160,2 L194,2 L194,16 L160,16 Z' }),
    ink('M184,-10 C176,-44 212,-60 250,-42 C226,-42 210,-30 212,1 C210,32 226,44 250,44 C212,62 176,46 184,12 Z', BASE, M_TRIM, { shade: 'M170,1 L214,1 C212,32 228,44 256,44 L200,70 L170,50 Z' }),
    gem(232, 1, 17, 14))),
  part(PLATE, 'forearmL',
    ink('M168,264 C172,256 192,256 197,264 C201,276 197,290 186,292 C174,292 165,280 168,264 Z', LEATHER, M_NONE, { shade: 'M162,278 L202,278 L198,296 L166,296 Z' }),
    line('M172,276 L194,277 M173,283 L191,284', 2.2),
    ink('M170,200 C180,190 200,194 205,208 C208,226 204,246 200,262 L166,262 C162,240 162,216 170,200 Z', IVORY, M_NONE,
      { shade: 'M158,190 L182,196 C176,220 178,244 182,268 L158,268 Z', light: 'M194,212 C198,224 197,236 195,246 L190,246 C192,234 192,222 189,212 Z' }),
    line('M186,222 L184,250 M166,234 L202,236', 2.2),
    ink('M162,250 L205,250 L202,263 L164,263 Z', BASE, M_TRIM, { sw: 4 }),
    ink('M164,198 L186,184 L211,198 L206,220 L187,230 L166,216 Z', IVORY, M_NONE, { sw: 5, shade: 'M158,196 L184,206 L186,234 L160,222 Z', glow: [198, 202, 10] })),
  part(ROBE, 'forearmL',
    ink('M168,262 C172,254 192,254 196,262 C200,276 196,288 186,290 C174,290 165,278 168,262 Z', BASE, M_SKIN, { shade: 'M162,276 L202,276 L198,296 L166,296 Z' }),
    line('M172,275 L193,276 M173,282 L191,283', 2.2),
    ink('M170,198 C182,188 202,194 206,208 L212,252 C200,268 172,272 146,264 C156,240 162,216 170,198 Z', BASE, M_BASE, { shade: 'M150,190 L182,196 C174,220 172,244 174,274 L140,270 Z' }),
    ink('M146,264 C172,272 200,268 212,252 L210,238 C196,254 174,257 151,250 Z', BASE, M_TRIM, { sw: 4 })),

  // --- near shoulder, on top of everything ---
  part(PLATE, 'torso',
    ink('M160,190 L220,194 L212,216 L172,208 Z', IVORY, M_NONE, { sw: 5, shade: 'M150,180 L188,188 L188,220 L160,214 Z' }),
    ink('M148,170 L232,178 L223,202 L166,194 Z', BASE, M_BASE, { sw: 5, shade: 'M140,164 L188,172 L186,204 L150,200 Z' }),
    ink('M138,146 L242,156 L233,184 L160,176 Z', IVORY, M_NONE, { sw: 5, shade: 'M130,140 L184,150 L184,186 L146,182 Z' }),
    ink('M138,146 L161,175 L233,183 L236,174 L166,166 Z', BASE, M_TRIM, { sw: 3 }),
    ink('M130,120 C150,122 152,98 186,94 C220,90 250,104 252,130 C252,146 248,156 242,164 C210,152 176,150 146,152 Z', IVORY, M_NONE,
      { shade: 'M124,112 L176,98 C168,118 168,136 176,160 L136,160 Z', glow: [214, 112, 18] }),
    ink('M176,112 C196,102 222,104 236,116 L232,140 C214,132 196,130 180,132 Z', BASE, M_BASE, { sw: 4, shade: 'M170,108 L194,106 L192,136 L172,136 Z' }),
    gem(208, 119, 6, 9),
    ink('M130,120 L146,152 C176,150 210,152 242,164 L246,154 C212,141 178,139 152,141 Z', BASE, M_TRIM, { sw: 4, shade: 'M124,116 L176,136 L176,154 L140,156 Z' }),
    ink('M222,102 L238,80 L260,100 L256,132 C250,116 238,106 222,102 Z', BASE, M_TRIM, { sw: 5, shade: 'M216,104 L234,92 L262,122 L256,136 Z' })),
  part(ROBE, 'torso',
    ink('M182,164 C178,130 206,108 246,116 C250,134 244,156 234,178 C216,184 196,178 182,164 Z', BASE, M_BASE, { shade: 'M172,120 L200,122 C196,146 200,166 214,190 L176,186 Z' }),
    ink('M181,150 C196,166 216,172 238,166 L234,180 C214,186 194,180 180,166 Z', BASE, M_TRIM, { sw: 4 }),
    gem(214, 142, 7, 10)),
];
