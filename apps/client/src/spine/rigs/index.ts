// Heroes that move on a skeleton. Any hero missing here is drawn as one flat picture.
import { PREVIEW_ITEMS, type HeroAppearance } from '@aethelore/shared';
import type { RigData } from '../skeleton.js';
import { HERO_PARTS } from './hero-parts.js';
import { VANGUARD_RIG } from './vanguard-rig.js';

export const HERO_RIGS: Readonly<Record<string, RigData>> = {
  vanguard: VANGUARD_RIG,
};

const drawnItems = new Set(HERO_PARTS.layers.map((l) => l.item));
/** One object per outfit, so callers can use it as a cache key. */
const outfits = new Map<string, RigData>();

/** The shared skeleton dressed in these items, or null when one of them has no layers yet. */
export function modularRig(appearance: HeroAppearance): RigData | null {
  const { armorId, weaponId, capeId, helmId, showCape, showHelm } = appearance;
  const helm = showHelm ? helmId : null;
  const worn = [armorId, weaponId, helm, showCape ? capeId : null].filter((id) => id !== null);
  if (!worn.every((id) => drawnItems.has(id))) return null;
  const key = worn.join();
  let rig = outfits.get(key);
  if (!rig) {
    const hides = helm === null ? undefined : PREVIEW_ITEMS[helm];
    const shown = new Set(['body', ...worn]);
    if (!hides?.hideHairFront) shown.add('hair_front');
    if (!hides?.hideHairBack) shown.add('hair_back');
    rig = { ...HERO_PARTS, layers: HERO_PARTS.layers.filter((l) => shown.has(l.item)) };
    outfits.set(key, rig);
  }
  return rig;
}
