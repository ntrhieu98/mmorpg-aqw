// Cuts wearable items and the plaza out of the concept sheets in aqw-rea-painted/ and writes the /demo
// assets: every item is its own picture, colour mask and JSON, attached to one shared skeleton. shortcut: all but the limbs are hand-placed
// cuts from flattened sheets, replace with separate transparent parts when Muse has drawn them.
import { mkdirSync, writeFileSync } from 'node:fs';
import sharp, { type OverlayOptions } from 'sharp';
import { matteOutBackground } from './alpha-matte.js';

const SHEETS = '../../aqw-rea-painted/handoff-local';
const PARTS = `${SHEETS}/mau-nhan-vat-tach-lop-B.webp`;
const SKILLS = `${SHEETS}/mau-animation-skill-B.webp`;
const LAYERS = `${SHEETS}/mau-map-5-lop-parallax-B.webp`;
/** Transparent arms and legs drawn by Muse, one picture per bone. */
const LIMBS = '../../docs/hero-art/painted/knight-limbs.png';
const OUT = '../../apps/client/public/assets/demo';
const RIG = '../../apps/client/src/spine/rigs/knight-rig.ts';
const GEAR = `${SHEETS}/mau-mot-base-ba-bo-giap-B.webp`;

/** Atlas pixels per rig unit; the file is named @1.5x so that Pixi maps it back. */
const RES = 1.5;
const [W, H] = [600, 512];
const PAD = 4;

type P = readonly [number, number];
type SkinDef = string | { origin: P; axis: P; stops: readonly (readonly [number, string])[] };
interface Part {
  name: string;
  item: string;
  /** Rectangle in the sheet: left, top, width, height. */
  box: readonly [number, number, number, number];
  /** Optional outline in sheet pixels; everything outside is dropped. */
  poly?: readonly P[];
  /** Sheet pixels to rig units, clockwise degrees, and the sheet point that lands on a rig point. */
  scale: number;
  turn?: number;
  from: P;
  to: P;
  skin: SkinDef;
  glow?: boolean;
  sheet?: string;
  /** Alpha from the distance to the parchment instead of a flood fill, for smoke and light. */
  lift?: number;
  /** Kept whole even where its colour is close to the parchment. */
  solid?: readonly P[];
}

// Zoomed working views -> sheet pixels.
const torso = (x: number, y: number): P => [360 + x / 3, 430 + y / 3];
const hero = (x: number, y: number): P => [760 + x / 2, 150 + y / 2];
const map = (f: (x: number, y: number) => P, pts: readonly P[]): P[] => pts.map(([x, y]) => f(x, y));

const BODY = 0.645;
const NEAR = { shoulder: [280, 116], elbow: [275, 188], hand: [331, 270], hip: [298, 238], knee: [272, 350], ankle: [242, 455] } as const;
const FAR = { shoulder: [350, 124], elbow: [345, 190], hand: [398, 270], hip: [334, 238], knee: [363, 342], ankle: [336, 436] } as const;

/** One bone's picture, turned and scaled so that its two painted joints land on the rig's joints. */
function limb(name: string, skin: string, box: Part['box'], [a, b]: readonly [P, P], [A, B]: readonly [P, P], poly?: readonly P[]): Part {
  const angle = (p: P, q: P): number => (Math.atan2(q[1] - p[1], q[0] - p[0]) * 180) / Math.PI;
  const length = (p: P, q: P): number => Math.hypot(q[0] - p[0], q[1] - p[1]);
  return { name, item: 'armor_dawnguard', sheet: LIMBS, box, poly, scale: length(A, B) / length(a, b), turn: angle(A, B) - angle(a, b), from: a, to: A, skin };
}

