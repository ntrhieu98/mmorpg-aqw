// Plays the humanoid clips on one skinned mesh: cross-fades, distance-driven walk/run,
// leg IK and springs for cape and hair. Nothing is allocated per frame.
import { Mesh, MeshGeometry, type Texture } from 'pixi.js';
import type { CanonicalAnimation } from '@aethelore/shared';
import { HUMANOID_CLIPS, type ClipData } from './humanoid-animations.js';
import {
  CH, STRIDE, blendPose, boneIndex, buildMesh, compileClip, createLeg, createSkeleton, sampleClip, skinMesh,
  solveLeg, updateWorld, type CompiledClip, type Leg, type RigData, type Skeleton, type SkinnedMesh,
} from './skeleton.js';

/** `guard` is the stance held during a fight; only the painted hero's clips have it so far. */
export type HeroMotion = CanonicalAnimation | 'guard';
type HeroClips = Readonly<Record<CanonicalAnimation, ClipData> & Partial<Record<'guard', ClipData>>>;

const FADE_INTO_ONE_SHOT = 0.08;
const FADE_INTO_LOOP = 0.13;
const SPRING_STEP = 1 / 120;
const DEG = Math.PI / 180;
/** A larger jump of the root in one frame is a teleport, not movement. */
const MAX_FRAME_MOVE = 60;

const clamp = (v: number, limit: number): number => Math.max(-limit, Math.min(limit, v));

export class SkeletalHero {
  readonly view: Mesh<MeshGeometry>;
  /** 1 is the size the head is painted in. */
  headSize = 1;
  private readonly skeleton: Skeleton;
  private readonly mesh: SkinnedMesh;
  private readonly clips: Record<string, CompiledClip>;
  private readonly legs: readonly Leg[];
  private readonly stancePull: number;
  private readonly attackBody: number;
  /** Target of the current clip, the pose being faded from, their blend, and the final pose. */
  private readonly target: Float32Array;
  private readonly from: Float32Array;
  private readonly blended: Float32Array;
  private readonly pose: Float32Array;
  private readonly bone: { torso: number; head: number; hair: number; capeA: number; capeB: number; capeC: number };

  private anim: HeroMotion | null = null;
  private lastElapsed = 0;
  private fade = 0;
  private fadeTime = 0;
  /** Random start so that a crowd does not breathe in step. */
  private clock = Math.random() * 10;
  private gaitPhase = Math.random();

  private lastX = 0;
  private lastY = 0;
  private lastFacing = 0;
  private prevTorsoX = 0;
  private prevTorsoY = 0;
  /** Cape (two chained springs) and hair: angle in degrees and angular velocity. */
  private readonly spring = new Float32Array(6);

  constructor(rig: RigData, texture: Texture, private readonly motions: HeroClips = HUMANOID_CLIPS) {
    const skeleton = createSkeleton(rig);
    const mesh = buildMesh(rig, skeleton);
    const texel = rig.texel ?? 1;
    const uvs = mesh.atlas.map((v, i) => {
      if (i % 2) return (v * texel) / texture.height;
      const u = (v * texel) / texture.width;
      return rig.mirror ? 1 - u : u;
    });
    this.skeleton = skeleton;
    this.attackBody = rig.attackBody ?? 1;
    this.mesh = mesh;
    const size = skeleton.names.length * STRIDE;
    this.target = new Float32Array(size);
    this.from = new Float32Array(size);
    this.blended = new Float32Array(size);
    this.pose = new Float32Array(size);
    this.clips = Object.fromEntries(
      Object.entries(motions).map(([name, clip]) => [name, compileClip(skeleton, clip.tracks)]),
    );
    this.legs = [createLeg(skeleton, 'thighL', 'shinL', 'footL'), createLeg(skeleton, 'thighR', 'shinR', 'footR')];
    // Leaves the walking feet 96 apart however wide the rig stands.
    this.stancePull = (skeleton.joint[this.legs[1]!.foot * 2]! - skeleton.joint[this.legs[0]!.foot * 2]! - 96) / 2;
    this.bone = {
      torso: boneIndex(skeleton, 'torso'),
      head: boneIndex(skeleton, 'head'),
      hair: boneIndex(skeleton, 'hair'),
      capeA: boneIndex(skeleton, 'capeA'),
      capeB: boneIndex(skeleton, 'capeB'),
      capeC: boneIndex(skeleton, 'capeC'),
    };
    updateWorld(skeleton, this.pose);
    skinMesh(mesh, skeleton.world);
    const geometry = new MeshGeometry({ positions: mesh.positions, uvs, indices: mesh.indices });
    // Batched like a sprite, so a crowd shares draw calls and no shader keeps the baked texture bound.
    geometry.batchMode = 'batch';
    this.view = new Mesh({ geometry, texture });
  }

