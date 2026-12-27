// Self-check of the skeleton maths. From apps/client:
//   esbuild src/spine/skeleton.check.ts --bundle --format=esm | node --input-type=module
import { HUMANOID_CLIPS } from './humanoid-animations.js';
import { GEAR_SET_PRESETS } from '@aethelore/shared';
import { FIGHT_MOTIONS, KNIGHT_CLIPS } from '../demo/knight-clips.js';
import armor from '../../public/assets/demo/items/armor_dawnguard.json';
import body from '../../public/assets/demo/items/body_hero.json';
import sword from '../../public/assets/demo/items/weapon_dawnblade.json';
import { PAINTED_TEMPLATE } from './rigs/knight-rig.js';
import { flatRig } from './rigs/flat-rig.js';
import { modularRig } from './rigs/index.js';
import { VANGUARD_RIG } from './rigs/vanguard-rig.js';
import {
  STRIDE, assembleRig, blendPose, buildMesh, compileClip, createLeg, createSkeleton, sampleClip, skinMesh, solveLeg, updateWorld, type ItemData,
} from './skeleton.js';

function check(ok: boolean, what: string): void {
  if (!ok) throw new Error(`FAILED: ${what}`);
}
const near = (a: number, b: number, eps = 0.01): boolean => Math.abs(a - b) < eps;

const [knight, mage] = [GEAR_SET_PRESETS[0]!, GEAR_SET_PRESETS[1]!];
const look = {
  bodyType: 'A', armorId: knight.armorId, weaponId: knight.weaponId, helmId: knight.helmId, capeId: knight.capeId,
  petId: null, showHelm: true, showCape: true, showPet: false, colors: knight.defaultColors,
} as const;

// Items kept in separate files: drawn by depth whatever the order they are worn in, each from its own part of the texture.
const worn = [sword, body, armor].map((data, i) => ({ data: data as unknown as ItemData, x: i * 1000 }));
const painted = assembleRig(PAINTED_TEMPLATE, worn);
const depth = painted.layers.map((l) => (l as unknown as { z: number }).z);
check(depth.length === worn.reduce((n, w) => n + w.data.layers.length, 0) && depth.every((z, i) => i === 0 || z > depth[i - 1]!), 'item layers in depth order');
check(painted.layers.find((l) => l.skin === 'sword')!.at[0] < 1000 && painted.layers[0]!.at[0] >= 2000, 'item offsets');

for (const rig of [VANGUARD_RIG, modularRig(look)!, painted, flatRig(277, 330, true)]) {
  const s = createSkeleton(rig);
  const mesh = buildMesh(rig, s);
  const pose = new Float32Array(s.names.length * STRIDE);
  const legs = [createLeg(s, 'thighL', 'shinL', 'footL'), createLeg(s, 'thighR', 'shinR', 'footR')];

  // Heroes face right: a knee drawn behind the hip-ankle line would fold backwards.
  check(legs.every((leg) => leg.bend === 1), 'knees bend forward');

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
  for (const layer of rig.layers) {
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
  for (const [name, c] of [...Object.entries(HUMANOID_CLIPS), ...(rig === painted ? Object.entries(KNIGHT_CLIPS) : [])]) {
    for (const track of compileClip(s, c.tracks)) {
      check(Number.isInteger(track.channel), `channel in ${name}`);
      check(track.keys.every((k, i) => i === 0 || k[0] > track.keys[i - 1]![0]), `key order in ${name}`);
    }
  }
}

// One-shots start and end in the pose that is held around them, so no blow snaps or dips through another pose.
{
  const s = createSkeleton(painted);
  const at = (name: keyof typeof KNIGHT_CLIPS, p: number): Float32Array => {
    const out = new Float32Array(s.names.length * STRIDE);
    sampleClip(compileClip(s, KNIGHT_CLIPS[name].tracks), p, out);
    return out;
  };
  const guard = at('guard', 0);
  const cape = [s.names.indexOf('capeB'), s.names.indexOf('capeC')];
  for (const name of FIGHT_MOTIONS) for (const p of [0, 1]) {
    at(name, p).forEach((v, i) => check(cape.includes(Math.floor(i / STRIDE)) || near(v, guard[i]!), `${name} in guard at ${p}, ${s.names[Math.floor(i / STRIDE)]}`));
  }
}

// Outfits: every mix of the two sets draws exactly its own items, and helms hide the right hair.
const items = (over: Partial<Parameters<typeof modularRig>[0]>): Set<string> =>
  new Set((modularRig({ ...look, ...over })?.layers ?? []).map((l) => (l as unknown as { item: string }).item));
for (let n = 0; n < 16; n++) {
  const pick = (bit: number) => (n & bit ? mage : knight);
  const worn = { armorId: pick(1).armorId, weaponId: pick(2).weaponId, helmId: pick(4).helmId, capeId: pick(8).capeId };
  const drawn = items(worn);
  check(Object.values(worn).every((id) => id !== null && drawn.has(id)), `items of outfit ${n}`);
  check(drawn.size === (n & 4 ? 6 : 5), `nothing else in outfit ${n}`);
  check(!drawn.has('hair_front') && drawn.has('hair_back') === Boolean(n & 4), `hair of outfit ${n}`);
}
const bare = items({ showHelm: false, showCape: false });
check(bare.has('hair_front') && bare.has('hair_back') && bare.size === 5, 'no helm and cape');
check(modularRig(look) === modularRig({ ...look }), 'same outfit, same rig');
check(modularRig({ ...look, armorId: 'armor_dreadlord' }) === null, 'item without parts falls back');
console.log('skeleton self-check passed');