/** The sheet paints elbow and knee guards on both sides of the joint; only the lower ones are kept. */
const upperArm = (dx: number): P[] => shift(dx, [[95, 95], [430, 95], [430, 320], [330, 480], [285, 530], [262, 552], [236, 505], [205, 455], [165, 432], [140, 420], [95, 330]]);
const thigh = (dx: number): P[] => shift(dx, [[100, 785], [370, 785], [362, 1150], [345, 1225], [300, 1262], [235, 1275], [150, 1265], [100, 1000]]);
const shift = (dx: number, pts: readonly P[]): P[] => pts.map(([x, y]) => [x + dx, y]);
const arm = (side: string, dx: number, J: typeof NEAR | typeof FAR, upper: string, lower: string): Part[] => [
  limb(`upperArm${side}`, upper, [100 + dx, 95, 330, 520], [[290 + dx, 215], [215 + dx, 500]], [J.shoulder, J.elbow], upperArm(dx)),
  limb(`forearm${side}`, lower, [495 + dx - (dx && 10), 235, 275, 520], [[605 + dx - (dx && 10), 320], [705 + dx - (dx && 10), 665]], [J.elbow, J.hand]),
];
const leg = (side: string, dx: number, J: typeof NEAR | typeof FAR, bone: string): Part[] => {
  const low = dx && dx - 38; // the far shin and foot stand closer together on the sheet
  const shin = limb(`shin${side}`, `shin${bone}`, [545 + low, 785, 225, 525], [[660 + low, 890], [635 + low, 1240]], [J.knee, J.ankle]);
  return [
    limb(`thigh${side}`, `thigh${bone}`, [105 + dx, 785, 260, 560], [[245 + dx, 845], [265 + dx, 1235]], [J.hip, J.knee], thigh(dx)),
    { ...shin, name: `foot${side}`, box: [885 + low, 1115, 325, 215], turn: 0, from: [965 + low, 1185], to: J.ankle, skin: `foot${bone}` },
    shin,
  ];
};

const BLADE: readonly P[] = [[1326, 893], [1345, 920], [1380, 953], [1406, 976], [1440, 1006], [1480, 1045], [1500, 1062], [1520, 1089], [1530, 1104], [1541, 1125], [1515, 1116], [1477, 1096], [1458, 1079], [1430, 1051], [1400, 1023], [1376, 1000], [1350, 976], [1322, 951], [1300, 933], [1288, 920]];