  /**
   * elapsed: seconds since the one-shot started (ignored by loops); duration: its length.
   * x, y: the hero's position on the stage; scale: stage pixels per picture pixel.
   */
  update(
    anim: HeroMotion,
    elapsed: number,
    duration: number,
    dt: number,
    x: number,
    y: number,
    facing: 1 | -1,
    scale: number,
  ): void {
    const data = this.motions[anim]!;
    const loops = data.period !== undefined || data.gait !== undefined;
    if (anim !== this.anim || (!loops && elapsed < this.lastElapsed)) {
      this.from.set(this.blended);
      this.fade = 0;
      this.fadeTime = this.anim === null ? 0 : loops ? FADE_INTO_LOOP : FADE_INTO_ONE_SHOT;
      this.anim = anim;
    }
    this.lastElapsed = elapsed;
    this.clock += dt;

    let movedX = x - this.lastX;
    let movedY = y - this.lastY;
    let moved = Math.hypot(movedX, movedY);
    if (this.lastFacing === 0 || moved > MAX_FRAME_MOVE) movedX = movedY = moved = 0;
    this.lastX = x;
    this.lastY = y;

    const target = this.target;
    target.fill(0);
    const gait = data.gait;
    let p: number;
    if (gait) {
      // The cycle advances with the distance covered, so a planted foot stays where it is.
      const distance = dt > 0 && moved / dt > 20 ? moved : gait.speed * dt;
      this.gaitPhase = (this.gaitPhase + distance / scale / (gait.stride ?? gait.step / gait.duty)) % 1;
      p = this.gaitPhase;
    } else if (data.period !== undefined) {
      p = (this.clock / data.period) % 1;
    } else {
      p = Math.min(1, elapsed / duration);
    }
    sampleClip(this.clips[anim]!, p, target);
    if (this.attackBody !== 1 && anim.startsWith('auto_attack')) {
      for (let i = 0; i < target.length; i++) target[i]! *= this.attackBody;
    }
    if (gait) {
      for (let i = 0; i < 2; i++) {
        const foot = this.legs[i]!.foot * STRIDE;
        const ph = (p + i * 0.5) % 1;
        // Both feet are pulled towards the middle so the stride crosses under the hips.
        let fx = 3 + (i === 0 ? this.stancePull : -this.stancePull);
        if (ph < gait.duty) {
          fx += gait.step * (0.5 - ph / gait.duty);
        } else {
          const u = (ph - gait.duty) / (1 - gait.duty);
          const arc = Math.sin((gait.kick ? u ** 0.65 : u) * Math.PI);
          fx += gait.step * (u * u * (3 - 2 * u) - 0.5);
          target[foot + CH.y]! += -gait.lift * arc;
          target[foot + CH.r]! += (gait.kick ?? 24) * DEG * arc;
        }
        target[foot + CH.x]! += fx;
      }
    }

    this.fade = Math.min(this.fadeTime, this.fade + dt);
    const t = this.fadeTime === 0 ? 1 : this.fade / this.fadeTime;
    blendPose(this.from, target, t * t * (3 - 2 * t), this.blended);
    this.pose.set(this.blended);

    updateWorld(this.skeleton, this.pose);
    this.applySprings(dt, x, y, facing, scale);
    this.pose[this.bone.head * STRIDE + CH.sx]! += this.headSize - 1;
    this.pose[this.bone.head * STRIDE + CH.sy]! += this.headSize - 1;
    updateWorld(this.skeleton, this.pose);
    for (const leg of this.legs) solveLeg(this.skeleton, leg, this.pose);
    updateWorld(this.skeleton, this.pose);
    skinMesh(this.mesh, this.skeleton.world);
    this.view.geometry.getBuffer('aPosition').update();
  }

  /** Cape and hair trail behind the body's own motion, on the stage and within the pose. */
  private applySprings(dt: number, x: number, y: number, facing: 1 | -1, scale: number): void {
    const { torso, hair, capeA, capeB, capeC } = this.bone;
    const torsoX = x + facing * scale * this.skeleton.world[torso * 6 + 4]!;
    const torsoY = y + scale * this.skeleton.world[torso * 6 + 5]!;
    let vx = 0;
    let vy = 0;
    if (dt > 0 && this.lastFacing === facing) {
      const dx = torsoX - this.prevTorsoX;
      const dy = torsoY - this.prevTorsoY;
      if (Math.hypot(dx, dy) <= MAX_FRAME_MOVE) {
        vx = (dx / dt) * facing;
        vy = dy / dt;
      }
    }
    // A frozen frame (dt 0) must not swallow the movement that follows it.
    if (dt > 0 || this.lastFacing !== facing) {
      this.prevTorsoX = torsoX;
      this.prevTorsoY = torsoY;
    }
    this.lastFacing = facing;

    const s = this.spring;
    const capeTarget = clamp(vx * 0.07 + vy * 0.05, 30);
    const hairTarget = clamp(-vx * 0.018 - vy * 0.012, 6);
    for (let left = Math.min(dt, 0.1); left > 0; left -= SPRING_STEP) {
      const h = Math.min(left, SPRING_STEP);
      s[1] = s[1]! + (90 * (capeTarget - s[0]!) - 11 * s[1]!) * h;
      s[0] = s[0]! + s[1]! * h;
      s[3] = s[3]! + (70 * (s[0]! - s[2]!) - 8 * s[3]!) * h;
      s[2] = s[2]! + s[3]! * h;
      s[5] = s[5]! + (160 * (hairTarget - s[4]!) - 12 * s[5]!) * h;
      s[4] = s[4]! + s[5]! * h;
    }
    const pose = this.pose;
    pose[capeA * STRIDE]! += s[0]! * 0.35 * DEG;
    pose[capeB * STRIDE]! += (s[0]! * 0.35 + s[2]! * 0.2) * DEG;
    pose[capeC * STRIDE]! += s[2]! * 0.55 * DEG;
    pose[hair * STRIDE]! += s[4]! * DEG;
  }
}
