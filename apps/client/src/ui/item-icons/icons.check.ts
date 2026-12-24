// Self-check: every item has a drawn icon that no other item shares. From apps/client:
//   esbuild src/ui/item-icons/icons.check.ts --bundle --platform=node --format=esm | node --input-type=module
import { ECONOMY_ITEMS } from '@aethelore/shared';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ICONS, PALETTES } from './catalog.js';
import { ItemIcon } from './ItemIcon.js';
import { SHAPES } from './shapes.js';

const problems: string[] = [];
const owner = new Map<string, string>();
const stub = { main: '#000', trim: '#000', light: '#000', dark: '#000', trimDark: '#000', glow: '#000' };

for (const id of Object.keys(ECONOMY_ITEMS)) {
  const icon = ICONS[id];
  if (!icon) {
    problems.push(`${id}: no icon`);
    continue;
  }
  const [shape, palette] = icon;
  if (!(palette in PALETTES) || SHAPES[shape](stub) === null) problems.push(`${id}: ${shape} is not drawn`);
  const other = owner.get(icon.join());
  if (other) problems.push(`${id}: same picture as ${other}`);
  owner.set(icon.join(), id);
  if (/NaN|undefined/.test(renderToStaticMarkup(createElement(ItemIcon, { itemId: id })))) problems.push(`${id}: broken value`);
}
for (const id of Object.keys(ICONS)) if (!(id in ECONOMY_ITEMS)) problems.push(`${id}: not an item`);

if (problems.length) throw new Error(`FAILED:\n${problems.join('\n')}`);
console.log(`icons ok: ${owner.size} items`);
