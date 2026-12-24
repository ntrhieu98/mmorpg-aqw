// Guide images for painting the hero parts (docs/hero-art/PROMPTS.md), and a check of the painted files.
// From tools/asset-pipeline: pnpm assets:guides            writes docs/hero-art/guides
//                            pnpm assets:guides --check    checks docs/hero-art/painted against them
import { mkdir, readdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { HERO_PARTS, TEMPLATE, type HeroPart } from './hero-parts.js';

const KIT = resolve(import.meta.dirname, '../../../docs/hero-art');
/** Square, because image models only keep positions at an aspect ratio they support. */
const SIZE = 1024;
/** Left, top and side of the pictured square, in template units. */
type View = readonly [number, number, number];
const BODY: View = [(TEMPLATE.width - 680) / 2, (TEMPLATE.height - 680) / 2, 680];
/** Each painted edge may be this many pixels (of SIZE) away from the guide's edge. */
const TOLERANCE = 40;

/** Default colours of the recolour mask, so a guide shows crimson cloth instead of grey. */
const COLORS: Record<string, [number, number, number]> = {
  '100': [178, 34, 52], '010': [230, 180, 60], '001': [70, 200, 255],
  '110': [120, 70, 30], '101': [240, 190, 150], '011': [60, 120, 220],
};

const raster = (svg: string, [x, y, side]: View) => sharp(Buffer.from(
  `<svg xmlns="http://www.w3.org/2000/svg" width="${SIZE}" height="${SIZE}" viewBox="${x} ${y} ${side} ${side}">${svg}</svg>`,
)).ensureAlpha().raw().toBuffer();

async function guide(parts: HeroPart[], view: View) {
  const [px, mask] = await Promise.all([false, true].map((m) => raster(parts.map((p) => p.svg(m)).join(''), view)));
  for (let i = 0; i < px!.length; i += 4) {
    const c = COLORS[[0, 1, 2].map((k) => (mask![i + k]! > 127 ? 1 : 0)).join('')];
    const lum = (px![i]! * 0.299 + px![i + 1]! * 0.587 + px![i + 2]! * 0.114) / 255;
    if (c && lum > 0.15) for (let k = 0; k < 3; k++) px![i + k] = Math.min(255, (c[k]! * lum) / 0.61);
  }
  return px!;
}

const fileName = (p: HeroPart, i: number) =>
  `${String(i).padStart(2, '0')}_${p.item}_${typeof p.skin === 'string' ? p.skin : p.item.startsWith('cape') ? 'cape' : 'trunk'}.png`;

/** Bounding box of what is visible; image models leave traces below alpha 16 in empty areas. */
function bounds(px: Buffer) {
  let x0 = SIZE, y0 = SIZE, x1 = -1, y1 = -1;
  for (let i = 0; i < SIZE * SIZE; i++) {
    if (px[i * 4 + 3]! < 16) continue;
    const x = i % SIZE, y = (i - x) / SIZE;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return [x0, y0, x1, y1] as const;
}

/** The part fills 80% of its picture; a forearm in a full-body picture would be too small to paint well. */
async function partGuide(part: HeroPart) {
  const [x0, y0, x1, y1] = bounds(await raster(part.svg(false), BODY));
  const unit = BODY[2] / SIZE;
  const side = (Math.max(x1 - x0, y1 - y0) + 1) * unit / 0.8;
  return guide([part], [BODY[0] + ((x0 + x1 + 1) * unit - side) / 2, BODY[1] + ((y0 + y1 + 1) * unit - side) / 2, side]);
}

if (process.argv.includes('--check')) {
  const painted = (await readdir(resolve(KIT, 'painted'))).filter((f) => f.endsWith('.png') && f !== 'master.png');
  if (!painted.length) throw new Error('No painted parts in docs/hero-art/painted');
  for (const file of painted) {
    const index = HERO_PARTS.findIndex((p, i) => fileName(p, i) === file);
    const problems: string[] = [];
    if (index < 0) problems.push('no part has this file name');
    else {
      const path = resolve(KIT, 'painted', file);
      const { width, height } = await sharp(path).metadata();
      if (width !== height) problems.push(`${width}x${height} is not square`);
      else {
        const box = bounds(await sharp(path).ensureAlpha().resize(SIZE, SIZE).raw().toBuffer());
        const want = bounds(await partGuide(HERO_PARTS[index]!));
        if (box[0] === 0 && box[1] === 0 && box[2] === SIZE - 1 && box[3] === SIZE - 1) problems.push('background is not transparent');
        else if (box[2] < 0) problems.push('empty');
        else {
          const off = box.map((v, k) => v - want[k]!);
          if (off.some((v) => Math.abs(v) > TOLERANCE)) problems.push(`moved or resized: left/top/right/bottom off by ${off.join('/')} px`);
        }
      }
    }
    console.log(`${problems.length ? 'FAIL' : 'ok  '} ${file} ${problems.join('; ')}`);
    if (problems.length) process.exitCode = 1;
  }
} else {
  const dir = resolve(KIT, 'guides');
  await mkdir(dir, { recursive: true });
  const save = async (name: string, px: Buffer) => {
    const [x0, y0, x1, y1] = bounds(px);
    if (x0 < 8 || y0 < 8 || x1 > SIZE - 9 || y1 > SIZE - 9) throw new Error(`${name} is cut off`);
    await sharp(px, { raw: { width: SIZE, height: SIZE, channels: 4 } }).png({ compressionLevel: 9 }).toFile(resolve(dir, name));
  };
  const look = ['body', 'hair_back', 'hair_front', 'armor_vanguard', 'cape_vanguard_royal', 'weapon_vanguard_greatsword'];
  await save('master_pose.png', await guide(HERO_PARTS.filter((p) => look.includes(p.item)), BODY));
  for (const [i, p] of HERO_PARTS.entries()) await save(fileName(p, i), await partGuide(p));
  console.log(`${HERO_PARTS.length + 1} guides in docs/hero-art/guides`);
}
