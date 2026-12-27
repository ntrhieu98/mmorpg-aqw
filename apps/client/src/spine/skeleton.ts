// Pure maths of the in-house 2D skeleton: bone transforms, skin weights, keyframe sampling,
// pose blending and two-bone leg IK. No Pixi imports, so skeleton.check.ts can run on its own.
import type { HeroColors } from '@aethelore/shared';

/** name, parent name, joint x, joint y (pixels of the hero picture). Parents come first. */
export type BoneDef = readonly [string, string | null, number, number];

/** A rigid layer names its bone; a bent layer blends between bones along an axis. */
export type SkinDef =
  | string
  | {
      readonly origin: readonly [number, number];
      readonly axis: readonly [number, number];
      readonly stops: readonly (readonly [number, string])[];
    };

export interface RigData {
  diffuse: string;
  mask: string;
  /** Size of the source picture the joints are measured in. */
  width: number;
  height: number;
  /** Texture pixels per picture pixel, 1 when left out. */
  texel?: number;
  /** Shows the texture mirrored. */
  mirror?: boolean;
  /** How much larger the body moves in auto attacks, for a body without arms to swing. */
  attackBody?: number;
  bones: readonly BoneDef[];
  /** Back to front. `src` is the rectangle in the picture, `at` its top-left corner in the atlas. */
  layers: readonly {
    readonly src: readonly [number, number, number, number];
    readonly at: readonly [number, number];
    readonly skin: SkinDef;
  }[];
}

/** The JSON next to an item's picture: its layers, and where each one sits in the dressed hero (`z`, back to front). */
export interface ItemData {
  /** The colours it is painted in, where they differ from PAINT_COLORS. */
  paint?: Partial<HeroColors>;
  layers: readonly (RigData['layers'][number] & { readonly z: number })[];
}

/** Hangs worn items on the shared skeleton; `x` is where each item's picture starts in the common texture. */
export function assembleRig(
  template: Pick<RigData, 'width' | 'height' | 'bones'>,
  worn: readonly { readonly data: ItemData; readonly x: number }[],
): RigData {
  const layers = worn.flatMap(({ data, x }) => data.layers.map((l) => ({ ...l, at: [l.at[0] + x, l.at[1]] as const })));
  return { ...template, diffuse: '', mask: '', layers: layers.sort((a, b) => a.z - b.z) };
}

/** Pose channels per bone: rotation (radians, clockwise), offset x/y, scale delta x/y. */
export const CH = { r: 0, x: 1, y: 2, sx: 3, sy: 4 } as const;
export const STRIDE = 5;

const CELL = 16;
const TAU = Math.PI * 2;

export interface Skeleton {
  names: string[];
  parent: Int16Array;
  /** Joint positions in picture pixels. */
  joint: Float32Array;
  /** World matrices, 6 floats per bone: a b c d tx ty. */
  world: Float32Array;
  /** Picture point that maps to (0, 0): the same place as the flat sprite's anchor. */
  originX: number;
  originY: number;
}

export function createSkeleton(rig: RigData): Skeleton {
  const names = rig.bones.map((b) => b[0]);
  return {
    names,
    parent: Int16Array.from(rig.bones, (b) => (b[1] === null ? -1 : names.indexOf(b[1]))),
    joint: Float32Array.from(rig.bones.flatMap((b) => [b[2], b[3]])),
    world: new Float32Array(names.length * 6),
    originX: rig.width * 0.5,
    originY: rig.height * 0.96,
  };
}

export function boneIndex(skeleton: Skeleton, name: string): number {
  const i = skeleton.names.indexOf(name);
  if (i < 0) throw new Error(`Unknown bone '${name}'`);
  return i;
}

/** Turns a pose into world matrices. Allocation free. */
export function updateWorld(s: Skeleton, pose: Float32Array): void {
  const { parent, joint, world } = s;
  for (let i = 0; i < parent.length; i++) {
    const p = parent[i]!;
    const c = i * STRIDE;
    const cos = Math.cos(pose[c]!);
    const sin = Math.sin(pose[c]!);
    const kx = 1 + pose[c + 3]!;
    const ky = 1 + pose[c + 4]!;
    const a = cos * kx;
    const b = sin * kx;
    const cc = -sin * ky;
    const d = cos * ky;
    const tx = joint[i * 2]! - (p < 0 ? s.originX : joint[p * 2]!) + pose[c + 1]!;
    const ty = joint[i * 2 + 1]! - (p < 0 ? s.originY : joint[p * 2 + 1]!) + pose[c + 2]!;
    const o = i * 6;
    if (p < 0) {
      world[o] = a; world[o + 1] = b; world[o + 2] = cc; world[o + 3] = d; world[o + 4] = tx; world[o + 5] = ty;
      continue;
    }
    const q = p * 6;
    const pa = world[q]!, pb = world[q + 1]!, pc = world[q + 2]!, pd = world[q + 3]!;
    world[o] = pa * a + pc * b;
    world[o + 1] = pb * a + pd * b;
    world[o + 2] = pa * cc + pc * d;
    world[o + 3] = pb * cc + pd * d;
    world[o + 4] = pa * tx + pc * ty + world[q + 4]!;
    world[o + 5] = pb * tx + pd * ty + world[q + 5]!;
  }
}

