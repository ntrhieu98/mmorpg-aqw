// A rig for a character that exists only as one picture: the whole picture bends at the hips and
// waist, so it plays the same clips, timing and cross-fades as a hero with separate parts.
import type { RigData } from '../skeleton.js';
import { VANGUARD_RIG } from './vanguard-rig.js';

/** Middle between the feet of the rig the clips were made for. */
const FEET_X = 253;

/** `facesLeft`: the picture is painted looking left, while clips are made for a body looking right. */
export function flatRig(pictureWidth: number, pictureHeight: number, facesLeft = false): RigData {
  const height = VANGUARD_RIG.height;
  const texel = pictureHeight / height;
  const width = pictureWidth / texel;
  return {
    diffuse: '',
    mask: '',
    width,
    height,
    texel,
    mirror: facesLeft,
    attackBody: 2.2,
    bones: VANGUARD_RIG.bones.map(([name, parent, x, y]) => [name, parent, x - FEET_X + width / 2, y] as const),
    layers: [
      {
        src: [0, 0, width, height],
        at: [0, 0],
        // Measured upwards from the soles
        skin: { origin: [0, height * 0.96], axis: [0, -1], stops: [[30, 'root'], [226, 'hips'], [330, 'torso']] },
      },
    ],
  };
}
