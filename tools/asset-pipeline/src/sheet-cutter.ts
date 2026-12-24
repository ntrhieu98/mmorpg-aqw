// Cuts a sheet that Muse painted over template/parts-sheet.png into the layers of wearable items.
import sharp from 'sharp';
import { hexToRgbNormalized, type HeroColors } from '@aethelore/shared';
import { H, PARTS, PX, W, fit, joint, type Slot } from './hero-sheet.js';
import { ID, place, type Layer } from './item-atlas.js';

const [WIDTH, HEIGHT] = [W * PX, H * PX];
/** Specks smaller than this many pixels are noise. */
const SPECK = 60;
/** Share of screen colour above which a pixel is screen, and how many pixels an edge is wide. */
const [CLEAR, EDGE] = [0.85, 3];

/** Makes the green or magenta screen transparent and takes its colour out of the edges, in place. */
function key(data: Buffer): void {
  // The painter's screen is never exactly pure, so its strength is read from the border.
  const border = [0, 1, 2].map((k) => {
    const v: number[] = [];
    for (let x = 0; x < WIDTH; x += 8) v.push(data[x * 4 + k]!, data[((HEIGHT - 1) * WIDTH + x) * 4 + k]!);
    return v.sort((a, b) => a - b)[v.length >> 1]!;
  });
  const green = border[1]! > border[0]!;
  const excess = (r: number, g: number, b: number): number => (green ? g - Math.max(r, b) : Math.min(r, b) - g);
  const full = excess(border[0]!, border[1]!, border[2]!);
  if (full < 120) throw new Error(`The background is rgb(${border.join(', ')}), it must be pure green or magenta.`);
  const screen = new Float32Array(data.length / 4);
  for (let p = 0; p < screen.length; p++) screen[p] = excess(data[p * 4]!, data[p * 4 + 1]!, data[p * 4 + 2]!) / full;
  // Only an edge is mixed with the screen; the same colour inside a part, such as a violet gem before magenta, is paint.
  const edge = (p: number): boolean => {
    for (let dy = -EDGE; dy <= EDGE; dy++) for (let dx = -EDGE; dx <= EDGE; dx++) if (screen[p + dy * WIDTH + dx]! > CLEAR) return true;
    return false;
  };
  for (let p = 0, i = 0; p < screen.length; p++, i += 4) {
    const mix = screen[p]!;
    if (mix > CLEAR) { data.fill(0, i, i + 4); continue; }
    if (mix <= 0 || !edge(p)) continue;
    for (let k = 0; k < 3; k++) data[i + k] = Math.max(0, Math.min(255, (data[i + k]! - border[k]! * mix) / (1 - mix)));
    data[i + 3] = Math.round((1 - mix) * 255);
  }
}

/** Which player colour each pixel is a light or dark shade of; anything else keeps its paint. */
async function maskOf(png: Buffer, paint: Partial<HeroColors>): Promise<Buffer> {
  const { data, info } = await sharp(png).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const hues = (Object.entries(paint) as [keyof HeroColors, string][]).map(([name, hex]) => {
    const c = hexToRgbNormalized(hex);
    const sum = Math.max(0.01, c[0] + c[1] + c[2]);
    return { id: ID[name], sum, share: c.map((v) => v / sum) };
  });
  const out = Buffer.alloc(info.width * info.height * 3);
  for (let p = 0; p < info.width * info.height; p++) {
    const rgb = [0, 1, 2].map((k) => data[p * 4 + k]! / 255);
    const sum = rgb[0]! + rgb[1]! + rgb[2]!;
    if (data[p * 4 + 3]! < 8 || sum < 0.3) continue; // ink
    let best = 0.13;
    for (const hue of hues) {
      const off = Math.hypot(...hue.share.map((v, k) => v - rgb[k]! / sum)) + 0.03 * Math.abs(Math.log2(sum / hue.sum));
      if (off < best) { best = off; out.set(hue.id, p * 3); }
    }
  }
  return sharp(out, { raw: { width: info.width, height: info.height, channels: 3 } }).median(3).png().toBuffer();
}

/** The layers of every item on the sheet, by slot. `paint` names the colours players may change. */
export async function cutSheet(input: string | Buffer, paint: Partial<HeroColors>): Promise<Map<Slot, Layer[]>> {
  const { width = 0, height = 0 } = await sharp(input).metadata();
  if (Math.abs(width / height / (W / H) - 1) > 0.02) throw new Error(`The picture is ${width}x${height}; it must keep the 16:9 shape of parts-sheet.png.`);
  if (width < WIDTH / 2) throw new Error(`The picture is only ${width}x${height}; at least ${WIDTH / 2}x${HEIGHT / 2} is needed.`);
  const raw = await sharp(input).resize(WIDTH, HEIGHT, { fit: 'fill' }).removeAlpha().ensureAlpha().raw().toBuffer();
  key(raw);

  const parts = Object.entries(PARTS);
  const inside = new Array<number>(parts.length).fill(0);
  const crossing = new Array<number>(parts.length).fill(0);
  for (let i = 3; i < raw.length; i += 4) {
    if (raw[i]! < 60) continue;
    const p = i >> 2;
    const [x, y] = [(p % WIDTH) / PX, Math.floor(p / WIDTH) / PX];
    // Distance outside each cell; the nearest one is to blame for paint between cells.
    const away = parts.map(([, { cell: [l, t, w, h] }]) => Math.max(l - x, x - l - w, t - y, y - t - h));
    const near = away.indexOf(Math.min(...away));
    if (away[near]! > -1) crossing[near]!++;
    else inside[near]!++;
  }
  const bad = parts.flatMap(([name], i) => (crossing[i]! > SPECK ? [`${i + 1} (${name})`] : []));
  if (bad.length) throw new Error(`Paint reaches over the border of cell ${bad.join(', ')}. Ask Muse to keep the part inside its cell and not to paint the guide lines.`);

  const items = new Map<Slot, Layer[]>();
  await Promise.all(parts.map(async ([, part], i) => {
    if (inside[i]! <= SPECK) return;
    const [left, top, w, h] = part.cell.map((v) => v * PX) as [number, number, number, number];
    const img = await sharp(raw, { raw: { width: WIDTH, height: HEIGHT, channels: 4 } }).extract({ left, top, width: w, height: h }).png().toBuffer();
    const layers = await Promise.all(part.places.map(async (at) => {
      const { turn, scale } = fit(part, at);
      const cut = await place(img, [left, top], { scale: scale / PX, turn, from: [part.at[0] * PX, part.at[1] * PX], to: joint(at.bone) });
      return { z: at.z, cut, mask: await maskOf(cut.data, paint), skin: at.skin ?? at.bone };
    }));
    items.set(part.slot, [...(items.get(part.slot) ?? []), ...layers]);
  }));
  if (!items.size) throw new Error('Every cell is empty.');
  return items;
}
