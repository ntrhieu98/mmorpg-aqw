// The fixed sheet that Muse paints items on: its cells, and where each part goes on the game's skeleton.
import assert from 'node:assert/strict';
import { HEAD_SIZE, KNIGHT_CLIPS } from '../../../apps/client/src/demo/knight-clips.js';
import { PAINTED_TEMPLATE } from '../../../apps/client/src/spine/rigs/knight-rig.js';
import {
  STRIDE, boneIndex, compileClip, createLeg, createSkeleton, sampleClip, solveLeg, updateWorld, type SkinDef,
} from '../../../apps/client/src/spine/skeleton.js';

/** Sheet size in rig units, and pixels per unit. */
export const [W, H, PX] = [1280, 720, 2] as const;
export type P = readonly [number, number];
export type Slot = 'body' | 'hair' | 'helm' | 'armor' | 'cape' | 'weapon';

export const joint = (name: string): P => {
  const b = PAINTED_TEMPLATE.bones.find(([n]) => n === name)!;
  return [b[2], b[3]];
};
const length = (a: string, b: string): number => Math.hypot(joint(a)[0] - joint(b)[0], joint(a)[1] - joint(b)[1]);
const [UPPER, FORE, THIGH, SHIN] = [length('upperArmL', 'forearmL'), length('forearmL', 'sword'), length('thighL', 'shinL'), length('shinL', 'footL')];

/** The skeleton has no joint in the far fist. */
const FAR_FIST: P = [398, 270];
const HAIR: SkinDef = { origin: [330, 60], axis: [-0.8, -0.6], stops: [[12, 'head'], [62, 'hair']] };

/** One use of a part in the dressed hero. */
export interface Place {
  /** Back to front in the whole hero. */
  z: number;
  /** The part's first joint lies on this bone's joint. */
  bone: string;
  /** Limbs: the rig point their second joint lands on. */
  aim?: P;
  /** The part is painted as it looks in the base pose, turned by these degrees, whatever its bone does there. */
  tilt?: number;
  scale?: number;
  /** Bends between bones; without it the part is stiff. */
  skin?: SkinDef;
}

