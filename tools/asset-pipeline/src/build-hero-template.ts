// Draws the two fixed pictures that every item is painted on: the sheet with one numbered cell per part, and the
// base pose. Both use the game's own skeleton and stance, so a change there needs a new run of `pnpm assets:template`.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { KNIGHT_CLIPS } from '../../../apps/client/src/demo/knight-clips.js';
import { PAINTED_TEMPLATE } from '../../../apps/client/src/spine/rigs/knight-rig.js';
import {
  STRIDE, boneIndex, compileClip, createLeg, createSkeleton, sampleClip, solveLeg, updateWorld,
} from '../../../apps/client/src/spine/skeleton.js';

const OUT = '../../docs/hero-art/template';
/** Sheet size in rig units, and pixels per unit. */
const [W, H, PX] = [1280, 720, 2];

const joint = (name: string): readonly [number, number] => {
  const b = PAINTED_TEMPLATE.bones.find(([n]) => n === name)!;
  return [b[2], b[3]];
};
const length = (a: string, b: string): number => Math.hypot(joint(a)[0] - joint(b)[0], joint(a)[1] - joint(b)[1]);
const [UPPER, FORE, THIGH, SHIN] = [length('upperArmL', 'forearmL'), length('forearmL', 'sword'), length('thighL', 'shinL'), length('shinL', 'footL')];

interface Part {
  /** Cell on the sheet: left, top, width, height. */
  cell: readonly [number, number, number, number];
  /** Place of the part's first joint on the sheet. */
  at: readonly [number, number];
  /** Second joint, straight below the first one. */
  to?: number;
  /** Outline around the first joint; dashed parts only show where the item goes. */
  shape: string;
  item?: true;
}
/** An outline written in rig coordinates. */
const rig = (bone: string, d: string): string => `<g transform="translate(${joint(bone).map((v) => -v).join(' ')})"><path d="${d}"/></g>`;
/** Head parts are outlined larger than the hero's head; this brings crown and chin to the painted ones. */
const face = (d: string): string => rig('head', d).replace('<path', '<path transform="translate(330 8) scale(.8) translate(-330 -8)"');
const bar = (top: number, bottom: number, len: number): string =>
  `<path d="M${-top},0 A${top},${top} 0 0 1 ${top},0 L${bottom},${len} A${bottom},${bottom} 0 0 1 ${-bottom},${len} Z"/>`;

export const PARTS: Readonly<Record<string, Part>> = {
  head: { cell: [16, 16, 130, 218], at: [75, 160], shape: face('M308,134 L309,88 C290,78 288,30 314,18 C340,6 362,24 362,48 L369,62 L362,67 C362,84 352,91 338,91 L338,134 Z') },
  hairFront: { cell: [156, 16, 150, 218], at: [225, 160], item: true, shape: face('M296,66 C280,24 304,2 332,6 C358,6 372,26 368,46 L350,38 L340,50 L326,38 L314,64 Z') },
  hairBack: { cell: [316, 16, 150, 218], at: [385, 160], item: true, shape: face('M300,18 C278,34 280,76 290,100 L318,104 L322,30 Z') },
  helm: { cell: [476, 16, 170, 218], at: [555, 160], item: true, shape: face('M298,96 C278,66 286,8 326,4 C364,4 374,36 372,66 L364,98 L336,104 Z') },
  chest: { cell: [656, 16, 200, 218], at: [752, 172], shape: rig('torso', 'M280,104 C300,96 306,94 310,84 L340,84 C342,96 350,100 362,112 L358,168 L350,238 L290,238 L284,168 Z') },
  upperArm: { cell: [866, 16, 170, 218], at: [951, 90], to: UPPER, shape: bar(24, 16, UPPER) },
  forearm: { cell: [1046, 16, 218, 218], at: [1155, 66], to: FORE, shape: `${bar(17, 13, FORE - 16)}<ellipse cy="${FORE}" rx="18" ry="19"/>` },
  belt: { cell: [16, 244, 200, 290], at: [116, 300], item: true, shape: rig('hips', 'M286,220 L352,220 L360,262 L346,262 L346,330 L330,350 L314,330 L314,262 L280,262 Z') },
  coat: { cell: [226, 244, 230, 290], at: [396, 290], item: true, shape: rig('coat', 'M282,240 L330,240 L326,390 L290,414 L262,392 L214,404 L232,330 Z') },
  thigh: { cell: [466, 244, 130, 290], at: [531, 325], to: THIGH, shape: bar(28, 20, THIGH) },
  shin: { cell: [606, 244, 130, 290], at: [671, 325], to: SHIN, shape: bar(20, 13, SHIN) },
  foot: { cell: [746, 244, 140, 290], at: [788, 420], shape: '<path d="M-14,-8 L16,-8 L22,6 C44,10 66,20 70,36 L-22,36 L-20,10 Z"/>' },
  cape: { cell: [896, 244, 368, 290], at: [1204, 274], item: true, shape: '<path d="M-14,-14 L40,-10 L30,230 L-60,250 L-130,214 L-190,226 L-250,150 L-170,90 Z"/>' },
  weapon: { cell: [16, 544, 1248, 160], at: [360, 624], item: true, shape: '<path d="M-70,-8 L16,-8 L16,-36 L32,-36 L32,-20 L330,-20 L372,0 L330,20 L32,20 L32,36 L16,36 L16,8 L-70,8 Z"/>' },
};

