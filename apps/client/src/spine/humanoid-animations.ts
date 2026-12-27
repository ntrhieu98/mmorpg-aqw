// Motion data shared by rigged humanoid heroes (bone names as in the rig data).
// Facing +x. Rotations are degrees, clockwise: positive leans the body forward and swings a
// hanging arm backwards. Offsets are picture pixels, y down. One-shot time is 0..1 of the
// existing duration; loop time is 0..1 of one period (walk/run: one stride cycle).
import type { CanonicalAnimation } from '@aethelore/shared';
import type { Tracks } from './skeleton.js';

export interface Gait {
  /** How far a foot travels on the ground, picture pixels. */
  step: number;
  /** Share of the cycle each foot is planted. */
  duty: number;
  lift: number;
  /** Ground covered per cycle; needed only where the clip's own foot tracks make the step (`step` 0). */
  stride?: number;
  /** Degrees the heel comes up behind the body; the foot then also rises early in its swing. */
  kick?: number;
  /** Ground speed assumed when the hero walks on the spot (display px/s). */
  speed: number;
}

export interface ClipData {
  /** Seconds per cycle for loops that are not driven by distance. */
  period?: number;
  gait?: Gait;
  tracks: Tracks;
}

/** Length of each one-shot, the same for heroes, monsters and NPCs. */
export const ONE_SHOT_SECONDS: Readonly<Partial<Record<CanonicalAnimation, number>>> = {
  auto_attack_1: 0.42,
  auto_attack_2: 0.42,
  heavy_slam: 0.62,
  cast_spell: 0.52,
  dodge_back: 0.34,
  hit_react: 0.28,
  emote_wave: 0.85,
  death: 0.7,
};
/** When the blow of an auto attack lands (its keys at 0.45). */
export const STRIKE_SECONDS = 0.19;
/** Fade of the white hit flash, per second. */
export const HIT_FLASH_DECAY = 11.5;