export interface Part {
  slot: Slot;
  places: readonly Place[];
  /** Cell on the sheet: left, top, width, height. */
  cell: readonly [number, number, number, number];
  /** Place of the part's first joint on the sheet. */
  at: P;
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
  head: {
    slot: 'body', cell: [16, 16, 130, 218], at: [75, 160], shape: face('M308,134 L309,88 C290,78 288,30 314,18 C340,6 362,24 362,48 L369,62 L362,67 C362,84 352,91 338,91 L338,134 Z'),
    places: [{ z: 10, bone: 'head' }],
  },
  hairFront: {
    slot: 'hair', cell: [156, 16, 150, 218], at: [225, 160], item: true, shape: face('M296,66 C280,24 304,2 332,6 C358,6 372,26 368,46 L350,38 L340,50 L326,38 L314,64 Z'),
    places: [{ z: 10.5, bone: 'head', skin: HAIR }],
  },
  hairBack: {
    slot: 'hair', cell: [316, 16, 150, 218], at: [385, 160], item: true, shape: face('M300,18 C278,34 280,76 290,100 L318,104 L322,30 Z'),
    places: [{ z: 0.5, bone: 'head', skin: HAIR }],
  },
  helm: {
    slot: 'helm', cell: [476, 16, 170, 218], at: [555, 160], item: true, shape: face('M298,96 C278,66 286,8 326,4 C364,4 374,36 372,66 L364,98 L336,104 Z'),
    places: [{ z: 10.7, bone: 'head' }],
  },
  chest: {
    slot: 'armor', cell: [656, 16, 200, 218], at: [752, 172], shape: rig('torso', 'M280,104 C300,96 306,94 310,84 L340,84 C342,96 350,100 362,112 L358,168 L350,238 L290,238 L284,168 Z'),
    places: [{ z: 11, bone: 'torso', skin: { origin: [0, 0], axis: [0, 1], stops: [[185, 'torso'], [222, 'hips']] } }],
  },
  upperArm: {
    slot: 'armor', cell: [866, 16, 170, 218], at: [951, 90], to: UPPER, shape: bar(24, 16, UPPER),
    places: [{ z: 15, bone: 'upperArmL', aim: joint('forearmL') }, { z: 1, bone: 'shieldArm', aim: joint('forearmR') }],
  },
  forearm: {
    slot: 'armor', cell: [1046, 16, 218, 218], at: [1155, 66], to: FORE, shape: `${bar(17, 13, FORE - 16)}<ellipse cy="${FORE}" rx="18" ry="19"/>`,
    places: [{ z: 16, bone: 'forearmL', aim: joint('sword') }, { z: 2, bone: 'forearmR', aim: FAR_FIST }],
  },
  belt: {
    slot: 'armor', cell: [16, 244, 200, 290], at: [116, 300], item: true, shape: rig('hips', 'M286,220 L352,220 L360,262 L346,262 L346,330 L330,350 L314,330 L314,262 L280,262 Z'),
    places: [{ z: 12, bone: 'hips', skin: { origin: [349, 228], axis: [0, 1], stops: [[8, 'hips'], [90, 'tabard']] } }],
  },
  coat: {
    slot: 'armor', cell: [226, 244, 230, 290], at: [396, 290], item: true, shape: rig('coat', 'M282,240 L330,240 L326,390 L290,414 L262,392 L214,404 L232,330 Z'),
    places: [{ z: 6, bone: 'coat', tilt: 0, skin: { origin: [287, 262], axis: [-0.62, 0.78], stops: [[10, 'hips'], [110, 'coat']] } }],
  },
  thigh: {
    slot: 'armor', cell: [466, 244, 130, 290], at: [531, 325], to: THIGH, shape: bar(28, 20, THIGH),
    places: [{ z: 7, bone: 'thighL', aim: joint('shinL') }, { z: 3, bone: 'thighR', aim: joint('shinR') }],
  },
  shin: {
    slot: 'armor', cell: [606, 244, 130, 290], at: [671, 325], to: SHIN, shape: bar(20, 13, SHIN),
    places: [{ z: 9, bone: 'shinL', aim: joint('footL') }, { z: 5, bone: 'shinR', aim: joint('footR') }],
  },
  foot: {
    slot: 'armor', cell: [746, 244, 140, 290], at: [788, 420], shape: '<path d="M-14,-8 L16,-8 L22,6 C44,10 66,20 70,36 L-22,36 L-20,10 Z"/>',
    places: [{ z: 8, bone: 'footL' }, { z: 4, bone: 'footR', scale: 0.92 }],
  },
  cape: {
    slot: 'cape', cell: [896, 244, 368, 290], at: [1204, 274], item: true, shape: '<path d="M-14,-14 L40,-10 L30,230 L-60,250 L-130,214 L-190,226 L-250,150 L-170,90 Z"/>',
    places: [{ z: 0, bone: 'capeA', tilt: 0, skin: { origin: [285, 105], axis: [-0.78, 0.62], stops: [[10, 'torso'], [70, 'capeA'], [160, 'capeB'], [260, 'capeC']] } }],
  },
  weapon: {
    slot: 'weapon', cell: [16, 544, 1248, 160], at: [360, 624], item: true, shape: '<path d="M-70,-8 L16,-8 L16,-36 L32,-36 L32,-20 L330,-20 L372,0 L330,20 L32,20 L32,36 L16,36 L16,8 L-70,8 Z"/>',
    places: [{ z: 13, bone: 'sword', tilt: 16 }],
  },
};

const draw = ({ shape, item }: Part, paint?: string): string => paint ? `<g fill="${paint}" stroke="#30353b" stroke-width="2">${shape}</g>` :
  `<g fill="${item ? '#dfe3e8' : '#8f969e'}" stroke="#30353b" stroke-width="2" ${item ? 'fill-opacity=".45" stroke-dasharray="7 5"' : ''}>${shape}</g>`;
