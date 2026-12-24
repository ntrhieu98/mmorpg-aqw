// Motions tuned for the painted knight, whose sword rests low in front of the body.
import { HUMANOID_CLIPS, type ClipData } from '../spine/humanoid-animations.js';
import type { HeroMotion } from '../spine/skeletal-hero.js';
import type { Key } from '../spine/skeleton.js';

const SHORTEN: readonly Key[] = [[0, 0], [0.02, -0.55], [0.067, -0.45], [0.12, 0], [0.2, 0], [0.245, -0.5], [0.277, -0.55], [0.3, 0], [1, 0]];

/** Heads are painted at the template's size and worn larger, for proportions closer to the original's. */
export const HEAD_SIZE = 1.25;

/** The base pose: knees straight and upright as in the painted original, weapon held at the hip and tilted 16 degrees down, as in AQW. */
const STANCE: Readonly<Record<string, number>> = {
  'upperArmL.r': 14, 'forearmL.r': 1, 'sword.r': -39, 'shieldArm.r': -9, 'forearmR.r': 33, 'capeA.r': -16,
  'hips.y': -3.5, 'footL.x': 20, 'footR.x': 35,
};
/** Held between blows, as in the AQW fight measured below: feet wide, knees bent, weapon up and forward. Angles read by eye. */
const GUARD: Readonly<Record<string, number>> = {
  'upperArmL.r': -14, 'forearmL.r': -58, 'sword.r': -26, 'shieldArm.r': -30, 'forearmR.r': -22, 'capeA.r': -10,
  'hips.y': 24, 'footL.x': -46, 'footR.x': 62, 'torso.r': 3, 'head.r': -3, 'coat.r': 10,
};
/** The motions of a fight: they return to the guard, all others to the base pose. */
export const FIGHT_MOTIONS: ReadonlySet<HeroMotion> = new Set<HeroMotion>(['auto_attack_1', 'auto_attack_2', 'heavy_slam', 'cast_spell', 'hit_react']);

const around = (track: string, by: number, pose = STANCE): Key[] => [[0, pose[track]!], [0.55, pose[track]! + by], [1, pose[track]!]];

/** One-shots are keyed from zero: this makes them leave the given pose, and return to it where they end at zero. */
const fromPose = (pose: typeof STANCE, clip: ClipData): ClipData => ({
  ...clip,
  tracks: Object.fromEntries(Object.entries(clip.tracks).map(([name, keys]) => {
    const rest = pose[name];
    return [name, rest === undefined ? keys : keys.map((k, i): Key => (
      k[1] === 0 && (i === 0 || i === keys.length - 1) ? [k[0], rest, k[2]] : k))];
  })),
});
/** What a fight motion does not move stays in the guard. */
const fromGuard = (clip: ClipData): ClipData => fromPose(GUARD, {
  ...clip, tracks: { ...Object.fromEntries(Object.entries(GUARD).map(([name, v]) => [name, [[0, v]] as Key[]])), ...clip.tracks },
});

/** Half a cycle later; the keys must include one at 0.5. */
const halfLater = (keys: readonly Key[]): Key[] => [
  ...keys.filter(([t]) => t >= 0.5).map(([t, v, ease]): Key => [t - 0.5, v, ease]),
  ...keys.filter(([t]) => t > 0 && t <= 0.5).map(([t, v, ease]): Key => [t + 0.5, v, ease]),
];

/** The far leg is drawn this much shorter. */
const FAR_LEG = 0.92;

/** Both feet of a gait, from strike to strike: path is x from the foot's own hip, so that the strides cross. */
const feet = (path: readonly Key[], roll: readonly Key[], rise: readonly Key[]): ClipData['tracks'] => ({
  'footL.x': path.map(([t, v, ease]): Key => [t, v + 54, ease]),
  'footR.x': halfLater(path).map(([t, v, ease]): Key => [t, v * FAR_LEG - 6, ease]),
  'footL.r': roll, 'footR.r': halfLater(roll),
  'footL.y': rise, 'footR.y': halfLater(rise).map(([t, v, ease]): Key => [t, v * FAR_LEG, ease]),
});

