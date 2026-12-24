// Self-check of the skeleton maths. From apps/client:
//   esbuild src/spine/skeleton.check.ts --bundle --format=esm | node --input-type=module
import { HUMANOID_CLIPS } from './humanoid-animations.js';
import { VANGUARD_RIG } from './rigs/vanguard-rig.js';
import {
  STRIDE, blendPose, buildMesh, compileClip, createLeg, createSkeleton, sampleClip, skinMesh, solveLeg, updateWorld,
} from './skeleton.js';

function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(`FAILED: ${what}`);
}
const near = (a: number, b: number, eps = 0.01): boolean => Math.abs(a - b) < eps;

const s = createSkeleton(VANGUARD_RIG);
const mesh = buildMesh(VANGUARD_RIG, s);
const pose = new Float32Array(s.names.length * STRIDE);
const legs = [createLeg(s, 'thighL', 'shinL', 'footL'), createLeg(s, 'thighR', 'shinR', 'footR')];

function solve(): void {
  updateWorld(s, pose);
  for (const leg of legs) solveLeg(s, leg, pose);
  updateWorld(s, pose);
}

// Rest pose: IK leaves the legs alone and every vertex lands on its place in the picture.
solve();
skinMesh(mesh, s.world);
let v = 0;
for (let b = 0; b < s.names.length; b++) check(near(pose[b * STRIDE]!, 0), `rest rotation of ${s.names[b]}`);
for (const layer of VANGUARD_RIG.layers) {
  check(near(mesh.positions[v * 2]!, layer.src[0] - 1 - s.originX), 'rest x');
  check(near(mesh.positions[v * 2 + 1]!, layer.src[1] - 1 - s.originY), 'rest y');
  const [, , w, h] = layer.src;
  v += typeof layer.skin === 'string' ? 4 : (Math.ceil((w + 2) / 16) + 1) * (Math.ceil((h + 2) / 16) + 1);
}
check(v === mesh.weights.length, 'vertex count');

// IK: the shin ends on the foot, both when crouching and when the leg has to stretch.
for (const drop of [40, -40]) {
  pose.fill(0);
  pose[s.names.indexOf('hips') * STRIDE + 2] = drop;
  solve();
  for (const leg of legs) {
    const shin = leg.shin * 6, foot = leg.foot * 6;
    const dx = s.joint[leg.foot * 2]! - s.joint[leg.shin * 2]!, dy = s.joint[leg.foot * 2 + 1]! - s.joint[leg.shin * 2 + 1]!;
    check(near(s.world[shin]! * dx + s.world[shin + 2]! * dy + s.world[shin + 4]!, s.world[foot + 4]!, 0.5), `IK x at ${drop}`);
    check(near(s.world[shin + 1]! * dx + s.world[shin + 3]! * dy + s.world[shin + 5]!, s.world[foot + 5]!, 0.5), `IK y at ${drop}`);
  }
}

// Blending: rotations take the short way, offsets are linear.
const a = Float32Array.of(3, 10, 0, 0, 0), b = Float32Array.of(-3, 20, 0, 0, 0), out = new Float32Array(5);
blendPose(a, b, 0.5, out);
check(near(out[0]!, Math.PI) && near(out[1]!, 15), 'blend');

// Sampling: clamps at the ends, eases between keys, converts degrees.
pose.fill(0);
const clip = compileClip(s, { 'root.r': [[0.2, 0], [0.6, 90, 'lin']] });
for (const [p, deg] of [[0, 0], [0.4, 45], [1, 90]] as const) {
  sampleClip(clip, p, pose);
  check(near(pose[0]!, (deg * Math.PI) / 180), `sample at ${p}`);
}

// Data: every clip names real bones and channels and starts in ascending time.
for (const [name, c] of Object.entries(HUMANOID_CLIPS)) {
  for (const track of compileClip(s, c.tracks)) {
    check(Number.isInteger(track.channel), `channel in ${name}`);
    check(track.keys.every((k, i) => i === 0 || k[0] > track.keys[i - 1]![0]), `key order in ${name}`);
  }
}
console.log('skeleton self-check passed');