// Back to front.
const parts: Part[] = [
  {
    name: 'cape', item: 'cape_dawnguard', box: [120, 120, 490, 440],
    poly: [[120, 120], [485, 120], [485, 236], [540, 246], [610, 275], [610, 360], [540, 430], [360, 435], [300, 560], [120, 560]],
    scale: 0.7, turn: -24, from: [572, 305], to: [292, 98],
    skin: { origin: [285, 105], axis: [-0.78, 0.62], stops: [[10, 'torso'], [70, 'capeA'], [160, 'capeB'], [260, 'capeC']] },
  },
  ...arm('Far', 730, FAR, 'shieldArm', 'forearmR'),
  ...leg('Far', 1190, FAR, 'R'),
  {
    name: 'coat', item: 'armor_dawnguard', box: [770, 520, 170, 220], scale: 0.8,
    poly: map(hero, [[372, 768], [335, 775], [225, 822], [120, 875], [40, 940], [25, 1000], [50, 1080], [110, 985], [205, 1175], [300, 1012], [343, 905], [335, 880], [312, 868], [345, 800]]),
    from: hero(360, 775), to: [287, 262],
    skin: { origin: [287, 262], axis: [-0.62, 0.78], stops: [[10, 'hips'], [110, 'coat']] },
  },
  ...leg('Near', 0, NEAR, 'L'),
  {
    name: 'head', item: 'body_hero', box: [735, 25, 205, 215], scale: 0.44, from: [875, 195], to: [341, 82],
    skin: { origin: [330, 60], axis: [-0.8, -0.6], stops: [[12, 'head'], [62, 'hair']] },
  },
  {
    name: 'torso', item: 'armor_dawnguard', box: [352, 440, 210, 365], scale: BODY,
    poly: map(torso, [[-20, 40], [600, 40], [600, 700], [575, 990], [520, 1010], [500, 900], [400, 850], [375, 960], [340, 970], [312, 930], [308, 868], [245, 890], [178, 980], [110, 925], [40, 860], [100, 700], [130, 540], [20, 300]]),
    from: torso(335, 780), to: [328, 219],
    skin: { origin: [0, 0], axis: [0, 1], stops: [[185, 'torso'], [222, 'hips']] },
  },
  {
    name: 'tabard', item: 'armor_dawnguard', box: [1040, 435, 65, 150], scale: 0.75,
    poly: map(hero, [[590, 585], [640, 600], [662, 690], [670, 780], [638, 852], [582, 768], [578, 680]]),
    from: hero(610, 600), to: [349, 225],
    skin: { origin: [349, 228], axis: [0, 1], stops: [[8, 'hips'], [90, 'tabard']] },
  },
  {
    name: 'sword', item: 'weapon_dawnblade', box: [1155, 770, 400, 365], scale: 0.85, glow: true,
    poly: [[1156, 776], [1172, 772], [1196, 790], [1240, 838], [1282, 812], [1306, 816], [1308, 838], [1292, 868], [1313, 876], ...BLADE, [1280, 917], [1262, 902], [1246, 892], [1234, 912], [1208, 914], [1210, 888], [1238, 862], [1222, 846], [1176, 806], [1156, 802]],
    solid: BLADE,
    // Held right behind the guard, so that the grip balances the blade.
    from: [1226, 838], to: [331, 270], skin: 'sword',
  },
  // The grip is hidden by the fist, so only guard and blade are cut.
  { name: 'fang', item: 'weapon_voidfang', sheet: GEAR, box: [1826, 636, 222, 232], poly: [[1838, 652], [1866, 640], [1894, 660], [1935, 690], [2048, 760], [2048, 866], [1960, 850], [1860, 740], [1826, 690]], scale: 1.18, turn: 6, from: [1842, 656], to: [325, 262], skin: 'sword', lift: 45 },
  ...arm('Near', 0, NEAR, 'upperArmL', 'forearmL'),
];

const polyMask = (part: Part, poly: readonly P[]): Buffer => Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${part.box[2]}" height="${part.box[3]}"><polygon points="${poly.map(([x, y]) => `${x - part.box[0]},${y - part.box[1]}`).join(' ')}"/></svg>`,
);

interface Cut { data: Buffer; width: number; height: number; x: number; y: number }

async function trimmed(png: Buffer, x: number, y: number): Promise<Cut> {
  const { data, info } = await sharp(png).trim({ background: '#0000', threshold: 4 }).png().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, x: x - (info.trimOffsetLeft ?? 0) / RES, y: y - (info.trimOffsetTop ?? 0) / RES };
}