const CLIPS: Readonly<Record<HeroMotion, ClipData>> = {
  ...HUMANOID_CLIPS,
  // The base pose, breathing from the chest: the hips stay put, as sinking them even slightly bends the knees.
  idle: {
    period: 2.4,
    tracks: {
      'hips.y': around('hips.y', 0),
      'footL.x': around('footL.x', 0),
      'torso.r': [[0, -2], [0.5, 0], [1, -2]],
      'torso.sy': [[0, 0], [0.5, 0.022], [1, 0]],
      'head.r': [[0, 1], [0.55, -2], [1, 1]],
      'upperArmL.r': around('upperArmL.r', 2),
      'forearmL.r': around('forearmL.r', -3),
      'sword.r': around('sword.r', 2),
      'shieldArm.r': around('shieldArm.r', -2),
      'forearmR.r': around('forearmR.r', -4),
      'footR.x': around('footR.x', 0),
      'coat.r': [[0, 15], [0.6, 19], [1, 15]],
      'capeA.r': around('capeA.r', 3),
      'capeB.r': [[0, -5], [0.3, -10], [0.75, -2], [1, -5]],
      'capeC.r': [[0, 2], [0.4, -9], [0.85, 5], [1, 2]],
      'hair.r': [[0, -1.5], [0.5, 2.5], [1, -1.5]],
    },
  },
  guard: {
    period: 1.6,
    tracks: {
      ...Object.fromEntries(Object.keys(GUARD).map((name) => [name, around(name, 0, GUARD)])),
      'hips.y': around('hips.y', 4, GUARD),
      'torso.r': around('torso.r', 1.5, GUARD),
      'upperArmL.r': around('upperArmL.r', 3, GUARD),
      'sword.r': around('sword.r', -3, GUARD),
      'forearmR.r': around('forearmR.r', -4, GUARD),
      'capeB.r': [[0, -5], [0.4, -9], [1, -5]],
      'capeC.r': [[0, 2], [0.5, -6], [1, 2]],
    },
  },
  // Near leg and near arm are opposed, and so are the far ones: at 0 the near heel lands in front, sword arm back.
  // The blade keeps close to its tilt in the base pose while the arm that carries it swings.
  walk: {
    gait: { step: 130, duty: 0.6, lift: 26, speed: 165 },
    tracks: {
      'hips.y': [[0, 4], [0.07, 6], [0.3, -4], [0.5, 4], [0.57, 6], [0.8, -4], [1, 4]],
      'torso.r': [[0, 4], [0.3, 6], [0.5, 4], [0.8, 6], [1, 4]],
      'head.r': [[0, -3], [0.3, -5], [0.5, -3], [0.8, -5], [1, -3]],
      ...feet([[0, 2], [0.5, 2], [1, 2]], [[0, -16], [0.1, 0], [0.36, 0], [0.5, 14], [0.6, 30], [0.8, 0], [1, -16]], [[0, 0], [0.36, 0], [0.5, -9], [0.6, -22], [0.8, 0], [1, 0]]),
      'upperArmL.r': [[0, 28], [0.5, -10], [1, 28]],
      'forearmL.r': [[0, 13], [0.06, 15], [0.56, -10], [1, 13]],
      'sword.r': [[0, -68], [0.06, -69], [0.53, -14], [1, -68]],
      'shieldArm.r': [[0, -34], [0.5, 18], [1, -34]],
      'forearmR.r': [[0, 6], [0.06, 4], [0.56, 27], [1, 6]],
      'capeB.r': [[0, 2], [0.25, 6], [0.5, 2], [0.75, 6], [1, 2]],
      'capeC.r': [[0, 0], [0.3, 8], [0.5, 0], [0.8, 8], [1, 0]],
    },
  },
  // Timing and joint ranges measured on Artix's own frame-matched GIF of the AQW run (aq2d.com, "You gotta walk
  // before you can run"), joints marked at 21 moments of the cycle: 0.70 s a cycle, the body thrown clear of the
  // ground at every step, knees high, toes down both in the reach and behind, the rear leg flung out straight.
  run: {
    gait: { step: 0, duty: 0.2, lift: 0, kick: 0, stride: 538, speed: 400 },
    tracks: {
      'hips.y': [[0, -5], [0.1, 4], [0.34, -26], [0.5, -5], [0.6, 4], [0.84, -26], [1, -5]],
      'torso.r': [[0, 20], [0.1, 22], [0.34, 19], [0.5, 20], [0.6, 22], [0.84, 19], [1, 20]],
      'head.r': [[0, -13], [0.1, -15], [0.34, -12], [0.5, -13], [0.6, -15], [0.84, -12], [1, -13]],
      ...feet(
        [[0, 67], [0.05, 30, 'lin'], [0.16, -70, 'lin'], [0.24, -190, 'lin'], [0.36, -178, 'lin'], [0.5, -130, 'lin'],
          [0.6, -80, 'lin'], [0.72, 5, 'lin'], [0.9, 97, 'out'], [1, 67]],
        [[0, 2], [0.14, 0], [0.2, 24, 'lin'], [0.25, 92, 'lin'], [0.5, 120], [0.72, 64, 'lin'], [0.86, 34, 'lin'], [1, 2, 'lin']],
        [[0, -34], [0.05, -4, 'lin'], [0.14, -2, 'lin'], [0.2, -36, 'lin'], [0.27, -114, 'out'], [0.38, -126], [0.5, -102],
          [0.64, -60], [0.8, -76], [0.88, -72], [1, -34, 'lin']],
      ),
      'upperArmL.r': [[0, 41], [0.06, 32, 'lin'], [0.14, -14, 'lin'], [0.34, -29, 'out'], [0.52, -22], [0.62, -12, 'lin'], [0.72, 28, 'lin'], [0.86, 46, 'out'], [1, 41]],
      'forearmL.r': [[0, -14], [0.14, -8], [0.25, -55], [0.4, -58], [0.56, -48], [0.63, -21, 'lin'], [0.74, -12, 'out'], [1, -14]],
      'sword.r': [[0, -50], [0.34, -56], [0.55, -49], [0.72, -55], [1, -50]],
      'shieldArm.r': [[0, -44], [0.34, 33], [0.42, 33], [0.84, -48], [1, -44]],
      'forearmR.r': [[0, -56], [0.12, -20], [0.34, -12], [0.5, -12], [0.72, -50], [0.84, -56], [1, -56]],
      'capeB.r': [[0, 4], [0.25, 9], [0.5, 4], [0.75, 9], [1, 4]],
      'capeC.r': [[0, 2], [0.3, 10], [0.5, 2], [0.8, 10], [1, 2]],
    },
  },
  // Knees give way, the body drops flat on its back, bounces once and lies still: one knee up, sword arm
  // along the ground. The cape folds along the body so that it lies on the ground, not below it.
  death: {
    tracks: {
      ...HUMANOID_CLIPS.death.tracks,
      'root.r': [[0, 0], [0.28, -6], [0.7, -92, 'in'], [0.82, -84, 'out'], [0.94, -90, 'in'], [1, -90]],
      'hips.y': [[0, 0], [0.3, 56, 'out'], [0.7, 8], [1, 4]],
      'torso.r': [[0, 0], [0.3, 13, 'out'], [0.7, -4], [0.82, 5], [0.94, 0], [1, 0]],
      'head.r': [[0, 0], [0.3, 16], [0.7, 14], [0.82, -10], [0.94, -4], [1, -4]],
      'upperArmL.r': [[0, 0], [0.3, -14], [0.7, -46], [0.88, 24, 'in'], [1, 22]],
      'forearmL.r': [[0, 0], [0.3, -10], [0.7, -20], [0.88, 8, 'in'], [1, 6]],
      'sword.r': [[0, 0], [0.05, -62, 'out'], [0.3, -44], [0.7, 20], [0.88, 4, 'in'], [1, 14]],
      'shieldArm.r': [[0, 0], [0.3, -20], [0.7, -96], [0.9, 6, 'in'], [1, 4]],
      'forearmR.r': [[0, 0], [0.7, -20], [0.9, -6], [1, -8]],
      'footL.x': [[0, 0], [0.3, -12], [0.7, 10], [1, 0]],
      'footL.r': [[0, 0], [0.7, 0], [0.9, 24], [1, 22]],
      'footR.x': [[0, 0], [0.3, 12], [0.7, 0], [0.9, -78, 'in'], [1, -78]],
      'footR.y': [[0, 0], [0.4, 0], [0.7, -40], [0.9, -56], [1, -56]],
      'capeA.r': [[0, 0], [0.3, -10], [0.7, -58, 'in'], [1, -64]],
      'capeB.r': [[0, 0], [0.7, -10, 'in'], [1, -14]],
      'capeC.r': [[0, 0], [0.7, 6], [0.84, -8], [1, -6]],
    },
  },
  // Attack and cast timing measured frame by frame in a public AQW fight (youtube.com/watch?v=MKg98T4pAgU, 0:07-0:31,
  // 24 fps): an attack takes about 0.42 s, cuts within 0.13 s and is held low for 0.2 s. A cast throws the weapon up
  // for about 0.3 s with both feet on the ground. The poses are our own. Walk and slam were not found there.
  // Attacks are keyed like cut-out Flash animation: a wound-up pose held, two or three frames of
  // travel, then the follow-through held. The whole body lunges; the arm only finishes the line.
  // Overhead cut: lean back with the blade behind the head, then throw the body over the front foot.
  auto_attack_1: {
    tracks: {
      'root.x': [[0, 0], [0.12, -26, 'out'], [0.2, -30], [0.3, 74, 'in'], [0.72, 80, 'out'], [1, 0]],
      'hips.y': [[0, 0], [0.12, 14, 'out'], [0.2, 18], [0.3, 44, 'in'], [0.72, 48], [1, 0]],
      'torso.r': [[0, 0], [0.12, -18, 'out'], [0.2, -21], [0.3, 28, 'in'], [0.72, 31, 'out'], [1, 0]],
      'head.r': [[0, 0], [0.12, 12], [0.2, 14], [0.3, -18, 'in'], [0.72, -19], [1, 0]],
      'upperArmL.r': [[0, 0], [0.12, -186, 'out'], [0.2, -196], [0.3, -72, 'in'], [0.72, -60, 'out'], [1, 0]],
      'forearmL.r': [[0, 0], [0.12, -30, 'out'], [0.2, -36], [0.3, -4, 'in'], [0.72, 0], [1, 0]],
      'sword.r': [[0, 0], [0.12, -10, 'out'], [0.2, -16], [0.3, 8, 'in'], [0.72, 6, 'out'], [1, 0]],
      'shieldArm.r': [[0, 0], [0.12, -52, 'out'], [0.2, -56], [0.3, 48, 'in'], [0.72, 52], [1, 0]],
      'footL.x': [[0, 0], [0.2, 0], [0.3, -78, 'in'], [0.72, -84], [1, 0]],
      'footL.r': [[0, 0], [0.2, 0], [0.3, 26, 'in'], [0.72, 28], [1, 0]],
      'footL.y': [[0, 0], [0.2, 0], [0.3, -26, 'in'], [0.72, -28], [1, 0]],
      'footR.x': [[0, 0], [0.12, 14], [0.2, 18], [0.3, 46, 'in'], [0.72, 44], [1, 0]],
      'footR.y': [[0, 0], [0.12, 0], [0.2, -30], [0.3, 0, 'in'], [1, 0]],
      'capeB.r': [[0, 0], [0.2, -10], [0.468, 16, 'in'], [1, 0]],
    },
  },
  // Rising cut: coil low with the blade behind the hip, then open up through the target.
  auto_attack_2: {
    tracks: {
      'root.x': [[0, 0], [0.12, -22, 'out'], [0.2, -26], [0.3, 70, 'in'], [0.72, 78, 'out'], [1, 0]],
      'hips.y': [[0, 0], [0.12, 46, 'out'], [0.2, 52], [0.3, 16, 'in'], [0.72, 12], [1, 0]],
      'torso.r': [[0, 0], [0.12, 24, 'out'], [0.2, 28], [0.3, -10, 'in'], [0.72, -15, 'out'], [1, 0]],
      'head.r': [[0, 0], [0.12, -16], [0.2, -19], [0.3, 7, 'in'], [0.72, 10], [1, 0]],
      'upperArmL.r': [[0, 0], [0.12, 62, 'out'], [0.2, 70], [0.3, -112, 'in'], [0.72, -128, 'out'], [1, 0]],
      'forearmL.r': [[0, 0], [0.12, 6, 'out'], [0.2, 8], [0.3, -6, 'in'], [0.72, -10], [1, 0]],
      'sword.r': [[0, 0], [0.12, 34, 'out'], [0.2, 40], [0.3, 24, 'in'], [0.72, 10], [1, 0]],
      // Low in the swing the blade points at the viewer, so it shortens instead of cutting the ground.
      'sword.sx': SHORTEN, 'sword.sy': SHORTEN,
      'shieldArm.r': [[0, 0], [0.12, -58, 'out'], [0.2, -64], [0.3, 44, 'in'], [0.72, 54], [1, 0]],
      'footL.x': [[0, 0], [0.2, 0], [0.3, -72, 'in'], [0.72, -80], [1, 0]],
      'footL.r': [[0, 0], [0.2, 0], [0.3, 26, 'in'], [0.72, 30], [1, 0]],
      'footL.y': [[0, 0], [0.2, 0], [0.3, -26, 'in'], [0.72, -30], [1, 0]],
      'footR.x': [[0, 0], [0.2, 16], [0.3, 40, 'in'], [0.72, 36], [1, 0]],
      'footR.y': [[0, 0], [0.12, 0], [0.2, -26], [0.3, 0, 'in'], [1, 0]],
      'capeB.r': [[0, 0], [0.2, -8], [0.468, 18, 'in'], [1, 0]],
    },
  },
  // Snapped back at once, held, then pulled upright.
  hit_react: {
    tracks: {
      'root.x': [[0, 0], [0.14, -46, 'out'], [0.45, -52], [1, 0]],
      'hips.y': [[0, 0], [0.14, 26, 'out'], [0.45, 30], [1, 0]],
      'torso.r': [[0, 0], [0.14, -30, 'out'], [0.45, -27], [1, 0]],
      'head.r': [[0, 0], [0.14, 20, 'out'], [0.45, 24], [1, 0]],
      'upperArmL.r': [[0, 0], [0.14, -44, 'out'], [0.45, -36], [1, 0]],
      'forearmL.r': [[0, 0], [0.14, -34, 'out'], [0.45, -28], [1, 0]],
      'sword.r': [[0, 0], [0.14, -34, 'out'], [0.45, -28], [1, 0]],
      'shieldArm.r': [[0, 0], [0.14, -62, 'out'], [0.45, -52], [1, 0]],
      'footL.x': [[0, 0], [0.14, -30, 'out'], [0.45, -32], [1, 0]],
      'footR.x': [[0, 0], [0.14, 40, 'out'], [0.45, 44], [1, 0]],
      'footR.r': [[0, 0], [0.14, -18, 'out'], [0.45, -14], [1, 0]],
    },
  },
  // Sword to the sky, held while the light gathers, then brought down.
  cast_spell: {
    tracks: {
      ...HUMANOID_CLIPS.cast_spell.tracks,
      'root.y': [[0, 0], [1, 0]], 'footL.y': [[0, 0], [1, 0]], 'footL.r': [[0, 0], [1, 0]], 'footR.r': [[0, 0], [1, 0]],
      'upperArmL.r': [[0, 0], [0.18, 14], [0.42, -106, 'out'], [0.72, -110], [0.86, -50, 'in'], [1, 0]],
      'forearmL.r': [[0, 0], [0.42, -8, 'out'], [0.72, -6], [1, 0]],
      'sword.r': [[0, 0], [0.18, -30], [0.42, -10, 'out'], [0.72, -6], [0.86, 20, 'in'], [1, 0]],
    },
  },
  // The sword arm goes up in front of the body; the shared clips swing it round the back, through the ground.
  emote_dance: {
    ...HUMANOID_CLIPS.emote_dance,
    tracks: {
      ...HUMANOID_CLIPS.emote_dance.tracks,
      'upperArmL.r': [[0, -20], [0.5, -118], [1, -20]],
      'forearmL.r': [[0, -34], [0.5, -8], [1, -34]],
      'sword.r': [[0, -16], [0.5, -14], [1, -16]],
    },
  },
  emote_wave: {
    tracks: {
      ...HUMANOID_CLIPS.emote_wave.tracks,
      'upperArmL.r': [[0, 0], [0.22, -128, 'out'], [0.36, -114], [0.5, -134], [0.64, -114], [0.78, -130], [1, 0]],
      'forearmL.r': [[0, 0], [0.22, -12], [0.36, 4], [0.5, -20], [0.64, 4], [0.78, -14], [1, 0]],
      'sword.r': [[0, 0], [0.22, -2], [0.36, 16], [0.5, -18], [0.64, 16], [0.78, 0], [1, 0]],
    },
  },
  heavy_slam: {
    tracks: {
      ...HUMANOID_CLIPS.heavy_slam.tracks,
      'upperArmL.r': [[0, 0], [0.12, 18], [0.4, -170, 'out'], [0.46, -176], [0.55, -50, 'in'], [0.78, -42], [1, 0]],
      'forearmL.r': [[0, 0], [0.4, -34, 'out'], [0.55, -4, 'in'], [0.78, 0], [1, 0]],
      'sword.r': [[0, 0], [0.12, -30], [0.4, 6, 'out'], [0.55, 12, 'in'], [0.78, 8], [1, 0]],
    },
  },
};

export const KNIGHT_CLIPS = Object.fromEntries(
  Object.entries(CLIPS).map(([name, clip]) => [name, clip.period || clip.gait ? clip : FIGHT_MOTIONS.has(name as HeroMotion) ? fromGuard(clip) : fromPose(STANCE, clip)]),
) as Readonly<Record<HeroMotion, ClipData>>;