export const ring = (x: number, y: number): string => `<circle cx="${x}" cy="${y}" r="5" fill="#fff" stroke="#e00020" stroke-width="2.5"/>`;

const parts = Object.values(PARTS);
parts.forEach(({ cell: [x, y, w, h], at, to = 0 }, i) => {
  assert(x >= 0 && y >= 0 && x + w <= W && y + h <= H, `cell ${i + 1} leaves the sheet`);
  assert(at[0] > x && at[0] < x + w && at[1] > y && at[1] + to < y + h, `joint of cell ${i + 1} is outside`);
  for (const { cell: [a, b, c, d] } of parts.slice(i + 1)) assert(x + w <= a || a + c <= x || y + h <= b || b + d <= y, `cell ${i + 1} overlaps`);
});

export const svg = (w: number, h: number, bg: string, body: string, px: number): Buffer =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${w * px}" height="${h * px}" viewBox="0 0 ${w} ${h}"><rect width="100%" height="100%" fill="${bg}"/>${body}</svg>`);

/** The sheet for the painter. With `paint`, a finished one instead: every part filled with that colour, no guides. */
export const sheetSvg = (paint?: string): Buffer => svg(W, H, '#00ff00', parts.map((p, i) => {
  const [x, y, w, h] = p.cell;
  const guide = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="#00b800" stroke-width="2"/>
<text x="${x + 8}" y="${y + 24}" font-family="Arial" font-size="20" font-weight="700" fill="#006a00">${i + 1}</text>`;
  const rings = ring(0, 0) + (p.to ? ring(0, p.to) : '');
  return `${paint ? '' : guide}<g transform="translate(${p.at.join(' ')})">${draw(p, paint)}${paint ? '' : rings}</g>`;
}).join(''), PX);

/** The base pose: the first moment of the game's idle motion. */
const s = createSkeleton({ ...PAINTED_TEMPLATE, diffuse: '', mask: '', layers: [] });
const pose = new Float32Array(s.names.length * STRIDE);
sampleClip(compileClip(s, KNIGHT_CLIPS.idle.tracks), 0, pose);
updateWorld(s, pose);
for (const side of ['L', 'R']) solveLeg(s, createLeg(s, `thigh${side}`, `shin${side}`, `foot${side}`), pose);
updateWorld(s, pose);

export const spot = (bone: string): P => {
  const o = boneIndex(s, bone) * 6;
  return [s.world[o + 4]!, s.world[o + 5]!];
};
const turned = (bone: string): number => (Math.atan2(s.world[boneIndex(s, bone) * 6 + 1]!, s.world[boneIndex(s, bone) * 6]!) * 180) / Math.PI;
/** Turn (degrees, clockwise) and size of a part in the rig's rest position. */
export function fit(part: Part, { bone, aim, tilt, scale = 1 }: Place): { turn: number; scale: number } {
  if (!aim) return { turn: tilt === undefined ? 0 : tilt - turned(bone), scale };
  const [x, y] = joint(bone);
  return { turn: (Math.atan2(aim[1] - y, aim[0] - x) * 180) / Math.PI - 90, scale: Math.hypot(aim[0] - x, aim[1] - y) / part.to! };
}

/** The hero in the base pose, without a helm. */
export const figure = (): string => Object.values(PARTS).filter((p) => p.slot !== 'helm')
  .flatMap((part) => part.places.map((place) => ({ part, place, ...fit(part, place) })))
  .sort((a, b) => a.place.z - b.place.z)
  .map(({ part, place, turn, scale }) => `<g transform="translate(${spot(place.bone).join(' ')}) rotate(${turn + turned(place.bone)}) scale(${place.bone === 'head' ? scale * HEAD_SIZE : scale})">${draw(part)}</g>`).join('');
