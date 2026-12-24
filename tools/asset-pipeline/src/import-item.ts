// Turns a finished Muse sheet into wearable items. From tools/asset-pipeline:
//   pnpm assets:import armor_storm_mage --base '#2b4a9a' --trim '#c4c8d0' --acc '#7a35c8'
// The colours are the ones the sheet is painted in; parts in other colours cannot be changed by players.
import { parseArgs } from 'node:util';
import type { HeroColors } from '@aethelore/shared';
import { writeItem } from './item-atlas.js';
import { cutSheet } from './sheet-cutter.js';

const color = { type: 'string' } as const;
const { values, positionals: [name] } = parseArgs({ allowPositionals: true, options: { base: color, trim: color, acc: color, hair: color, skin: color, eye: color } });
if (!name || !/^[a-z0-9_]+$/.test(name)) throw new Error('Name the picture in docs/hero-art/painted, for example armor_storm_mage.');
for (const [key, hex] of Object.entries(values)) if (!/^#[0-9a-f]{6}$/i.test(hex!)) throw new Error(`--${key} must look like #2b4a9a.`);
const paint: Partial<HeroColors> = { ...values };

const items = await cutSheet(`../../docs/hero-art/painted/${name}.png`, paint);
// One sheet can hold a whole set: each slot becomes its own item.
const set = name.replace(/^(body|hair|helm|armor|cape|weapon)_/, '');
const ids = await Promise.all([...items].map(async ([slot, layers]) => {
  await writeItem('../../apps/client/public/assets/demo/items', `${slot}_${set}`, layers, paint);
  return `${slot}_${set}`;
}));
console.log(`${ids.join(', ')} written. Look at /demo?wear=${ids.join(',')}`);