export interface SkinnedMesh {
  positions: Float32Array;
  /** Vertex positions in atlas pixels. */
  atlas: Float32Array;
  indices: Uint32Array;
  /** Two influences per vertex: bone indices, offsets from each joint, weight of the second. */
  bones: Int16Array;
  offsets: Float32Array;
  weights: Float32Array;
}

/** Builds one mesh for all layers; index order is draw order. */
export function buildMesh(rig: RigData, s: Skeleton): SkinnedMesh {
  const atlas: number[] = [], indices: number[] = [], bones: number[] = [], offsets: number[] = [], weights: number[] = [];
  for (const layer of rig.layers) {
    const [x, y, w, h] = layer.src;
    const skin = layer.skin;
    const rigid = typeof skin === 'string';
    // One pixel of the atlas padding is included so that edges stay smooth when rotated.
    const cols = rigid ? 1 : Math.ceil((w + 2) / CELL);
    const rows = rigid ? 1 : Math.ceil((h + 2) / CELL);
    const first = weights.length;
    for (let j = 0; j <= rows; j++) {
      for (let i = 0; i <= cols; i++) {
        const px = x - 1 + ((w + 2) * i) / cols;
        const py = y - 1 + ((h + 2) * j) / rows;
        let a: string, b: string, wb = 0;
        if (typeof skin === 'string') {
          a = b = skin;
        } else {
          const u = (px - skin.origin[0]) * skin.axis[0] + (py - skin.origin[1]) * skin.axis[1];
          let k = 0;
          while (k < skin.stops.length - 2 && u > skin.stops[k + 1]![0]) k++;
          const from = skin.stops[k]!, to = skin.stops[k + 1]!;
          a = from[1];
          b = to[1];
          const t = Math.max(0, Math.min(1, (u - from[0]) / (to[0] - from[0])));
          wb = t * t * (3 - 2 * t);
        }
        const ia = boneIndex(s, a), ib = boneIndex(s, b);
        atlas.push(px - x + layer.at[0], py - y + layer.at[1]);
        bones.push(ia, ib);
        offsets.push(px - s.joint[ia * 2]!, py - s.joint[ia * 2 + 1]!, px - s.joint[ib * 2]!, py - s.joint[ib * 2 + 1]!);
        weights.push(wb);
      }
    }
    for (let j = 0; j < rows; j++) {
      for (let i = 0; i < cols; i++) {
        const v = first + j * (cols + 1) + i;
        indices.push(v, v + 1, v + cols + 2, v, v + cols + 2, v + cols + 1);
      }
    }
  }
  return {
    positions: new Float32Array(weights.length * 2),
    atlas: Float32Array.from(atlas),
    indices: Uint32Array.from(indices),
    bones: Int16Array.from(bones),
    offsets: Float32Array.from(offsets),
    weights: Float32Array.from(weights),
  };
}

export function skinMesh(mesh: SkinnedMesh, world: Float32Array): void {
  const { positions, bones, offsets, weights } = mesh;
  for (let v = 0; v < weights.length; v++) {
    const a = bones[v * 2]! * 6;
    const ox = offsets[v * 4]!, oy = offsets[v * 4 + 1]!;
    let x = world[a]! * ox + world[a + 2]! * oy + world[a + 4]!;
    let y = world[a + 1]! * ox + world[a + 3]! * oy + world[a + 5]!;
    const w = weights[v]!;
    if (w > 0) {
      const b = bones[v * 2 + 1]! * 6;
      const px = offsets[v * 4 + 2]!, py = offsets[v * 4 + 3]!;
      x += (world[b]! * px + world[b + 2]! * py + world[b + 4]! - x) * w;
      y += (world[b + 1]! * px + world[b + 3]! * py + world[b + 5]! - y) * w;
    }
    positions[v * 2] = x;
    positions[v * 2 + 1] = y;
  }
}

/** 'io' eases both ends, 'in' accelerates, 'out' decelerates, 'lin' is constant speed. */
export type Ease = 'io' | 'in' | 'out' | 'lin';
/** time 0..1, value (degrees for rotations, picture pixels for offsets), ease of the segment ending here. */
export type Key = readonly [number, number, Ease?];
/** Tracks are keyed 'bone.channel', e.g. 'torso.r'. */
export type Tracks = Readonly<Record<string, readonly Key[]>>;
export type CompiledClip = { channel: number; keys: readonly Key[]; scale: number }[];

