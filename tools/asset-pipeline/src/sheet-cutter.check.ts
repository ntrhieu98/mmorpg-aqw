// Self-check of the importer on the template's own shapes. From tools/asset-pipeline: pnpm assets:check
import assert from 'node:assert/strict';
import sharp from 'sharp';
import { H, PARTS, W, joint, sheetSvg } from './hero-sheet.js';
import { RES } from './item-atlas.js';
import { cutSheet } from './sheet-cutter.js';

const BLUE = '#2b4a9a';
const sheet = await sharp(sheetSvg(BLUE)).png().toBuffer();
const items = await cutSheet(sheet, { base: BLUE });
const layers = [...items.values()].flat();
const places = Object.values(PARTS).flatMap((p) => p.places);
assert.equal(items.size, 6, 'one item per slot');
assert.equal(layers.length, places.length, 'every part in every place');

for (const { z, cut, mask } of layers) {
  const { data } = await sharp(cut.data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const ids = await sharp(mask).removeAlpha().raw().toBuffer();
  const at = places.find((p) => p.z === z)!;
  const alpha = ([x, y]: readonly [number, number]): number => data[(Math.round((y - cut.y) * RES) * cut.width + Math.round((x - cut.x) * RES)) * 4 + 3] ?? 0;
  // Hair and helm sit above the neck joint they hang on.
  if (at.bone !== 'head' || z === PARTS.head!.places[0]!.z) assert(alpha(joint(at.bone)) > 200, `${at.bone}: first joint is painted`);
  if (at.aim) assert(alpha(at.aim) > 200, `${at.bone}: second joint is painted`);
  let [solid, base] = [0, 0];
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3]! > 64) assert(data[i + 1]! <= Math.max(data[i]!, data[i + 2]!) + 12, `${at.bone}: green edge`);
    if (data[i + 3]! > 200) { solid++; base += ids[(i / 4) * 3]! > 127 ? 1 : 0; }
  }
  assert(base / solid > 0.6, `${at.bone}: recolourable`);
}

const over = (svg: string): Promise<Buffer> => sharp(sheet).composite([{ input: Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * 2}" height="${H * 2}">${svg}</svg>`) }]).png().toBuffer();
// Cells 1 and 2 painted over with the screen are left out.
const hairless = await cutSheet(await over('<rect width="614" height="478" fill="#0f0"/>'), {});
assert.deepEqual([hairless.has('body'), hairless.get('hair')!.length], [false, 1], 'empty cells are skipped');
await assert.rejects(over('<rect x="280" y="200" width="60" height="40" fill="#a33"/>').then((s) => cutSheet(s, {})), /border of cell .*(head|hairFront)/);
await assert.rejects(sharp(sheet).resize(1400, 1400, { fit: 'fill' }).toBuffer().then((s) => cutSheet(s, {})), /16:9/);
await assert.rejects(sharp(sheet).grayscale().toBuffer().then((s) => cutSheet(s, {})), /pure green or magenta/);
// Violet paint stays whole in front of a magenta screen.
const violet = await sharp(Buffer.from(sheetSvg('#7a35c8').toString().replace('#00ff00', '#ff00ff'))).png().toBuffer();
const chest = (await cutSheet(violet, {})).get('armor')!.find((l) => l.z === 11)!;
const { data: px, info } = await sharp(chest.cut.data).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
assert.deepEqual([...px.subarray((info.width * (info.height >> 1) + (info.width >> 1)) * 4).subarray(0, 4)], [0x7a, 0x35, 0xc8, 255], 'violet on magenta');
console.log('sheet cutter self-check passed');