async function cut(part: Part): Promise<Cut> {
  const [left, top, width, height] = part.box;
  const raw = await sharp(part.sheet ?? PARTS).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer();
  // Limbs are already transparent; what is left of the green screen in their edges turns neutral.
  if (part.sheet === LIMBS) for (let i = 0; i < raw.length; i += 4) raw[i + 1] = Math.min(raw[i + 1]!, Math.max(raw[i]!, raw[i + 2]!));
  const matte = part.sheet === LIMBS ? { data: raw } : part.lift
    ? { data: liftAlpha(raw, part.lift, [250, 236, 212]) }
    : matteOutBackground({ data: raw, width, height }, { bg: [249, 230, 199], tolerance: 26, removeInteriorIslands: false });
  if (part.solid) {
    const solid = await sharp(polyMask(part, part.solid)).ensureAlpha().raw().toBuffer();
    for (let i = 3; i < solid.length; i += 4) matte.data[i] = Math.max(matte.data[i]!, solid[i]!);
  }
  let img = await sharp(matte.data, { raw: { width, height, channels: 4 } })
    .composite(part.poly ? [{ input: polyMask(part, part.poly), blend: 'dest-in' }] : []).png().toBuffer();
  let origin: P = [left, top];
  if (part.glow) {
    const m = 40;
    const blade = await sharp(img).extend({ top: m, bottom: m, left: m, right: m, background: '#0000' }).png().toBuffer();
    const { data, info } = await sharp(blade).blur(9).raw().toBuffer({ resolveWithObject: true });
    for (let i = 0; i < data.length; i += 4) {
      const x = (i / 4) % info.width;
      data.set([90, 150, 255, Math.round(data[i + 3]! * 0.85 * Math.max(0, Math.min(1, (x - 170) / 60)))], i);
    }
    img = await sharp(data, { raw: { width: info.width, height: info.height, channels: 4 } }).composite([{ input: blade }]).png().toBuffer();
    origin = [left - m, top - m];
  }
  const k = part.scale * RES;
  const meta = await sharp(img).metadata();
  const [w, h] = [Math.round(meta.width! * k), Math.round(meta.height! * k)];
  const scaled = await sharp(img).resize(w, h, { fit: 'fill' }).png().toBuffer();
  const turn = part.turn ?? 0;
  const { data, info } = await sharp(scaled).rotate(turn, { background: '#0000' }).png().toBuffer({ resolveWithObject: true });
  // The picture turns around its centre.
  const [ax, ay] = [(part.from[0] - origin[0]) * k - w / 2, (part.from[1] - origin[1]) * k - h / 2];
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const px = info.width / 2 + ax * c - ay * s;
  const py = info.height / 2 + ax * s + ay * c;
  return trimmed(data, part.to[0] - px / RES, part.to[1] - py / RES);
}

/** Mask colours of the six player colours; must match the ids in spine/recolor-shader.ts. */
const ID = { base: [255, 0, 0], trim: [0, 255, 0], acc: [0, 0, 255], hair: [255, 255, 0], skin: [255, 0, 255], eye: [0, 255, 255] } as const;

/** Which player colour a painted pixel follows, judged by its hue; leather, ink and gems keep their paint. */
function channelOf(part: Part, sx: number, sy: number, r: number, g: number, b: number): keyof typeof ID | null {
  if (part.name === 'sword' || part.name === 'fang') return null;
  const max = Math.max(r, g, b) / 255;
  const delta = max - Math.min(r, g, b) / 255;
  const sat = max === 0 ? 0 : delta / max;
  if (part.name === 'head') {
    if (((sx - 881) / 7) ** 2 + ((sy - 133) / 6) ** 2 < 1) return sat < 0.35 && max > 0.6 ? null : 'eye';
    const face = sx > 818 && sy > 108 && (max > 0.72 || sy > 195 || (sx > 845 && sy > 160));
    return face ? 'skin' : 'hair';
  }
  // The shadows of the cape are painted purple, so everything but its gold hem follows one colour.
  const cape = part.name === 'cape';
  const hue = delta === 0 ? 0 : (((max === r / 255 ? (g - b) / 255 / delta : max === g / 255 ? 2 + (b - r) / 255 / delta : 4 + (r - g) / 255 / delta) * 60) + 360) % 360;
  if (max < (cape ? 0.12 : 0.24)) return null;
  if (!cape && (hue < 17 || hue > 335) && sat > 0.68 && max > 0.4) return 'acc';
  if (hue >= 22 && hue < 55 && sat > 0.46 && max > 0.42) return 'trim';
  if (cape) return 'acc';
  return sat < 0.42 && max > 0.36 ? 'base' : null;
}