export const HUMANOID_CLIPS: Readonly<Record<CanonicalAnimation, ClipData>> = {
  idle: {
    period: 2.3,
    tracks: {
      'hips.y': [[0, 0], [0.5, 3], [1, 0]],
      'torso.sy': [[0, 0], [0.45, 0.018], [1, 0]],
      'torso.r': [[0, -0.6], [0.5, 0.8], [1, -0.6]],
      'head.r': [[0, 0.5], [0.3, -0.8], [0.8, 1.2], [1, 0.5]],
      'upperArmL.r': [[0, 0], [0.55, 2.5], [1, 0]],
      'forearmL.r': [[0, 0], [0.65, -2], [1, 0]],
      'sword.r': [[0, 0], [0.75, -1.5], [1, 0]],
      'shieldArm.r': [[0, 0], [0.6, -2], [1, 0]],
      'capeB.r': [[0, 0], [0.4, 2], [1, 0]],
      'capeC.r': [[0, 1], [0.25, -1], [0.7, 3.5], [1, 1]],
    },
  },
  walk: {
    gait: { step: 100, duty: 0.6, lift: 26, speed: 165 },
    tracks: {
      'hips.y': [[0, 11], [0.25, 5], [0.5, 11], [0.75, 5], [1, 11]],
      'torso.r': [[0, 3], [0.25, 4.5], [0.5, 3], [0.75, 4.5], [1, 3]],
      'head.r': [[0, -1], [0.3, -2.5], [0.5, -1], [0.8, -2.5], [1, -1]],
      'upperArmL.r': [[0, -10], [0.5, 12], [1, -10]],
      'forearmL.r': [[0, -8], [0.5, 4], [1, -8]],
      'sword.r': [[0, 8], [0.5, -10], [1, 8]],
      'shieldArm.r': [[0, 7], [0.5, -7], [1, 7]],
      'capeC.r': [[0, 0], [0.25, 4], [0.5, 0], [0.75, 4], [1, 0]],
    },
  },
  run: {
    gait: { step: 125, duty: 0.38, lift: 52, speed: 290 },
    tracks: {
      'hips.y': [[0, 18], [0.19, 26], [0.44, 2], [0.5, 18], [0.69, 26], [0.94, 2], [1, 18]],
      'torso.r': [[0, 12], [0.25, 15], [0.5, 12], [0.75, 15], [1, 12]],
      'head.r': [[0, -6], [0.25, -8], [0.5, -6], [0.75, -8], [1, -6]],
      'upperArmL.r': [[0, -18], [0.5, 42], [1, -18]],
      'forearmL.r': [[0, -30], [0.5, -5], [1, -30]],
      'sword.r': [[0, 20], [0.5, -18], [1, 20]],
      'shieldArm.r': [[0, 14], [0.5, -16], [1, 14]],
      'capeB.r': [[0, 6], [0.25, 11], [0.5, 6], [0.75, 11], [1, 6]],
      'capeC.r': [[0, 4], [0.33, 14], [0.5, 4], [0.83, 14], [1, 4]],
    },
  },
  // Overhead cut: wind back, sweep over the top, land at ~0.45, follow through.
  auto_attack_1: {
    tracks: {
      'root.x': [[0, 0], [0.28, -16], [0.45, 46, 'in'], [0.66, 52, 'out'], [1, 0]],
      'hips.y': [[0, 0], [0.28, 12], [0.45, 20], [0.66, 22], [1, 0]],
      'torso.r': [[0, 0], [0.28, -11], [0.45, 14, 'in'], [0.66, 17, 'out'], [1, 0]],
      'head.r': [[0, 0], [0.3, 5], [0.48, -6], [1, 0]],
      'upperArmL.r': [[0, 0], [0.28, 125, 'out'], [0.45, 290, 'in'], [0.66, 318, 'out'], [1, 360]],
      'forearmL.r': [[0, 0], [0.28, 30, 'out'], [0.45, -8, 'in'], [0.66, 6, 'out'], [1, 0]],
      'sword.r': [[0, 0], [0.28, 20, 'out'], [0.45, 68, 'in'], [0.66, 58, 'out'], [1, 0]],
      'shieldArm.r': [[0, 0], [0.28, -22], [0.45, 24, 'in'], [0.66, 18], [1, 0]],
      'footR.x': [[0, 0], [0.28, 0], [0.45, 44, 'in'], [0.7, 44], [1, 0]],
      'footR.y': [[0, 0], [0.28, 0], [0.37, -20], [0.45, 0], [1, 0]],
      'capeB.r': [[0, 0], [0.28, -8], [0.55, 20, 'in'], [1, 0]],
    },
  },
  // Lunging thrust: draw the blade back to the hip, then drive it forward level.
  auto_attack_2: {
    tracks: {
      'root.x': [[0, 0], [0.28, -22], [0.44, 62, 'in'], [0.66, 68, 'out'], [1, 0]],
      'hips.y': [[0, 0], [0.28, 16], [0.44, 30], [0.66, 32], [1, 0]],
      'torso.r': [[0, 0], [0.28, -9], [0.44, 17, 'in'], [0.66, 19], [1, 0]],
      'head.r': [[0, 0], [0.28, 3], [0.46, -10], [1, 0]],
      'upperArmL.r': [[0, 0], [0.28, 52, 'out'], [0.44, -76, 'in'], [0.66, -82, 'out'], [1, 0]],
      'forearmL.r': [[0, 0], [0.28, -78, 'out'], [0.44, -6, 'in'], [0.66, -4], [1, 0]],
      'sword.r': [[0, 0], [0.28, -6, 'out'], [0.44, 50, 'in'], [0.66, 56], [1, 0]],
      'shieldArm.r': [[0, 0], [0.28, -18], [0.44, 34, 'in'], [0.66, 30], [1, 0]],
      'footR.x': [[0, 0], [0.28, -6], [0.44, 62, 'in'], [0.7, 62], [1, 0]],
      'footR.y': [[0, 0], [0.28, 0], [0.36, -18], [0.44, 0], [1, 0]],
      'capeB.r': [[0, 0], [0.28, -6], [0.55, 24, 'in'], [1, 0]],
    },
  },
  // Sword to the sky, shield pushed out, a short float, then release.
  cast_spell: {
    tracks: {
      'root.y': [[0, 0], [0.18, 6], [0.5, -34, 'out'], [0.72, -36], [1, 0, 'in']],
      'hips.y': [[0, 0], [0.18, 18], [0.45, -2, 'out'], [0.8, 0], [1, 0]],
      'footL.y': [[0, 0], [0.18, 0], [0.5, -6], [1, 0]],
      'footL.r': [[0, 0], [0.18, 0], [0.5, 16], [0.75, 16], [1, 0]],
      'footR.r': [[0, 0], [0.18, 0], [0.5, 16], [0.75, 16], [1, 0]],
      'torso.r': [[0, 0], [0.18, 7], [0.45, -9, 'out'], [0.7, -8], [0.82, 8, 'in'], [1, 0]],
      'head.r': [[0, 0], [0.18, 6], [0.45, -11], [0.7, -10], [0.82, 4], [1, 0]],
      'upperArmL.r': [[0, 0], [0.18, -8], [0.45, 152, 'out'], [0.7, 160], [0.85, 40, 'in'], [1, 0]],
      'forearmL.r': [[0, 0], [0.45, 18, 'out'], [0.7, 14], [1, 0]],
      'sword.r': [[0, 0], [0.45, 72, 'out'], [0.7, 66], [0.85, 20, 'in'], [1, 0]],
      'shieldArm.r': [[0, 0], [0.18, 10], [0.45, -58, 'out'], [0.7, -62], [1, 0]],
      'capeB.r': [[0, 0], [0.45, 16], [0.7, 12], [1, 0]],
      'capeC.r': [[0, 0], [0.45, 24], [0.6, 14], [0.75, 24], [1, 0]],
    },
  },
  // Crouch, leap with the blade cocked behind, crash down at ~0.55 and hold the impact.
  heavy_slam: {
    tracks: {
      'root.y': [[0, 0], [0.12, 0], [0.4, -100, 'out'], [0.55, 0, 'in'], [1, 0]],
      'root.x': [[0, 0], [0.12, -14], [0.4, -8], [0.55, 100, 'in'], [0.78, 108, 'out'], [1, 0]],
      'hips.y': [[0, 0], [0.12, 34], [0.3, 0], [0.45, 4], [0.57, 52, 'out'], [0.78, 46], [1, 0]],
      'torso.r': [[0, 0], [0.12, 8], [0.4, -17], [0.56, 22, 'in'], [0.78, 20], [1, 0]],
      'torso.sy': [[0, 0], [0.12, -0.04], [0.4, 0.03], [0.55, 0], [0.6, -0.07], [0.8, 0]],
      'head.r': [[0, 0], [0.4, 8], [0.56, -12], [0.8, -8], [1, 0]],
      'upperArmL.r': [[0, 0], [0.12, -15], [0.4, 150, 'out'], [0.46, 162], [0.55, 292, 'in'], [0.78, 300], [1, 360]],
      'forearmL.r': [[0, 0], [0.4, 32, 'out'], [0.55, -6, 'in'], [0.78, 2], [1, 0]],
      'sword.r': [[0, 0], [0.4, 14, 'out'], [0.55, 68, 'in'], [0.78, 62], [1, 0]],
      'shieldArm.r': [[0, 0], [0.12, 12], [0.4, -44], [0.55, 30, 'in'], [0.78, 24], [1, 0]],
      'footL.y': [[0, 0], [0.12, 0], [0.4, -40], [0.55, 0, 'in']],
      'footL.x': [[0, 0], [0.12, 0], [0.4, 14], [0.55, -26], [0.8, -26], [1, 0]],
      'footR.y': [[0, 0], [0.12, 0], [0.38, -58], [0.55, 0, 'in']],
      'footR.x': [[0, 0], [0.12, 0], [0.4, 8], [0.55, 40], [0.8, 40], [1, 0]],
      'capeA.r': [[0, 0], [0.4, -6], [0.55, 14], [1, 0]],
      'capeB.r': [[0, 0], [0.3, -12], [0.5, 26], [0.68, 34], [1, 0]],
      'capeC.r': [[0, 0], [0.3, -10], [0.52, 30], [0.72, 36], [0.88, -6], [1, 0]],
    },
  },
  dodge_back: {
    tracks: {
      'root.x': [[0, 0], [0.45, -96, 'out'], [0.65, -96], [1, 0]],
      'root.y': [[0, 0], [0.3, -26, 'out'], [0.55, 0, 'in']],
      'hips.y': [[0, 0], [0.1, 18], [0.3, 6], [0.6, 30, 'out'], [1, 0]],
      'torso.r': [[0, 0], [0.3, -17, 'out'], [0.6, 7], [1, 0]],
      'head.r': [[0, 0], [0.3, 10], [0.65, -4], [1, 0]],
      'upperArmL.r': [[0, 0], [0.35, -34, 'out'], [0.65, -16], [1, 0]],
      'forearmL.r': [[0, 0], [0.35, -26], [1, 0]],
      'sword.r': [[0, 0], [0.35, 22], [1, 0]],
      'shieldArm.r': [[0, 0], [0.3, -30, 'out'], [0.65, -22], [1, 0]],
      'footL.y': [[0, 0], [0.3, -30], [0.55, 0, 'in']],
      'footL.x': [[0, 0], [0.45, -24], [0.7, -24], [1, 0]],
      'footR.y': [[0, 0], [0.3, -14], [0.55, 0, 'in']],
      'footR.x': [[0, 0], [0.45, 20], [0.7, 20], [1, 0]],
    },
  },
  hit_react: {
    tracks: {
      'root.x': [[0, 0], [0.24, -48, 'out'], [1, 0]],
      'hips.y': [[0, 0], [0.24, 24, 'out'], [1, 0]],
      'torso.r': [[0, 0], [0.22, -23, 'out'], [0.6, 5], [1, 0]],
      'torso.sy': [[0, 0], [0.2, -0.04, 'out'], [1, 0]],
      'head.r': [[0, 0], [0.3, -22, 'out'], [0.7, 6], [1, 0]],
      'upperArmL.r': [[0, 0], [0.34, 24, 'out'], [1, 0]],
      'forearmL.r': [[0, 0], [0.4, -20, 'out'], [1, 0]],
      'shieldArm.r': [[0, 0], [0.34, 18, 'out'], [1, 0]],
      'footL.x': [[0, 0], [0.3, -18, 'out'], [1, 0]],
    },
  },
  // Knees give way, then the body topples back and settles with a small bounce.
  death: {
    tracks: {
      'root.r': [[0, 0], [0.28, -6], [0.74, -86, 'in'], [0.86, -79, 'out'], [1, -84, 'in']],
      'root.y': [[0, 0], [0.28, 0], [0.74, -46, 'in'], [0.86, -54], [1, -46]],
      'root.x': [[0, 0], [0.3, -10], [1, 40]],
      'hips.y': [[0, 0], [0.3, 56, 'out'], [0.74, 24], [1, 22]],
      'torso.r': [[0, 0], [0.3, 13, 'out'], [0.74, -6], [0.86, 2], [1, -3]],
      'head.r': [[0, 0], [0.3, 16], [0.74, -14], [0.86, 6], [1, -6]],
      'upperArmL.r': [[0, 0], [0.3, 12], [0.74, -52], [1, -36]],
      'forearmL.r': [[0, 0], [0.74, -30], [1, -12]],
      'sword.r': [[0, 0], [0.3, 6], [0.74, 108], [1, 100]],
      'shieldArm.r': [[0, 0], [0.3, 10], [0.74, -34], [1, -20]],
      'footL.x': [[0, 0], [0.3, -12], [1, 6]],
      'footR.x': [[0, 0], [0.3, 12], [1, -22]],
      'footR.y': [[0, 0], [0.4, 0], [0.74, -30], [1, -12]],
      'capeA.r': [[0, 0], [0.74, -22, 'in'], [1, -26]],
      'capeB.r': [[0, 0], [0.74, -14, 'in'], [1, -18]],
      'capeC.r': [[0, 0], [0.74, 6], [0.88, -8], [1, -6]],
    },
  },
  emote_dance: {
    period: 1.68,
    tracks: {
      'hips.x': [[0, -20], [0.5, 20], [1, -20]],
      'hips.y': [[0, 22], [0.25, 2], [0.5, 22], [0.75, 2], [1, 22]],
      'torso.r': [[0, 9], [0.5, -9], [1, 9]],
      'head.r': [[0, -8], [0.5, 8], [1, -8]],
      'upperArmL.r': [[0, 20], [0.25, 70], [0.5, 140], [0.75, 70], [1, 20]],
      'forearmL.r': [[0, -30], [0.5, 25], [1, -30]],
      'sword.r': [[0, -14], [0.5, 46], [1, -14]],
      'shieldArm.r': [[0, -48], [0.5, 14], [1, -48]],
      'footL.y': [[0, 0], [0.5, 0], [0.75, -36], [1, 0]],
      'footL.r': [[0, 0], [0.5, 0], [0.75, 18], [1, 0]],
      'footR.y': [[0, 0], [0.25, -36], [0.5, 0], [1, 0]],
      'footR.r': [[0, 0], [0.25, -18], [0.5, 0], [1, 0]],
    },
  },
  // A salute: sword raised and swung side to side.
  emote_wave: {
    tracks: {
      'hips.y': [[0, 0], [0.15, 8], [0.35, 0], [1, 0]],
      'torso.r': [[0, 0], [0.22, -6], [0.82, -6], [1, 0]],
      'head.r': [[0, 0], [0.22, -5], [0.45, 4], [0.65, -5], [1, 0]],
      'upperArmL.r': [[0, 0], [0.22, 142, 'out'], [0.36, 128], [0.5, 152], [0.64, 128], [0.78, 148], [1, 0]],
      'forearmL.r': [[0, 0], [0.22, 26], [0.36, 6], [0.5, 40], [0.64, 6], [0.78, 32], [1, 0]],
      'sword.r': [[0, 0], [0.22, 62], [0.36, 46], [0.5, 84], [0.64, 46], [0.78, 70], [1, 0]],
      'shieldArm.r': [[0, 0], [0.25, -14], [0.8, -14], [1, 0]],
    },
  },
};
