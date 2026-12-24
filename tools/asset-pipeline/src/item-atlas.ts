// Turns cut-out parts into the files of a wearable item: picture, colour mask and JSON for spine/wardrobe.ts.
import { writeFileSync } from 'node:fs';
import sharp from 'sharp';
import type { HeroColors } from '@aethelore/shared';
import type { SkinDef } from '../../../apps/client/src/spine/skeleton.js';

/** Atlas pixels per rig unit; the file is named @1.5x so that Pixi maps it back. */
export const RES = 1.5;
const PAD = 4;
export type P = readonly [number, number];

/** Mask colours of the six player colours; must match the ids in spine/recolor-shader.ts. */
export const ID = { base: [255, 0, 0], trim: [0, 255, 0], acc: [0, 0, 255], hair: [255, 255, 0], skin: [255, 0, 255], eye: [0, 255, 255] } as const;

export interface Cut { data: Buffer; width: number; height: number; x: number; y: number }

async function trimmed(png: Buffer, x: number, y: number): Promise<Cut> {
  const { data, info } = await sharp(png).trim({ background: '#0000', threshold: 4 }).png().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height, x: x - (info.trimOffsetLeft ?? 0) / RES, y: y - (info.trimOffsetTop ?? 0) / RES };
}

/** Turns and scales a picture so that its point `from` lands on the rig point `to`. `origin` is the picture's corner in the sheet. */
export async function place(img: Buffer, origin: P, at: { scale: number; turn?: number; from: P; to: P }): Promise<Cut> {
  const k = at.scale * RES;
  const meta = await sharp(img).metadata();
  const [w, h] = [Math.round(meta.width! * k), Math.round(meta.height! * k)];
  const scaled = await sharp(img).resize(w, h, { fit: 'fill' }).png().toBuffer();
  const turn = at.turn ?? 0;
  const { data, info } = await sharp(scaled).rotate(turn, { background: '#0000' }).png().toBuffer({ resolveWithObject: true });
  // The picture turns around its centre.
  const [ax, ay] = [(at.from[0] - origin[0]) * k - w / 2, (at.from[1] - origin[1]) * k - h / 2];
  const [c, s] = [Math.cos((turn * Math.PI) / 180), Math.sin((turn * Math.PI) / 180)];
  const px = info.width / 2 + ax * c - ay * s;
  const py = info.height / 2 + ax * s + ay * c;
  return trimmed(data, at.to[0] - px / RES, at.to[1] - py / RES);
}

export interface Layer {
  /** The place of the layer in the whole dressed hero, back to front. */
  z: number;
  cut: Cut;
  mask: Buffer;
  skin: SkinDef;
}

/** `paint` names the colours the item is painted in, where they differ from PAINT_COLORS. */
export async function writeItem(dir: string, id: string, layers: readonly Layer[], paint?: Partial<HeroColors>): Promise<void> {
  const n = (v: number): number => Math.round(v * 100) / 100;
  const own = [...layers].sort((a, b) => a.z - b.z);
  const at = new Map<Layer, P>();
  let [x, y, row, width] = [PAD, PAD, 0, 0];
  for (const layer of [...own].sort((a, b) => b.cut.height - a.cut.height)) {
    const c = layer.cut;
    if (x > PAD && x + c.width + PAD > 768) [x, y, row] = [PAD, y + row + PAD * 2, 0];
    at.set(layer, [x, y]);
    x += c.width + PAD * 2;
    width = Math.max(width, x - PAD);
    row = Math.max(row, c.height);
  }
  const sheet = (bg: string, input: (l: Layer) => Buffer) =>
    sharp({ create: { width, height: y + row + PAD, channels: 4, background: bg } })
      .composite(own.map((l) => ({ input: input(l), left: at.get(l)![0], top: at.get(l)![1] }))).png();
  await sheet('#0000', (l) => l.cut.data).toFile(`${dir}/${id}@1.5x.png`);
  await sheet('#000', (l) => l.mask).toFile(`${dir}/${id}_mask@1.5x.png`);
  const lines = own.map((l) => {
    const c = l.cut;
    return JSON.stringify({ z: l.z, src: [c.x, c.y, c.width / RES, c.height / RES].map(n), at: at.get(l)!.map((v) => n(v / RES)), skin: l.skin });
  });
  writeFileSync(`${dir}/${id}.json`, `{\n${paint ? `  "paint": ${JSON.stringify(paint)},\n` : ''}  "layers": [\n${lines.map((l) => `    ${l}`).join(',\n')}\n  ]\n}\n`);
}