async function maskOf(part: Part, c: Cut): Promise<Buffer> {
  const { data } = await sharp(c.data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const out = Buffer.alloc(c.width * c.height * 3);
  for (let i = 0; i < c.width * c.height; i++) {
    if (data[i * 4 + 3]! < 8) continue;
    const sx = part.from[0] + (c.x + (i % c.width) / RES - part.to[0]) / part.scale;
    const sy = part.from[1] + (c.y + Math.floor(i / c.width) / RES - part.to[1]) / part.scale;
    const id = channelOf(part, sx, sy, data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!);
    if (id) out.set(ID[id], i * 3);
  }
  return sharp(out, { raw: { width: c.width, height: c.height, channels: 3 } }).median(3).png().toBuffer();
}

async function buildItems(): Promise<void> {
  const cuts = await Promise.all(parts.map(cut));
  const n = (v: number): number => Math.round(v * 100) / 100;
  for (const id of new Set(parts.map((p) => p.item))) {
    const own = parts.map((_, i) => i).filter((i) => parts[i]!.item === id).sort((a, b) => cuts[b]!.height - cuts[a]!.height);
    const at = new Map<number, P>();
    let [x, y, row, width] = [PAD, PAD, 0, 0];
    for (const i of own) {
      const c = cuts[i]!;
      if (x + c.width + PAD > 768) [x, y, row] = [PAD, y + row + PAD * 2, 0];
      at.set(i, [x, y]);
      x += c.width + PAD * 2;
      width = Math.max(width, x - PAD);
      row = Math.max(row, c.height);
    }
    const sheet = (bg: string, inputs: readonly Buffer[]) =>
      sharp({ create: { width, height: y + row + PAD, channels: 4, background: bg } })
        .composite(own.map((i, k) => ({ input: inputs[k]!, left: at.get(i)![0], top: at.get(i)![1] }))).png();
    await sheet('#0000', own.map((i) => cuts[i]!.data)).toFile(`${OUT}/items/${id}@1.5x.png`);
    await sheet('#000', await Promise.all(own.map((i) => maskOf(parts[i]!, cuts[i]!)))).toFile(`${OUT}/items/${id}_mask@1.5x.png`);
    const layers = own.sort((a, b) => a - b).map((i) => {
      const c = cuts[i]!;
      // `z` is the place of the layer in the whole dressed hero, back to front.
      return { z: i, src: [c.x, c.y, c.width / RES, c.height / RES].map(n), at: at.get(i)!.map((v) => n(v / RES)), skin: parts[i]!.skin };
    });
    writeFileSync(`${OUT}/items/${id}.json`, `{\n  "layers": [\n${layers.map((l) => `    ${JSON.stringify(l)}`).join(',\n')}\n  ]\n}\n`);
  }
  writeFileSync(RIG, `// Generated by tools/asset-pipeline/src/build-knight-demo.ts: the skeleton every painted item is drawn for.
import type { RigData } from '../skeleton.js';

export const PAINTED_TEMPLATE: Pick<RigData, 'width' | 'height' | 'bones'> = {
  width: ${W},
  height: ${H},
  bones: [
    ['root', null, 300, 491],
    ['hips', 'root', 316, 236],
    ['torso', 'hips', 314, 205],
    ['head', 'torso', 322, 92],
    ['hair', 'head', 318, 45],
    ['capeA', 'torso', 285, 105],
    ['capeB', 'capeA', 230, 150],
    ['capeC', 'capeB', 160, 205],
    ['upperArmL', 'torso', 280, 116],
    ['forearmL', 'upperArmL', 275, 188],
    ['sword', 'forearmL', 331, 270],
    ['shieldArm', 'torso', 350, 124],
    ['forearmR', 'shieldArm', 345, 190],
    ['coat', 'hips', 287, 262],
    ['tabard', 'hips', 349, 228],
    ['thighL', 'hips', 298, 238],
    ['shinL', 'thighL', ${NEAR.knee.join(', ')}],
    ['footL', 'root', 242, 455],
    ['thighR', 'hips', 334, 238],
    ['shinR', 'thighR', ${FAR.knee.join(', ')}],
    ['footR', 'root', 336, 436],
  ],
};
`);
}

/** Turns "how far from parchment" into alpha and removes the parchment from what is left. */
function liftAlpha(data: Buffer, full: number, bg: readonly [number, number, number], from = 16): Buffer {
  for (let i = 0; i < data.length; i += 4) {
    const d = Math.hypot(data[i]! - bg[0], data[i + 1]! - bg[1], data[i + 2]! - bg[2]);
    const a = Math.max(0, Math.min(1, (d - from) / full));
    for (let k = 0; k < 3; k++) data[i + k] = a === 0 ? 0 : Math.max(0, Math.min(255, (data[i + k]! - bg[k]! * (1 - a)) / a));
    data[i + 3] = Math.round(a * 255);
  }
  return data;
}

async function liftGlow(sheet: string, box: readonly [number, number, number, number], outline: readonly P[] | null, full: number, out: string): Promise<void> {
  const [left, top, width, height] = box;
  const raw = await sharp(sheet).extract({ left, top, width, height }).ensureAlpha().raw().toBuffer();
  const data = liftAlpha(raw, full, [raw[0]!, raw[1]!, raw[2]!]);
  const mask = outline && Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><filter id="b"><feGaussianBlur stdDeviation="3"/></filter><polygon filter="url(#b)" points="${outline.map(([x, y]) => `${x - left},${y - top}`).join(' ')}"/></svg>`);
  await sharp(data, { raw: { width, height, channels: 4 } }).composite(mask ? [{ input: mask, blend: 'dest-in' }] : []).png().toFile(out);
}

/** Skyline of the plaza buildings in plaza pixels; the hills and the castle above it are a farther layer. */
const SKYLINE: readonly P[] = [
  [0, 166], [305, 166], [300, 190], [275, 215], [262, 240], [330, 226], [350, 210], [357, 228], [380, 302], [390, 308], [410, 303], [435, 293], [452, 284], [470, 304], [510, 324], [550, 346],
  [575, 342], [592, 338], [605, 358], [612, 388], [622, 362], [640, 330], [662, 334], [690, 342], [702, 328], [740, 323], [760, 346], [780, 338], [810, 332], [850, 328], [865, 322],
  [890, 336], [930, 328], [960, 328], [972, 346], [982, 326], [992, 312], [1012, 303], [1050, 303], [1090, 292], [1140, 287], [1178, 272], [1196, 303], [1212, 310], [1250, 306], [1252, 292], [1285, 290],
  [1296, 308], [1302, 342], [1332, 338], [1370, 322], [1410, 332], [1450, 322], [1470, 332], [1478, 312], [1490, 278], [1505, 228], [1515, 220], [1518, 198], [1522, 178], [1534, 178], [1540, 218], [1570, 226],
  [1640, 223], [1650, 166], [1752, 166],
];
/** Paving below the fountain: source rows, and the rows they are spread over so that it comes nearer. */
const [PAVING, PAVING_OUT] = [95, 160];

/** Splits the plaza sheet into hills and plaza, which scroll at different speeds. */
async function buildPlaza(): Promise<void> {
  // The four strips continue one another; each is feathered over the one below it.
  const strips: readonly P[] = [[16, 192], [258, 180], [492, 182], [731, 170]];
  const [left, width, lap] = [150, 1752, 26];
  const height = strips.reduce((sum, [, h]) => sum + h - lap, lap);
  let y = height;
  const layers: OverlayOptions[] = [];
  for (const [top, h] of [...strips].reverse()) {
    y -= h;
    const fade = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${h}"><linearGradient id="g" x2="0" y2="1"><stop offset="${1 - lap / h}"/><stop offset="1" stop-opacity="0"/></linearGradient><rect width="100%" height="100%" fill="${layers.length ? 'url(#g)' : '#000'}"/></svg>`);
    layers.push({ input: await sharp(LAYERS).extract({ left, top, width, height: h }).ensureAlpha().composite([{ input: fade, blend: 'dest-in' }]).png().toBuffer(), left: 0, top: y });
    y += lap;
  }
  const flat = await sharp({ create: { width, height, channels: 3, background: '#000' } }).composite(layers).removeAlpha().raw().toBuffer();
  const near = await sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><filter id="b"><feGaussianBlur stdDeviation="1.5"/></filter><polygon filter="url(#b)" points="${[...SKYLINE, [width + 9, 166], [width + 9, height + 9], [-9, height + 9], [-9, 166]].map((p) => p.join(',')).join(' ')}"/></svg>`))
    .ensureAlpha().extractChannel(3).raw().toBuffer();

  // Hills: the colours just above the skyline continue downwards, so scrolling never shows a second wall.
  const farHeight = 420;
  const far = Buffer.from(flat.subarray(0, width * farHeight * 3));
  const hidden = Buffer.alloc(width * farHeight);
  for (let x = 0; x < width; x++) {
    let edge = 0;
    while (edge < farHeight && near[edge * width + x]! < 8) edge++;
    const from = Math.max(0, edge - 6);
    for (let row = from; row < farHeight; row++) {
      far.copyWithin((row * width + x) * 3, (from * width + x) * 3, (from * width + x) * 3 + 3);
      hidden[row * width + x] = 255;
    }
  }
  const raw = (channels: 1 | 3) => ({ raw: { width, height: farHeight, channels } });
  const soft = await sharp(hidden, raw(1)).blur(3).extractChannel(0).raw().toBuffer();
  const haze = await sharp(await sharp(far, raw(3)).blur(9).raw().toBuffer(), raw(3)).joinChannel(soft, raw(1)).png().toBuffer();
  await sharp(far, raw(3)).composite([{ input: haze }]).webp({ quality: 92 }).toFile(`${OUT}/plaza-far.webp`);

  const solid = height - PAVING;
  const outHeight = solid + PAVING_OUT;
  const out = Buffer.alloc(width * outHeight * 4);
  for (let row = 0; row < outHeight; row++) {
    const t = Math.max(0, (row - solid) / PAVING_OUT);
    const sy = Math.min(height - 1.001, row < solid ? row : solid + (PAVING * (0.85 * t - 0.255 * t * t)) / 0.595);
    const zoom = 1 + 0.15 * t * t; // more would smear the grass at both ends
    const [y0, fy] = [Math.floor(sy), sy % 1];
    for (let x = 0; x < width; x++) {
      const sx = (x - width / 2) / zoom + width / 2;
      const [x0, fx] = [Math.min(width - 2, Math.floor(sx)), sx % 1];
      const o = (row * width + x) * 4;
      const i = y0 * width + x0;
      const down = fy ? width : 0;
      for (let k = 0; k < 3; k++) {
        const at = (n: number): number => flat[n * 3 + k]!;
        out[o + k] = (at(i) * (1 - fx) + at(i + 1) * fx) * (1 - fy) + (at(i + down) * (1 - fx) + at(i + down + 1) * fx) * fy;
      }
      out[o + 3] = near[i]!;
    }
  }
  await sharp(out, { raw: { width, height: outHeight, channels: 4 } }).webp({ quality: 92 }).toFile(`${OUT}/plaza.webp`);
}

/** The middle of the front strip and its mirror image: its ends hold pillars and twigs that the sheet cuts off. */
async function buildFront(): Promise<void> {
  const [width, height] = [960, 140];
  const raw = await sharp(LAYERS).extract({ left: 500, top: 1000, width, height }).ensureAlpha().raw().toBuffer();
  // A high start leaves out the pale haze around the blurred leaves.
  const grass = await sharp(liftAlpha(raw, 90, [250, 237, 212], 70), { raw: { width, height, channels: 4 } }).png().toBuffer();
  await sharp({ create: { width: width * 2, height, channels: 4, background: '#0000' } })
    .composite([{ input: grass, left: 0, top: 0 }, { input: await sharp(grass).flop().toBuffer(), left: width, top: 0 }])
    .png().toFile(`${OUT}/plaza-front.png`);
}

mkdirSync(`${OUT}/items`, { recursive: true });
await buildItems();
await liftGlow(SKILLS, [1690, 40, 240, 215], [[1690, 50], [1800, 40], [1925, 70], [1925, 200], [1800, 250], [1690, 250], [1690, 222], [1790, 200], [1822, 165], [1838, 150], [1822, 110], [1780, 85], [1690, 80]], 70, `${OUT}/crescent.png`);
await liftGlow(PARTS, [1360, 130, 400, 290], null, 60, `${OUT}/ring.png`);
await buildPlaza();
await buildFront();
console.log('knight demo assets written');
