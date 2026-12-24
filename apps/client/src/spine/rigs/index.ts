// Heroes that move on a skeleton. Any hero missing here is drawn as one flat picture.
import type { RigData } from '../skeleton.js';
import { VANGUARD_RIG } from './vanguard-rig.js';

export const HERO_RIGS: Readonly<Record<string, RigData>> = {
  vanguard: VANGUARD_RIG,
};