export function compileClip(s: Skeleton, tracks: Tracks): CompiledClip {
  return Object.entries(tracks).map(([id, keys]) => {
    const [bone, ch] = id.split('.') as [string, keyof typeof CH];
    return { channel: boneIndex(s, bone) * STRIDE + CH[ch], keys, scale: ch === 'r' ? Math.PI / 180 : 1 };
  });
}

function eased(t: number, ease: Ease): number {
  if (ease === 'lin') return t;
  if (ease === 'in') return t * t * t;
  if (ease === 'out') return 1 - (1 - t) ** 3;
  return t * t * (3 - 2 * t);
}

/** Writes the clip's channels at time p into pose; other channels are left as they are. */
export function sampleClip(clip: CompiledClip, p: number, pose: Float32Array): void {
  for (let n = 0; n < clip.length; n++) {
    const { channel, keys, scale } = clip[n]!;
    let k = 0;
    while (k < keys.length - 1 && keys[k + 1]![0] <= p) k++;
    const from = keys[k]!;
    const to = keys[k + 1];
    let value = from[1];
    if (to && p > from[0]) value += (to[1] - from[1]) * eased((p - from[0]) / (to[0] - from[0]), to[2] ?? 'io');
    pose[channel] = value * scale;
  }
}

/** Cross-fade: rotations take the short way round, so a full overhead swing never unwinds. */
export function blendPose(from: Float32Array, to: Float32Array, t: number, out: Float32Array): void {
  for (let i = 0; i < out.length; i++) {
    let d = to[i]! - from[i]!;
    if (i % STRIDE === CH.r) d -= TAU * Math.round(d / TAU);
    out[i] = from[i]! + d * t;
  }
}

export interface Leg {
  thigh: number;
  shin: number;
  foot: number;
  upper: number;
  lower: number;
  restThigh: number;
  restShin: number;
  /** +1 or -1: which side of the hip-ankle line the knee sits on. */
  bend: number;
}

export function createLeg(s: Skeleton, thighName: string, shinName: string, footName: string): Leg {
  const thigh = boneIndex(s, thighName), shin = boneIndex(s, shinName), foot = boneIndex(s, footName);
  const hx = s.joint[thigh * 2]!, hy = s.joint[thigh * 2 + 1]!;
  const kx = s.joint[shin * 2]!, ky = s.joint[shin * 2 + 1]!;
  const ax = s.joint[foot * 2]!, ay = s.joint[foot * 2 + 1]!;
  return {
    thigh, shin, foot,
    upper: Math.hypot(kx - hx, ky - hy),
    lower: Math.hypot(ax - kx, ay - ky),
    restThigh: Math.atan2(ky - hy, kx - hx),
    restShin: Math.atan2(ay - ky, ax - kx),
    bend: Math.sign((kx - hx) * (ay - hy) - (ky - hy) * (ax - hx)) || 1,
  };
}

/**
 * Bends thigh and shin so the shin ends on the foot bone. Needs up-to-date world matrices of the
 * hips and foot; writes the two leg bones into the pose. A leg that is too short stretches.
 */
export function solveLeg(s: Skeleton, leg: Leg, pose: Float32Array): void {
  const { world, joint } = s;
  const hips = s.parent[leg.thigh]!;
  const h = hips * 6;
  const lx = joint[leg.thigh * 2]! - joint[hips * 2]! + pose[leg.thigh * STRIDE + 1]!;
  const ly = joint[leg.thigh * 2 + 1]! - joint[hips * 2 + 1]! + pose[leg.thigh * STRIDE + 2]!;
  const hx = world[h]! * lx + world[h + 2]! * ly + world[h + 4]!;
  const hy = world[h + 1]! * lx + world[h + 3]! * ly + world[h + 5]!;
  const dx = world[leg.foot * 6 + 4]! - hx;
  const dy = world[leg.foot * 6 + 5]! - hy;
  const dist = Math.hypot(dx, dy);
  const stretch = Math.max(0, dist - leg.upper - leg.lower);
  const upper = leg.upper + stretch;
  const d = Math.max(Math.abs(upper - leg.lower) + 0.01, Math.min(dist, upper + leg.lower));
  const cos = (upper * upper + d * d - leg.lower * leg.lower) / (2 * upper * d);
  const thighDir = Math.atan2(dy, dx) - leg.bend * Math.acos(Math.max(-1, Math.min(1, cos)));
  const kx = hx + Math.cos(thighDir) * upper;
  const ky = hy + Math.sin(thighDir) * upper;
  const shinDir = Math.atan2(hy + dy - ky, hx + dx - kx);
  const hipsRot = Math.atan2(world[h + 1]!, world[h]!);
  pose[leg.thigh * STRIDE] = thighDir - leg.restThigh - hipsRot;
  pose[leg.shin * STRIDE] = shinDir - leg.restShin - (thighDir - leg.restThigh);
  // The knee slides along the thigh when stretched.
  pose[leg.shin * STRIDE + 1] = Math.cos(leg.restThigh) * stretch;
  pose[leg.shin * STRIDE + 2] = Math.sin(leg.restThigh) * stretch;
}
