// Draws the two fixed pictures that Muse gets: the sheet with one numbered cell per part, and the base pose.
// Both follow the game's own skeleton and stance, so a change there needs a new run of `pnpm assets:template`.
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';
import { PX, figure, ring, sheetSvg, spot, svg } from './hero-sheet.js';

const OUT = '../../docs/hero-art/template';
const joints = ['head', 'upperArmL', 'forearmL', 'sword', 'shieldArm', 'forearmR', 'thighL', 'shinL', 'footL', 'thighR', 'shinR', 'footR'].map((b) => ring(...spot(b))).join('');

mkdirSync(OUT, { recursive: true });
await sharp(sheetSvg()).png().toFile(`${OUT}/parts-sheet.png`);
await sharp(svg(760, 540, '#f4f4f4', `<path d="M20,512 H740" stroke="#999" stroke-width="2"/><g transform="translate(300 512)">${figure()}${joints}</g>`, PX)).png().toFile(`${OUT}/base-pose.png`);
console.log('hero template written');