const draw = ({ shape, item }: Part): string =>
  `<g fill="${item ? '#dfe3e8' : '#8f969e'}" stroke="#30353b" stroke-width="2" ${item ? 'fill-opacity=".45" stroke-dasharray="7 5"' : ''}>${shape}</g>`;
const ring = (x: number, y: number): string => `<circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="#e00020" stroke-width="2.5"/>`;

const parts = Object.values(PARTS);
parts.forEach(({ cell: [x, y, w, h], at, to = 0 }, i) => {
  assert(x >= 0 && y >= 0 && x + w <= W && y + h <= H, `cell ${i + 1} leaves the sheet`);
  assert(at[0] > x && at[0] < x + w && at[1] > y && at[1] + to < y + h, `joint of cell ${i + 1} is outside`);
  for (const { cell: [a, b, c, d] } of parts.slice(i + 1)) assert(x + w <= a || a + c <= x || y + h <= b || b + d <= y, `cell ${i + 1} overlaps`);
});

const svg = (w: number, h: number, bg: string, body: string, px: number): Buffer =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * px}" height="${h * px}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${bg}"/>${body}</svg>`);

const sheet = parts.map((p, i) => {
  const [x, y, w, h] = p.cell;
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#00b800" stroke-width="2"/>
<text x="${x + 8}" y="${y + 24}" font-family="Arial" font-size="20" font-weight="700" fill="#006a00">${i + 1}</text>
<g transform="translate(${p.at.join(' ')})">${draw(p)}${ring(0, 0)}${p.to ? ring(0, p.to) : ''}</g>`;
}).join('');

// The base pose: the first moment of the game's idle motion.
const s = createSkeleton({ ...PAINTED_TEMPLATE, diffuse: '', mask: '', layers: [] });
const pose = new Float32Array(s.names.length * STRIDE);
sampleClip(compileClip(s, KNIGHT_CLIPS.idle.tracks), 0, pose);
updateWorld(s, pose);
for (const side of ['L', 'R']) solveLeg(s, createLeg(s, `thigh${side}`, `shin${side}`, `foot${side}`), pose);
updateWorld(s, pose);

const spot = (bone: string): readonly [number, number] => {
  const o = boneIndex(s, bone) * 6;
  return [s.world[o + 4]!, s.world[o + 5]!];
};
const turned = (bone: string): number => (Math.atan2(s.world[boneIndex(s, bone) * 6 + 1]!, s.world[boneIndex(s, bone) * 6]!) * 180) / Math.PI;
const put = (part: string, bone: string, angle: number, scale = 1): string =>
  `<g transform="translate(${spot(bone).join(' ')}) rotate(${angle}) scale(${scale})">${draw(PARTS[part]!)}</g>`;
/** Limbs point from their first joint to the next one; the far side reuses the near drawing, a little smaller. */
const limb = (part: string, from: string, to: string): string => {
  const [[ax, ay], [bx, by]] = [spot(from), spot(to)];
  return put(part, from, (Math.atan2(by - ay, bx - ax) * 180) / Math.PI - 90, Math.hypot(bx - ax, by - ay) / PARTS[part]!.to!);
};
// The skeleton has no joint in the far fist; [398, 270] is its place in the rig (FAR.hand in build-knight-demo.ts).
const farFist = turned('forearmR') + (Math.atan2(270 - joint('forearmR')[1], 398 - joint('forearmR')[0]) * 180) / Math.PI - 90;
const leg = (side: string, scale: number): string =>
  limb('thigh', `thigh${side}`, `shin${side}`) + put('foot', `foot${side}`, 0, scale) + limb('shin', `shin${side}`, `foot${side}`);
/** The blade's tilt below level in the base pose; see "Base pose" in docs/ART_DIRECTION.md. */
const TILT = 16;
const figure = [
  put('cape', 'capeA', 0), put('hairBack', 'head', turned('head')),
  limb('upperArm', 'shieldArm', 'forearmR'), put('forearm', 'forearmR', farFist, 0.95),
  leg('R', 0.92), put('coat', 'coat', 0), leg('L', 1),
  put('chest', 'torso', turned('torso')), put('belt', 'hips', turned('hips')),
  put('head', 'head', turned('head')), put('hairFront', 'head', turned('head')),
  put('weapon', 'sword', TILT), limb('upperArm', 'upperArmL', 'forearmL'), limb('forearm', 'forearmL', 'sword'),
].join('');
const joints = ['head', 'upperArmL', 'forearmL', 'sword', 'shieldArm', 'forearmR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'].map((b) => ring(...spot(b))).join('');

mkdirSync(OUT, { recursive: true });
await sharp(svg(W, H, '#00ff00', sheet, PX)).png().toFile(`${OUT}/parts-sheet.png`);
await sharp(svg(760, 540, '#f4f4f4', `<path d="M20,512 H740" stroke="#999" stroke-width="2"/><g transform="translate(300 512)">${figure}${joints}</g>`, PX)).png().toFile(`${OUT}/base-pose.png`);
console.log('hero template written');
