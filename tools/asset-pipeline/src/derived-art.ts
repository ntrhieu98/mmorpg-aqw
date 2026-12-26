// Content-batch art derived from the painted pictures in docs/concepts: regrade, mirror, matte, drawn overlays.
// One table entry per monster, hero set and map. Deterministic: every random scatter has its own seed.
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import { buildHeroHsvRecolorPair, exportFittedEntityWebp, type RgbaImage } from './alpha-matte.js';
import { DERIVED_MAPS } from './derived-maps.js';

type HSV = [number, number, number];
type Pt = [number, number];
export type GradeFn = (h: number, s: number, v: number, x: number, y: number) => HSV;

export function toHsv(r: number, g: number, b: number): HSV {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b), d = max - Math.min(r, g, b);
  let h = 0;
  if (d) h = (((max === r ? (g - b) / d : max === g ? (b - r) / d + 2 : (r - g) / d + 4) * 60) + 360) % 360;
  return [h, max ? d / max : 0, max];
}

function toRgb([h, s, v]: HSV): [number, number, number] {
  const c = (x: number) => Math.max(0, Math.min(1, x));
  const sv = c(s), vv = c(v), hh = ((h % 360) + 360) % 360;
  const f = (n: number) => { const k = (n + hh / 60) % 6; return Math.round(255 * (vv - vv * sv * Math.max(0, Math.min(k, 4 - k, 1)))); };
  return [f(5), f(3), f(1)];
}

/** Per-pixel HSV regrade; x/y are pixel coordinates so rules can be limited to a drawn region. */
export function grade(img: RgbaImage, fn: GradeFn): RgbaImage {
  const d = Buffer.from(img.data);
  for (let i = 0, p = 0; i < d.length; i += 4, p++) {
    if (!d[i + 3]) continue;
    const [h, s, v] = toHsv(d[i]!, d[i + 1]!, d[i + 2]!);
    const [r, g, b] = toRgb(fn(h, s, v, p % img.width, Math.floor(p / img.width)));
    d[i] = r; d[i + 1] = g; d[i + 2] = b;
  }
  return { ...img, data: d };
}

export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function inPoly(x: number, y: number, poly: Pt[]): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [xi, yi] = poly[i]!, [xj, yj] = poly[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Removes the pale studio fringe left outside the ink line, so brightening grades do not outline sprites. */
function defringe(img: RgbaImage, passes = 3): RgbaImage {
  const { width: w, height: h } = img;
  const d = Buffer.from(img.data);
  for (let pass = 0; pass < passes; pass++) {
    const a = Uint8Array.from({ length: w * h }, (_, p) => d[p * 4 + 3]!);
    for (let p = 0; p < w * h; p++) {
      if (!a[p]) continue;
      const x = p % w, y = (p - x) / w;
      const edge = x === 0 || y === 0 || x === w - 1 || y === h - 1 || a[p - 1]! < 40 || a[p + 1]! < 40 || a[p - w]! < 40 || a[p + w]! < 40;
      if (!edge) continue;
      const i = p * 4;
      const [, s, v] = toHsv(d[i]!, d[i + 1]!, d[i + 2]!);
      if (v > 0.46 && s < (passes > 3 ? 0.3 : 0.2)) d[i + 3] = 0;
    }
  }
  return { data: d, width: w, height: h };
}

/** Flood-clears an enclosed pocket of studio background (pale, unsaturated) starting at each seed. */
function clearPockets(img: RgbaImage, seeds: Pt[]): RgbaImage {
  const { width: w, height: h } = img;
  const d = Buffer.from(img.data);
  const stack = seeds.map(([x, y]) => y * w + x);
  while (stack.length) {
    const p = stack.pop()!;
    if (p < 0 || p >= w * h || !d[p * 4 + 3]) continue;
    const [, s, v] = toHsv(d[p * 4]!, d[p * 4 + 1]!, d[p * 4 + 2]!);
    if (s > 0.09 || v < 0.82) continue;
    d[p * 4 + 3] = 0;
    stack.push(p - 1, p + 1, p - w, p + w);
  }
  return { data: d, width: w, height: h };
}

function mirror(img: RgbaImage): RgbaImage {
  const { width: w, height: h } = img;
  const d = Buffer.alloc(img.data.length);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) img.data.copy(d, (y * w + x) * 4, (y * w + w - 1 - x) * 4, (y * w + w - x) * 4);
  return { data: d, width: w, height: h };
}

/* ---------------------------------------------------------------- drawn overlays */

/** Recolor mask ids (see recolor-shader.ts). F is fixed art. */
const R = { base: '#ff0000', trim: '#00ff00', acc: '#0000ff', hair: '#ffff00', skin: '#ff00ff', eye: '#00ffff', fix: '#000000' } as const;
type Role = keyof typeof R;

interface Shape { d: string; fill: string; role?: Role; ink?: number; op?: number; line?: string; soft?: number }
const INK = '#1a1020';
const P = (d: string, fill: string, role: Role = 'fix', ink = 2.4): Shape => ({ d, fill, role, ink });
/** Flat detail without ink (shade, highlight): keeps the mask of what is under it. */
const F = (d: string, fill: string, op = 1): Shape => ({ d, fill, ink: 0, op });
const L = (d: string, line: string, w: number, role?: Role): Shape => ({ d, fill: 'none', line, ink: w, role });
/** Soft coloured glow; never part of the recolor mask. */
const G = (cx: number, cy: number, rx: number, ry: number, color: string, op = 0.8): Shape => ({ d: circle(cx, cy, rx, ry), fill: color, ink: 0, op, soft: 1 });

function circle(cx: number, cy: number, rx: number, ry = rx): string {
  return `M${cx - rx} ${cy}a${rx} ${ry} 0 1 0 ${rx * 2} 0a${rx} ${ry} 0 1 0 ${-rx * 2} 0Z`;
}

function star(cx: number, cy: number, outer: number, inner: number, points: number, turn = -Math.PI / 2): string {
  const pts = Array.from({ length: points * 2 }, (_, i) => {
    const r = i % 2 ? inner : outer, a = turn + (i * Math.PI) / points;
    return `${(cx + r * Math.cos(a)).toFixed(1)} ${(cy + r * Math.sin(a)).toFixed(1)}`;
  });
  return `M${pts.join('L')}Z`;
}

/** Hanging ice spike with a lit side. */
function icicle(x: number, y: number, len: number, w: number, lean = 0): Shape[] {
  return [
    P(`M${x - w} ${y}Q${x} ${y - w * 0.8} ${x + w} ${y}L${x + lean} ${y + len}Z`, '#bfe9ff', 'fix', 1.8),
    F(`M${x - w * 0.45} ${y + 2}L${x + lean - 0.5} ${y + len * 0.8}L${x + w * 0.05} ${y + 1}Z`, '#ffffff', 0.9),
  ];
}

/** Upright crystal cluster spike. */
function crystal(x: number, y: number, len: number, w: number, lean: number, fill = '#a8dcff'): Shape[] {
  return [
    P(`M${x - w} ${y}L${x + lean - w * 0.55} ${y - len * 0.72}L${x + lean} ${y - len}L${x + lean + w * 0.5} ${y - len * 0.7}L${x + w} ${y}Z`, fill, 'fix', 2.2),
    F(`M${x - w * 0.55} ${y - 2}L${x + lean - w * 0.3} ${y - len * 0.7}L${x + lean} ${y - len * 0.92}L${x} ${y - 2}Z`, '#ffffff', 0.7),
  ];
}

function barnacle(x: number, y: number, r: number): Shape[] {
  return [
    P(circle(x, y, r, r * 0.82), '#d6cfae', 'fix', 1.6),
    F(circle(x, y - r * 0.1, r * 0.45, r * 0.34), '#4a3f3a'),
    F(circle(x - r * 0.45, y - r * 0.4, r * 0.2), '#fbf6dc'),
  ];
}

async function renderShapes(shapes: Shape[], width: number, height: number, pad: Pad, asMask: boolean): Promise<Buffer> {
  const body = shapes.map((s, i) => {
    if (asMask && (s.role === undefined || s.soft)) return '';
    const stroke = s.line !== undefined
      ? `stroke="${asMask ? R[s.role!] : s.line}" stroke-width="${s.ink}" stroke-linecap="round"`
      : s.ink ? `stroke="${asMask ? R.fix : INK}" stroke-width="${s.ink}"` : '';
    const fill = s.fill === 'none' ? 'none' : asMask ? R[s.role!] : s.fill;
    if (s.soft && !asMask) {
      return `<radialGradient id="g${i}"><stop offset="0" stop-color="${s.fill}" stop-opacity="${s.op}"/><stop offset="1" stop-color="${s.fill}" stop-opacity="0"/></radialGradient><path d="${s.d}" fill="url(#g${i})"/>`;
    }
    return `<path d="${s.d}" fill="${fill}" ${stroke} stroke-linejoin="round" opacity="${asMask ? 1 : (s.op ?? 1)}"/>`;
  }).join('');
  const W = width + pad.l + pad.r, H = height + pad.t + pad.b;
  return sharp(Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${-pad.l} ${-pad.t} ${W} ${H}"${asMask ? ' shape-rendering="crispEdges"' : ''}>${body}</svg>`))
    .ensureAlpha().raw().toBuffer();
}

interface Pad { t: number; r: number; b: number; l: number }
const NO_PAD: Pad = { t: 0, r: 0, b: 0, l: 0 };

/** under-shapes, painted cut, over-shapes: returns the picture plus its mask (role colours of drawn parts and `rule`). */
async function assemble(img: RgbaImage, under: Shape[], over: Shape[], pad: Pad, rule?: (i: number, x: number, y: number) => Role) {
  const W = img.width + pad.l + pad.r, H = img.height + pad.t + pad.b;
  const raw = { width: W, height: H, channels: 4 as const };
  const padded = await sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } })
    .extend({ top: pad.t, bottom: pad.b, left: pad.l, right: pad.r, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .raw().toBuffer();
  const [u, o, um, om] = await Promise.all([
    renderShapes(under, img.width, img.height, pad, false), renderShapes(over, img.width, img.height, pad, false),
    renderShapes(under, img.width, img.height, pad, true), renderShapes(over, img.width, img.height, pad, true),
  ]);
  const data = await sharp(u, { raw }).composite([{ input: padded, raw }, { input: o, raw }]).raw().toBuffer();
  const mask = Buffer.alloc(W * H * 4);
  for (let p = 0; p < W * H; p++) {
    const i = p * 4, x = (p % W) - pad.l, y = Math.floor(p / W) - pad.t;
    const src = om[i + 3]! > 127 ? om : padded[i + 3]! > 127 ? null : um[i + 3]! > 127 ? um : null;
    let rgb: number[];
    if (src) rgb = [src[i]!, src[i + 1]!, src[i + 2]!];
    else rgb = hexRgb(R[rule && padded[i + 3]! > 0 ? rule(i, x, y) : 'fix']);
    mask[i] = rgb[0]! > 127 ? 255 : 0; mask[i + 1] = rgb[1]! > 127 ? 255 : 0; mask[i + 2] = rgb[2]! > 127 ? 255 : 0;
    mask[i + 3] = data[i + 3]!;
  }
  return { pic: { data, width: W, height: H }, mask: { data: mask, width: W, height: H } };
}

function hexRgb(hex: string): number[] {
  return [1, 3, 5].map((k) => Number.parseInt(hex.slice(k, k + 2), 16));
}

function contentBox(img: RgbaImage) {
  let x0 = img.width, y0 = img.height, x1 = 0, y1 = 0;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    if (img.data[(y * img.width + x) * 4 + 3]! <= 40) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { left: x0, top: y0, width: x1 - x0 + 1, height: y1 - y0 + 1 };
}

/* ---------------------------------------------------------------- monsters */

export interface Cuts {
  slime: RgbaImage; goblin: RgbaImage; skeleton: RgbaImage; malakor: RgbaImage;
  treant: RgbaImage; sentinel: RgbaImage; sera: RgbaImage; garrick: RgbaImage; orin: RgbaImage;
}

interface MonsterArt { base: keyof Cuts; mirrored?: boolean; height: number; grade: GradeFn; pad?: Partial<Pad>; under?: Shape[]; over?: Shape[] }

const between = (h: number, a: number, b: number) => h >= a && h < b;

// Goblin cloth hood (same green as its skin), with the face cut out again.
const GOB_HOOD: Pt[] = [[92, 74], [106, 38], [138, 24], [198, 8], [182, 34], [188, 62], [176, 92], [208, 112], [170, 132], [128, 134], [94, 112]];
const GOB_FACE: Pt[] = [[97, 64], [118, 50], [148, 60], [162, 48], [178, 60], [172, 96], [142, 112], [110, 104]];
const inHood = (x: number, y: number) => inPoly(x, y, GOB_HOOD) && !inPoly(x, y, GOB_FACE);

const SEAWEED = (x: number, y: number, len: number) => [
  L(`M${x} ${y}q-9 ${len * 0.3} 1 ${len * 0.55}t-3 ${len * 0.45}`, INK, 7),
  L(`M${x} ${y}q-9 ${len * 0.3} 1 ${len * 0.55}t-3 ${len * 0.45}`, '#3f8f5a', 4),
];

const flame = (x: number, y: number, s: number): Shape[] => [
  G(x, y - 14 * s, 24 * s, 34 * s, '#ff7a1a', 0.75),
  P(`M${x - 9 * s} ${y}C${x - 18 * s} ${y - 18 * s} ${x - 2 * s} ${y - 22 * s} ${x - 4 * s} ${y - 44 * s}C${x + 8 * s} ${y - 32 * s} ${x + 4 * s} ${y - 24 * s} ${x + 11 * s} ${y - 28 * s}C${x + 18 * s} ${y - 12 * s} ${x + 12 * s} ${y - 2 * s} ${x + 7 * s} ${y + 2 * s}Z`, '#ff8b1f', 'fix', 1.6),
  F(`M${x - 4 * s} ${y - 2 * s}C${x - 8 * s} ${y - 12 * s} ${x + 2 * s} ${y - 14 * s} ${x} ${y - 24 * s}C${x + 9 * s} ${y - 14 * s} ${x + 8 * s} ${y - 6 * s} ${x + 4 * s} ${y}Z`, '#ffe36a'),
];

export const MONSTER_ART: Record<string, MonsterArt> = {
  blightbark_stalker: {
    base: 'treant', height: 330,
    grade: (h, s, v) => {
      if (between(h, 90, 150) && s > 0.45 && v > 0.75) return [282, s * 0.75, v];
      if (between(h, 60, 170)) return [292, s * 0.55, v * 0.8];
      return [255, s * 0.35, v * 0.82];
    },
  },
  npc_maren: {
    base: 'sera', height: 268,
    grade: (h, s, v) => {
      if (between(h, 240, 305)) return [138, s * 0.9, v * 0.78];
      if (between(h, 305, 352)) return [20, s * 0.85, v * 0.62];
      return [h, s, v];
    },
  },
  npc_ysolde: {
    base: 'sera', height: 268, mirrored: true,
    grade: (h, s, v) => {
      if (between(h, 240, 305)) return [228, s * 0.95, v * 0.62];
      if (between(h, 305, 352)) return [215, s * 0.18, v * 1.08];
      return [h, s, v];
    },
  },
  npc_tobin: {
    base: 'orin', height: 272,
    grade: (h, s, v, _x, y) => {
      // Beard and hair, before the robe rules because their shadows are bluish too
      if (y < 125 && v > 0.3 && (s < 0.16 || between(h, 245, 310) || (s < 0.34 && between(h, 150, 300)))) return [24, 0.5, v * 0.58];
      if (between(h, 195, 245) && s > 0.25) return [30, s * 0.85, v * 0.98];
      if (between(h, 245, 310) && s > 0.2) return [150, s * 0.7, v * 0.75];
      return [h, s, v];
    },
  },
  brine_slime: {
    base: 'slime', height: 220,
    grade: (h, s, v) => (s > 0.15 ? [between(h, 40, 80) && v > 0.8 ? 165 : 188 + (h - 100) * 0.5, s * 1.1 + 0.08, v * (v > 0.85 ? 0.98 : 0.8)] : [h, s, v]),
    pad: { t: 6 },
    over: [
      P(star(126, 116, 22, 10, 5, -1.25), '#ff8a5c'),
      F(star(126, 114, 12, 5, 5, -1.25), '#ffc09a'),
      F(circle(126, 116, 2.4), '#b8452c'), F(circle(126, 105, 1.8), '#b8452c'), F(circle(135, 118, 1.8), '#b8452c'), F(circle(118, 121, 1.8), '#b8452c'),
      ...barnacle(56, 38, 9), ...barnacle(69, 29, 6), ...barnacle(48, 52, 5),
      ...barnacle(26, 122, 7),
    ],
  },
  frost_jelly: {
    base: 'slime', height: 220,
    grade: (h, s, v) => (v < 0.44 ? [214, 0.55, v * 0.95] : s > 0.1 ? [204 + (h - 100) * 0.12, s * 0.5, v * 0.5 + 0.5] : [h, s, v]),
    pad: { t: 26 },
    under: [...crystal(62, 40, 46, 11, -10), ...crystal(92, 30, 52, 10, -2), ...crystal(140, 56, 40, 10, 16)],
    over: [
      L('M126 100v32M112 108l28 16M112 124l28-16', '#ffffff', 3.4),
      L('M121 103l5 5 5-5M121 129l5-5 5 5', '#ffffff', 2.4),
      ...icicle(30, 132, 22, 6), ...icicle(146, 138, 20, 5),
    ],
  },
  ember_ooze: {
    base: 'slime', height: 220,
    grade: (h, s, v, _x, y) => {
      if (s <= 0.15) return [h, s, v];
      if (v > 0.82 || between(h, 40, 70)) return [30 + (v - 0.8) * 110, 0.95, Math.min(1, v * 1.1)];
      return [2 + v * 22, 0.92, v * (y < 70 ? 0.72 : 0.92)];
    },
    pad: { t: 30 },
    under: [...flame(72, 34, 0.9), ...flame(118, 16, 0.75)],
    over: [
      // cooled crust: a ragged cap and drifting plates
      P('M40 48C46 34 58 32 66 26C76 30 82 24 92 24C96 32 104 28 112 22C112 32 118 36 126 40L114 46C108 40 100 52 90 46C82 58 70 42 62 52C54 46 50 56 40 48Z', '#46262c', 'fix', 2),
      F('M50 42C60 32 74 32 88 28C76 36 62 36 50 42Z', '#7a4a48'),
      L('M58 44l10-6 9 3 12-8 12 3', '#ffb03a', 2.6),
      P('M112 108Q118 98 130 104Q142 100 146 112Q154 122 142 128Q136 140 124 134Q110 136 112 124Q104 116 112 108Z', '#46262c', 'fix', 2),
      F('M116 108Q124 103 134 108Q124 108 118 114Z', '#7a4a48'),
      L('M116 118l10 5 6-9 10 6M126 123l-2 9', '#ffb03a', 2.6),
      P('M16 112Q24 104 32 112Q40 122 30 130Q20 134 18 124Z', '#46262c', 'fix', 2),
    ],
  },
  harbor_corsair: {
    base: 'goblin', height: 300,
    grade: (h, s, v, x, y) => {
      if (inHood(x, y) && between(h, 50, 170)) return [356, 0.74, v * 1.05 + 0.04];
      if (between(h, 55, 160)) return [172, s * 0.8, v * 0.92];
      if (h <= 55 && s > 0.3 && y > 130) return [222, s * 0.8, v * 0.86];
      return [h, s, v];
    },
    over: [
      L('M97 53q48-17 84 4', INK, 11), L('M97 53q48-17 84 4', '#f2e6c8', 6),
      P(circle(116, 53, 4), '#e8c04a', 'fix', 1.5),
      // eye patch with strap
      L('M128 60L176 84', INK, 4),
      P('M135 63q14-8 25 2l-3 13q-11 9-21-1Z', '#241a2e'),
      // gold ear ring
      L(circle(197, 79, 9), INK, 6), L(circle(197, 79, 9), '#f0c14b', 3),
      // harbour sash
      P('M108 152q50 18 98-2l2 14q-48 24-102 4Z', '#2e5f8f'),
      P('M188 164l20 34-12-2-4 12-14-40Z', '#2e5f8f'),
    ],
  },
  sand_raider: {
    base: 'goblin', height: 300,
    grade: (h, s, v, x, y) => {
      if (inHood(x, y) && between(h, 50, 170)) return [40, 0.3, v * 1.5 + 0.1];
      if (between(h, 55, 160)) return [24, s * 0.85, v * 1.12];
      if (h <= 55 && s > 0.3 && y > 130) return [348, s, v * 0.85];
      return [h, s, v];
    },
    over: [
      // veil over nose and mouth
      P('M100 83q18 8 34 2 20 8 46-8l-6 34q-14 22-36 24-24-6-34-28Z', '#8c2f3c'),
      F('M112 96q20 10 52-6l-3 9q-24 16-46 7Z', '#b2485a'),
      L('M116 110q20 10 40-2M128 122q10 3 18-3', '#5c1c28', 2.6),
      // brow band with brass goggles
      L('M96 55q48-18 86 2', INK, 10), L('M96 55q48-18 86 2', '#5a3a28', 6),
      P(circle(120, 44, 11, 9), '#c9973a'), F(circle(120, 44, 6, 5), '#7fe0e8'),
      P(circle(150, 43, 11, 9), '#c9973a'), F(circle(150, 43, 6, 5), '#7fe0e8'),
    ],
  },
  drowned_captain: {
    base: 'skeleton', height: 376,
    grade: (h, s, v) => {
      if (between(h, 160, 215) && s > 0.3) return [96, s, v];
      if (h > 215 || s < 0.15) return [170, s * 1.1 + 0.2, v * 1.05];
      return [h, s, v];
    },
    pad: { t: 30 },
    over: [
      // bicorne hat over the helm
      P('M92 52C104 34 118 40 126 30C130 -6 156 -20 172 -16C200 -20 220 4 218 30C232 40 248 30 254 46C228 68 206 50 170 52C136 50 112 70 92 52Z', '#1f3b52'),
      F('M132 28C138 2 156 -10 172 -8C192 -10 208 4 210 24C190 14 156 14 132 28Z', '#2f5873'),
      L('M95 51C116 66 138 47 171 48C206 46 228 63 251 46', '#e3b54a', 5),
      P(circle(171, 18, 13), '#d9d2bc'), F(circle(166, 17, 3.4), INK), F(circle(176, 17, 3.4), INK), L('M165 26h12', INK, 2.2),
      ...barnacle(126, 132, 10), ...barnacle(141, 146, 7), ...barnacle(114, 147, 6),
      ...barnacle(262, 122, 11), ...barnacle(247, 110, 7), ...barnacle(272, 141, 6), ...barnacle(232, 388, 8), ...barnacle(105, 392, 7),
      ...SEAWEED(118, 150, 78), ...SEAWEED(264, 148, 70), ...SEAWEED(96, 62, 46), ...SEAWEED(176, 190, 92),
      ...SEAWEED(120, 318, 44), ...SEAWEED(195, 282, 40),
    ],
  },
  sandbound_king: {
    base: 'skeleton', height: 388,
    grade: (h, s, v) => {
      if (between(h, 160, 215) && s > 0.3) return [288, s, v];
      if (h > 215 || s < 0.2) return [40, s * 1.2 + 0.42, v * 1.42];
      return [h, s, v];
    },
    pad: { t: 46 },
    under: [
      G(172, 60, 110, 100, '#ffd45a', 0.7),
      P(circle(172, 58, 66), '#e8a92e'), F(circle(172, 58, 50), '#ffd75e'),
      L(circle(172, 58, 58), '#8a5416', 3),
    ],
    over: [
      // tall gold crown with gems
      P('M128 46L116 -2 143 16 150 -26 170 4 172 -42 188 6 206 -24 206 18 232 2 214 48Q172 34 128 46Z', '#f2bb32'),
      F('M136 38L128 8 146 24 154 -10 170 16 172 -26 175 14 162 34Z', '#ffe38a'),
      P('M126 40Q172 26 216 42L213 58Q172 44 130 56Z', '#c98a1e'),
      P('M172 36l9 11-9 11-9-11Z', '#7b3fd1', 'fix', 1.8), P(circle(146, 47, 5), '#d8414e', 'fix', 1.4), P(circle(199, 47, 5), '#d8414e', 'fix', 1.4),
      // royal collar
      P('M128 122Q176 176 224 118L232 136Q180 200 120 140Z', '#f2bb32'),
      L('M130 134Q176 184 226 130', '#2a7f86', 7),
    ],
  },
  rime_revenant: {
    base: 'skeleton', height: 356,
    grade: (h, s, v) => (between(h, 160, 215) && s > 0.3 ? [196, 0.45, 1] : [208, s * 0.7 + 0.1, v * 1.55 + 0.08]),
    pad: { t: 8 },
    under: [...crystal(122, 130, 62, 13, -30), ...crystal(146, 112, 48, 9, -18), ...crystal(258, 120, 66, 14, 34), ...crystal(232, 108, 44, 9, 16)],
    over: [
      ...icicle(112, 140, 42, 7), ...icicle(127, 148, 28, 6), ...icicle(268, 150, 40, 7), ...icicle(252, 156, 24, 5),
      ...icicle(140, 108, 18, 4), ...icicle(204, 108, 16, 4),
      ...icicle(92, 345, 34, 6), ...icicle(132, 320, 30, 5), ...icicle(178, 298, 26, 5), ...icicle(322, 228, 26, 5),
      ...icicle(24, 254, 30, 5), ...icicle(68, 238, 22, 4), ...icicle(190, 232, 34, 6),
      G(160, 75, 16, 12, '#9fe8ff', 0.8), G(184, 74, 16, 12, '#9fe8ff', 0.8),
    ],
  },
  tomb_guardian: {
    base: 'sentinel', height: 340,
    grade: (h, s, v) => (between(h, 160, 250) && s > 0.25 ? [168, s, v * 0.95] : [33, s * 0.6 + 0.4, v * 0.82]),
    over: [
      // striped stone headcloth
      P('M236 150Q232 104 272 100Q314 104 312 150L334 222 300 214 292 140Q272 122 252 140L240 218 210 224Z', '#d99a2b'),
      L('M244 128Q272 108 304 128M234 172l20-6M230 196l22-6M296 168l24 8M298 194l28 8', '#2a7f86', 7),
      P('M262 112l10-20 10 20-10 8Z', '#d8414e'),
      // scarab plate on the chest
      P('M222 248Q196 232 170 240Q188 262 222 268ZM278 248Q304 232 332 238Q312 262 278 268Z', '#2a9a9a'),
      P(circle(250, 262, 27, 32), '#1f7f86'), F(circle(243, 250, 9, 11), '#8ff0e8'), L('M250 244v48M226 262h48', INK, 2.4),
    ],
  },
  cinder_knight: {
    base: 'sentinel', height: 340,
    grade: (h, s, v) => {
      if (between(h, 160, 250) && s > 0.25) return [14 + v * 14, s * 1.3, v * 1.12];
      if (s > 0.25) return [12, s, v * 0.66];
      return [260, s * 0.4 + 0.07, v * 0.4];
    },
    pad: { t: 30 },
    under: [...flame(198, 196, 1.9), ...flame(360, 180, 2.1), ...flame(440, 330, 1.3)],
    over: [
      ...flame(272, 116, 1.6), ...flame(73, 40, 1.1), ...flame(130, 140, 0.8),
      G(262, 164, 56, 22, '#ff8a1f', 0.9), G(248, 262, 62, 62, '#ff7a1a', 0.85),
      // swept iron horns
      P('M240 150C214 146 204 122 210 96C220 118 232 126 250 132Z', '#2b222c'),
      P('M306 148C332 142 346 118 342 90C332 114 316 124 298 130Z', '#2b222c'),
      L('M222 270l18 16-6 22 14 18M284 250l-12 26 18 14M196 520l12 24-8 28M366 530l-10 30 14 20', '#ff9a2a', 3.4),
    ],
  },
  glacier_warden: {
    base: 'treant', height: 380,
    grade: (h, s, v) => (between(h, 62, 170) ? [194, s * 0.55, v * 1.35 + 0.1] : [214, s * 0.62, v * 1.3 + 0.06]),
    pad: { t: 46 },
    under: [
      ...crystal(172, 232, 118, 26, -62), ...crystal(210, 190, 92, 17, -30), ...crystal(438, 224, 120, 26, 70), ...crystal(400, 186, 90, 17, 30),
    ],
    over: [
      // crown of ice above the face
      ...crystal(306, 134, 72, 13, -28), ...crystal(328, 128, 100, 15, -8), ...crystal(356, 130, 118, 16, 4),
      ...crystal(386, 134, 88, 14, 24), ...crystal(408, 146, 56, 11, 32),
      P('M290 138L306 122L318 136L336 114L350 130L366 110L380 134L398 122L404 144L424 146L414 168Q396 150 378 156L368 140Q340 136 322 150L312 140L296 156Z', '#6fb8ea'),
      F('M296 138L306 128L316 142L336 122L350 138L366 120L378 142L396 130L402 148Q356 128 300 146Z', '#cdeeff', 0.85),
      ...icicle(178, 248, 52, 9), ...icicle(206, 254, 70, 10), ...icicle(234, 244, 40, 8), ...icicle(436, 244, 56, 9), ...icicle(464, 232, 36, 8),
      ...icicle(70, 448, 46, 9), ...icicle(98, 500, 40, 8), ...icicle(540, 448, 46, 9), ...icicle(512, 500, 40, 8),
      ...icicle(330, 232, 64, 9), ...icicle(356, 240, 46, 8), ...icicle(150, 130, 40, 6), ...icicle(466, 130, 40, 6),
      ...icicle(118, 395, 42, 7), ...icicle(490, 392, 42, 7),
      G(322, 320, 70, 80, '#7fe4ff', 0.75),
    ],
  },
  pyraxis: {
    base: 'malakor', height: 484,
    grade: (h, s, v) => ((h > 300 || h < 20) && s > 0.42 ? [8 + 40 * v, 1, v * 1.18] : [12, s * 0.75, v * 0.74]),
    pad: { t: 56, l: 8, r: 8 },
    under: [
      G(190, 140, 190, 185, '#ff8a1f', 0.85),
      // burning halo behind the head
      L(circle(190, 122, 104), INK, 20), L(circle(190, 122, 104), '#ff8b1f', 14), L(circle(190, 122, 104), '#ffe36a', 5),
      ...[-160, -125, -90, -55, -20].flatMap((deg) => {
        const a = (deg * Math.PI) / 180;
        return flame(Math.round(190 + 108 * Math.cos(a)), Math.round(122 + 108 * Math.sin(a) + 12), 1.35);
      }),
    ],
    over: [
      // long obsidian horns with molten cores
      P('M138 118C86 104 62 62 76 8C92 56 118 74 160 88Z', '#2a1a22'), L('M136 104C106 90 86 68 80 34', '#ff9a2a', 3.5),
      P('M214 100C262 82 292 42 286 -14C272 34 242 62 200 70Z', '#2a1a22'), L('M214 86C248 68 272 38 281 4', '#ff9a2a', 3.5),
      P('M172 100L182 50 196 98Z', '#2a1a22'), L('M183 66l1 28', '#ffb03a', 3),
      G(200, 278, 76, 72, '#ffd04a', 0.85), G(165, 146, 34, 22, '#ffe36a', 0.9),
      ...flame(198, 292, 0.9), ...flame(372, 340, 0.7), ...flame(505, 420, 1.0),
    ],
  },
};

/** Pale pockets the shared matte keeps (between arm and hip, inside loops). */
const POCKETS: Partial<Record<keyof Cuts, Pt[]>> = {
  sentinel: [[356, 385], [362, 392]],
};

/** The slime's leaf is painted over with body colour so the three slime monsters do not carry it. */
const LEAF: Pt[] = [[101, 137], [106, 116], [119, 99], [137, 91], [149, 92], [146, 112], [135, 129], [118, 137]];

function patchLeaf(img: RgbaImage): RgbaImage {
  const d = Buffer.from(img.data);
  for (let y = 0; y < img.height; y++) {
    const xs = Array.from({ length: img.width }, (_, x) => x).filter((x) => inPoly(x, y, LEAF));
    if (!xs.length) continue;
    const a = xs[0]! - 2, b = xs[xs.length - 1]! + 2;
    for (const x of xs) {
      const t = (x - a) / (b - a), i = (y * img.width + x) * 4;
      for (let k = 0; k < 3; k++) d[i + k] = Math.round(img.data[(y * img.width + a) * 4 + k]! * (1 - t) + img.data[(y * img.width + b) * 4 + k]! * t);
    }
  }
  return { ...img, data: d };
}

function prepare(cuts: Cuts, key: keyof Cuts): RgbaImage {
  const img = defringe(clearPockets(cuts[key], POCKETS[key] ?? []), key === 'slime' ? 4 : 3);
  return key === 'slime' ? patchLeaf(img) : img;
}

export async function renderMonster(cuts: Cuts, id: string): Promise<RgbaImage> {
  const art = MONSTER_ART[id]!;
  const cut = grade(prepare(cuts, art.base), art.grade);
  const { pic } = await assemble(art.mirrored ? mirror(cut) : cut, art.under ?? [], art.over ?? [], { ...NO_PAD, ...art.pad });
  return pic;
}

/* ---------------------------------------------------------------- hero sets */

interface HeroArt {
  base: keyof Cuts;
  mirrored: boolean;
  maxH: number;
  grade: GradeFn;
  /** Theme rule of the recolor mask, run on the graded and mirrored cut. */
  rule: (h: number, s: number, v: number, x: number, y: number) => Role;
  /** Brings recolorable art into the grey range the shader expects (highlights only above ~0.77). */
  gain: Partial<Record<Role, number>>;
  erase?: Pt[];
  pad?: Partial<Pad>;
  under: Shape[];
  over: Shape[];
  portrait: [number, number, number];
}

// Sentinel is 544 wide; mirrored x = 543 - source x.
const SUN_HALBERD_HEAD: Pt[] = [[350, 0], [543, 0], [543, 262], [405, 262], [385, 200], [350, 150]];
// Torn cloth of the mirrored skeleton; position decides cloth vs plate where saturation alone speckles.
const GRAVE_CLOTH: Pt[][] = [
  [[236, 162], [262, 175], [348, 250], [345, 330], [262, 345], [240, 262]],
  [[30, 262], [74, 262], [88, 318], [78, 372], [28, 372]],
  [[152, 222], [190, 222], [190, 345], [152, 345]],
];
const GAR = {
  // Garrick is 288 wide; mirrored x = 287 - source x.
  hair: [[88, 40], [100, 20], [130, 8], [168, 24], [176, 46], [170, 66], [154, 40], [128, 32], [106, 40], [102, 70], [100, 88], [86, 86], [88, 66]] as Pt[],
  beard: [[96, 70], [112, 82], [132, 78], [152, 82], [168, 70], [176, 96], [158, 118], [134, 126], [112, 116], [98, 96]] as Pt[],
  face: [[98, 38], [128, 26], [160, 36], [170, 66], [160, 98], [134, 106], [106, 96], [96, 66]] as Pt[],
  armR: [[199, 182], [208, 180], [220, 186], [250, 180], [246, 199], [234, 210], [217, 211], [203, 196]] as Pt[],
  armL: [[4, 172], [52, 182], [70, 234], [28, 250], [8, 220]] as Pt[],
  hammer: [[14, 4], [92, 4], [92, 100], [14, 100]] as Pt[],
  // throat and ear: skin only where saturated, so the cream collar stays cloth
  neck: [
    [[90, 86], [102, 90], [155, 90], [157, 108], [146, 118], [136, 126], [126, 118], [110, 113], [101, 104], [92, 90]],
    [[92, 50], [101, 52], [103, 68], [96, 70]],
  ] as Pt[][],
  legs: [
    [[57, 327], [79, 327], [79, 357], [112, 363], [108, 390], [84, 397], [66, 393], [47, 384], [47, 370], [55, 348]],
    [[133, 366], [160, 362], [194, 352], [195, 380], [190, 389], [162, 395], [134, 387]],
  ] as Pt[][],
};
const SERA = {
  skin: [
    [[96, 36], [118, 24], [150, 40], [152, 72], [136, 92], [112, 96], [98, 68]],
    [[104, 88], [130, 92], [132, 110], [168, 118], [160, 140], [134, 150], [120, 140], [92, 136], [86, 118], [106, 108]],
    [[196, 112], [252, 112], [252, 152], [214, 158], [196, 150]],
    [[10, 236], [46, 222], [56, 240], [40, 268], [10, 272]],
    [[72, 123], [76, 110], [90, 101], [101, 108], [104, 118], [112, 123], [98, 124]],
    [[136, 104], [152, 106], [161, 114], [162, 120], [148, 124], [138, 128]],
  ] as Pt[][],
  // off-shoulder collar: its lavender highlight would otherwise read as silver hair
  cloth: [
    [[67, 122], [95, 124], [122, 128], [128, 133], [108, 131], [100, 136], [75, 145], [63, 142]],
    [[160, 118], [169, 116], [176, 135], [165, 134], [152, 127], [143, 131]],
  ] as Pt[][],
  eyes: [[[104, 49], [120, 49], [120, 60], [104, 60]], [[132, 49], [147, 49], [147, 60], [132, 60]]] as Pt[][],
};

export const HERO_ART: Record<string, HeroArt> = {
  sunward: {
    base: 'sentinel', mirrored: true, maxH: 520,
    grade: (h, s, v) => {
      if (between(h, 160, 250) && s > 0.25) return v > 0.82 ? [44, s * 0.5, v] : [14, s * 1.15, v];
      if (s < 0.18 && v > 0.5) return [40, s + 0.1, v];
      return [h, s, v];
    },
    rule: (h, s, v, x) => {
      if (x > 390 && x < 500 && s < 0.2) return 'fix'; // spear shaft
      if (between(h, 4, 24) && s > 0.45) return 'acc';
      if (between(h, 26, 58) && s > 0.26) return 'trim';
      if (s <= 0.26 && v > 0.45) return 'base';
      return 'fix';
    },
    gain: { base: 0.74, trim: 0.92, acc: 1.02 },
    erase: SUN_HALBERD_HEAD,
    pad: { t: 0, l: 10 },
    under: [
      G(272, 160, 132, 118, '#ffd45a', 0.55),
      P(star(272, 172, 108, 74, 14), '#f0a92c', 'trim'),
      P(circle(272, 172, 72), '#ffd45a', 'trim'), P(circle(272, 172, 56), '#fff0a8', 'acc', 1.8),
      // long half cape on the back shoulder
      P('M192 205C120 230 92 330 74 470C96 455 104 470 112 492C126 462 140 468 150 486C164 440 196 372 224 250Z', '#c4542a', 'acc'),
      F('M188 222C136 260 112 340 100 440C130 390 140 330 190 250Z', '#8f3218', 0.75),
      L('M74 468C96 455 104 470 112 490C126 462 140 468 150 484', '#f0b83c', 6, 'trim'),
    ],
    over: [
      // sun finial replacing the axe head
      L('M446 266L440 196', INK, 15), L('M446 266L440 196', '#d9a63a', 9, 'trim'),
      G(438, 168, 58, 58, '#ffd45a', 0.7),
      P(star(438, 170, 42, 22, 10), '#f4b62e', 'trim'), P(circle(438, 170, 18), '#fff0a8', 'acc'),
      P('M434 128L440 106 446 128Z', '#f4f0e0', 'fix'),
      P('M430 262h32v14h-32Z', '#d9a63a', 'trim'),
      // sun crest on the helm
      P('M250 128Q238 96 254 78Q256 98 272 98Q288 96 292 76Q308 98 296 128Q272 112 250 128Z', '#f4b62e', 'trim'),
      P(circle(272, 100, 9), '#fff0a8', 'acc', 1.6),
    ],
    portrait: [272, 165, 180],
  },
  gravebound: {
    base: 'skeleton', mirrored: true, maxH: 520,
    grade: (h, s, v, x, y) => {
      if (between(h, 160, 215) && s > 0.3) return [105, s, v];
      if (GRAVE_CLOTH.some((p) => inPoly(x, y, p)) && between(h, 230, 350) && s > 0.18) return [208, Math.max(s * 0.8, 0.34), v * 1.22 + 0.04];
      // cloth is the more saturated purple, plate the greyer one
      if (between(h, 262, 345) && s > 0.24) return [208, s * 0.8, v * 1.22 + 0.04];
      if (h >= 200 || s < 0.14) return [150, s * 0.5 + 0.06, v * 1.18 + 0.02];
      return [h, s, v];
    },
    rule: (h, s, v, x, y) => {
      if (between(h, 80, 130) && s > 0.45 && y < 100) return 'eye';
      if (between(h, 185, 235) && s > 0.2) return 'trim';
      if (between(h, 20, 70)) return s > 0.42 ? 'acc' : 'fix'; // leather / bone
      // sword steel stays fixed
      if (inPoly(x, y, [[84, 208], [128, 232], [210, 280], [330, 368], [320, 384], [272, 378], [248, 368], [236, 352], [110, 292], [72, 240]])) return 'fix';
      if (s <= 0.24 && v > 0.2) return 'base';
      return 'fix';
    },
    gain: { base: 1.12, trim: 1.1 },
    pad: { t: 34, l: 6, r: 40 },
    under: [
      G(170, 70, 100, 100, '#7dffb0', 0.45),
      // tattered high collar behind the shoulders
      P('M160 150Q104 112 80 34Q76 76 46 92Q68 104 60 136Q82 134 80 170L150 190ZM196 150Q250 108 276 30Q282 74 312 88Q288 102 296 134Q272 132 276 170L200 190Z', '#2f4a6a', 'trim'),
      F('M150 146Q108 112 86 58Q92 110 100 160ZM208 146Q248 108 270 54Q268 110 256 160Z', '#16233a', 0.85),
    ],
    over: [
      // deep hood over the helm
      P('M122 132C104 92 116 40 138 20Q160 -2 186 -4Q212 -6 232 -22Q224 -4 220 8C246 32 252 90 232 128L206 146C216 100 208 58 188 46Q170 36 154 48C138 62 134 100 142 138Z', '#3d6488', 'trim'),
      F('M124 108C116 66 134 30 166 12Q190 0 214 8C180 14 148 36 136 68Q126 90 130 122Z', '#86b4d4', 0.65),
      F('M204 16C234 36 244 76 232 118L212 136C222 90 220 52 204 16Z', '#22344e', 0.8),
      L('M148 134C140 96 142 66 156 50Q170 38 188 48C206 62 212 98 206 140', '#22344e', 5),
      P(circle(178, 22, 8), '#9dffc4', 'acc', 2),
      // grave lantern hanging from the free hand
      L('M266 254q18 18 14 40', INK, 6), L('M266 254q18 18 14 40', '#8c8f98', 2.6),
      G(281, 322, 44, 44, '#8dffb4', 0.85),
      P('M262 298h38l-6-12h-26ZM266 298h30l4 40h-38ZM264 338h34v9h-34Z', '#4a5560', 'base'),
      P('M271 303h20l2 30h-24Z', '#c8ffd9', 'acc', 1.6),
      L('M281 303v30', '#3a4450', 2.4),
    ],
    portrait: [177, 70, 150],
  },
  forgeheart: {
    base: 'garrick', mirrored: true, maxH: 524,
    grade: (h, s, v, x, y) => {
      if (inPoly(x, y, GAR.hair) || inPoly(x, y, GAR.beard) || inPoly(x, y, GAR.face) || inPoly(x, y, GAR.armL) || inPoly(x, y, GAR.armR)) return [h, s, v];
      if (GAR.neck.some((p) => inPoly(x, y, p)) && between(h, 6, 42) && s > 0.35) return [h, s, v];
      if (inPoly(x, y, GAR.hammer) && s < 0.3) return [260, s + 0.1, v * 0.7];
      if (s < 0.28 && v > 0.55) return [225, 0.14, v * 0.66]; // linen shirt -> iron
      return [h > 60 ? 6 : h * 0.45, s * 1.05, v * 1.04];
    },
    rule: (h, s, v, x, y) => {
      const flesh = between(h, 6, 42) && s > 0.2 && v > 0.42;
      if ((inPoly(x, y, GAR.beard) || inPoly(x, y, GAR.hair)) && s > 0.45 && !(flesh && s < 0.52)) return 'hair';
      if (inPoly(x, y, GAR.face) || inPoly(x, y, GAR.armL) || inPoly(x, y, GAR.armR)) return flesh ? 'skin' : 'fix';
      if (GAR.neck.some((p) => inPoly(x, y, p)) && flesh && s > 0.35) return 'skin';
      if (inPoly(x, y, GAR.hammer)) return 'fix';
      if (between(h, 200, 260) && s < 0.3) return 'trim';
      if (GAR.legs.some((p) => inPoly(x, y, p))) return 'fix';
      if (s > 0.25 && v > 0.22) return 'base';
      return 'fix';
    },
    gain: { base: 1.16, trim: 1.05, hair: 1.05 },
    pad: { t: 14, l: 16, r: 16 },
    under: [
      P('M96 128C40 190 20 320 16 456C40 440 52 456 64 474C84 446 102 460 118 472L182 470C198 452 216 462 230 478C244 452 258 448 278 462C266 320 244 196 196 128Z', '#3c3440', 'trim'),
      F('M70 240C52 320 40 380 36 440C62 390 74 320 84 252ZM214 250C236 330 248 390 262 444C228 400 210 320 200 252Z', '#5c5162', 0.7),
      F('M96 140C60 210 44 320 40 430C70 370 66 250 112 160ZM196 140C236 220 252 330 256 430C236 350 222 250 184 164Z', '#211c28', 0.8),
    ],
    over: [
      // molten hammer head
      G(52, 52, 62, 62, '#ff8a1f', 0.75),
      L('M36 26l18 20-10 16 16 20M54 46l20-6M44 62l-14 8', '#ffb03a', 4.5, 'acc'),
      // layered iron pauldron on the free shoulder
      P('M100 112Q60 100 36 130Q20 152 22 176Q56 152 100 160Q108 134 100 112Z', '#8d8794', 'trim', 3),
      F('M92 116Q60 110 42 134Q68 118 96 128Z', '#d2cdd8', 0.9),
      P('M22 176Q58 154 98 164L94 184Q62 176 28 198Z', '#6d6776', 'trim', 3),
      P('M28 198Q60 178 90 186L86 202Q62 196 36 214Z', '#5a5462', 'trim', 3),
      P(circle(46, 146, 4.5), '#e0a93c', 'acc', 1.6), P(circle(86, 130, 4.5), '#e0a93c', 'acc', 1.6),
      // forge heart on the bib
      G(144, 190, 46, 46, '#ff8a1f', 0.85),
      P('M144 214C118 196 120 170 134 170Q142 170 144 180Q146 170 154 170C168 170 170 196 144 214Z', '#ffa42c', 'acc', 3),
      F('M144 206C130 194 130 180 138 180Q143 181 144 190Q148 180 153 182C160 188 154 200 144 206Z', '#ffe680'),
      // circlet with a small flame crest
      P('M102 38Q134 22 166 38L164 48Q134 34 104 50Z', '#8d8794', 'trim'),
      ...flame(134, 30, 0.55),
    ],
    portrait: [134, 70, 122],
  },
  starweaver: {
    base: 'sera', mirrored: false, maxH: 530,
    grade: (h, s, v, x, y) => {
      if (SERA.skin.some((p) => inPoly(x, y, p)) && between(h, 5, 45)) return [h, s, v];
      if (y < 190 && x < 175 && (h >= 312 || h < 4) && s > 0.3) return [230, 0.16, v * 1.12 + 0.02]; // hair -> starlight silver
      if (between(h, 235, 320)) return [224, s * 1.12, v * 0.9];
      return [h, s, v];
    },
    rule: (h, s, v, x, y) => {
      if (SERA.eyes.some((p) => inPoly(x, y, p)) && between(h, 200, 300) && s > 0.2) return 'eye';
      if (SERA.skin.some((p) => inPoly(x, y, p)) && (h < 45 || h > 345) && s > 0.08 && v > 0.5) return 'skin';
      if (SERA.cloth.some((p) => inPoly(x, y, p)) && between(h, 195, 285)) return 'base';
      if (y < 195 && x < 175 && between(h, 215, 250) && s < 0.3 && v > 0.3) return 'hair';
      if (between(h, 30, 62) && s > 0.3) return 'trim';
      if (y > 250 && between(h, 195, 285) && s > 0.12 && v > 0.25) return v > 0.75 ? 'acc' : 'base';
      if (between(h, 195, 262) && s > 0.3) return v > 0.72 ? 'acc' : 'base';
      return 'fix';
    },
    gain: { base: 1.12, acc: 0.95, hair: 0.82 },
    pad: { t: 30, l: 34, r: 30 },
    under: [
      G(122, 62, 100, 100, '#a9c4ff', 0.6),
      // crescent-and-star halo
      L(circle(122, 66, 68), INK, 13), L(circle(122, 66, 68), '#f0c860', 8, 'trim'),
      ...[-180, -135, -90, -45, 0].flatMap((deg) => {
        const a = (deg * Math.PI) / 180;
        return [P(star(Math.round(122 + 68 * Math.cos(a)), Math.round(66 + 68 * Math.sin(a)), 13, 5, 4), '#fff3b8', 'acc', 1.8)];
      }),
      // night-sky mantle
      P('M92 116C30 160 -6 280 -26 420C-4 404 10 420 22 438C44 410 70 420 84 440L190 436C208 416 226 420 246 436C272 416 278 420 290 428C262 300 236 180 160 116Z', '#1c2350', 'acc'),
      F('M96 128C48 180 20 280 6 390C40 330 44 220 112 140ZM166 130C220 200 250 310 262 400C228 340 204 230 156 146Z', '#0e1232', 0.85),
      ...[[40, 250], [26, 330], [58, 380], [14, 396], [232, 270], [248, 356], [218, 398], [262, 408], [62, 190], [206, 196]].map(([x, y]) => P(star(x!, y!, 7, 2.4, 4), '#fff3b8', 'trim', 0)),
    ],
    over: [
      // star diadem
      L('M96 32Q124 14 154 34', INK, 7), L('M96 32Q124 14 154 34', '#f0c860', 3.5, 'trim'),
      P(star(127, 18, 15, 6, 5), '#fff3b8', 'acc', 2),
      // woven star orb above the open hand
      G(232, 94, 52, 52, '#8fd8ff', 0.85),
      P(circle(232, 94, 21), '#8fe0ff', 'acc'), F(circle(224, 86, 8), '#ffffff', 0.9),
      L(circle(232, 94, 34, 11), INK, 5), L(circle(232, 94, 34, 11), '#f0c860', 2.4, 'trim'),
      P(star(232, 94, 13, 4, 4), '#ffffff', 'fix', 1.2),
      P(star(262, 62, 9, 3, 4), '#fff3b8', 'acc', 1.4), P(star(206, 56, 6, 2, 4), '#fff3b8', 'acc', 1.2), P(star(272, 122, 6, 2, 4), '#fff3b8', 'acc', 1.2),
    ],
    portrait: [124, 68, 124],
  },
};

/** Replaces each masked pixel with the most common mask colour around it, so HSV noise does not speckle. */
function smoothMask(mask: Buffer, w: number, h: number): Buffer {
  const out = Buffer.from(mask);
  const key = (i: number) => (mask[i]! ? 1 : 0) | (mask[i + 1]! ? 2 : 0) | (mask[i + 2]! ? 4 : 0);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = (y * w + x) * 4;
    if (!mask[i + 3]) continue;
    const votes = new Array<number>(8).fill(0);
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const n = i + (dy * w + dx) * 4;
      if (mask[n + 3]) votes[key(n)]!++;
    }
    const best = votes.indexOf(Math.max(...votes));
    if (votes[best]! < 5 || votes[key(i)]! > 2) continue;
    out[i] = best & 1 ? 255 : 0; out[i + 1] = best & 2 ? 255 : 0; out[i + 2] = best & 4 ? 255 : 0;
  }
  return out;
}

export async function renderHero(cuts: Cuts, key: string) {
  const art = HERO_ART[key]!;
  let img = prepare(cuts, art.base);
  if (art.mirrored) img = mirror(img);
  img = grade(img, art.grade);
  if (art.erase) {
    for (let p = 0; p < img.width * img.height; p++) {
      if (inPoly(p % img.width, Math.floor(p / img.width), art.erase)) img.data[p * 4 + 3] = 0;
    }
  }
  const role = (i: number, x: number, y: number): Role => {
    const [h, s, v] = toHsv(img.data[i - 0]!, img.data[i + 1]!, img.data[i + 2]!);
    return art.rule(h, s, v, x, y);
  };
  const pad = { ...NO_PAD, ...art.pad };
  // `rule` reads the unpadded cut, so index it by cut coordinates, not by the padded offset.
  const { pic, mask } = await assemble(img, art.under, art.over, pad, (_i, x, y) => role((y * img.width + x) * 4, x, y));

  const box = contentBox(pic);
  // The rig anchors at (0.5, 0.96): centre the canvas on the feet.
  let fx0 = pic.width, fx1 = 0;
  for (let y = box.top + Math.floor(box.height * 0.93); y < box.top + box.height; y++) {
    for (let x = 0; x < pic.width; x++) if (pic.data[(y * pic.width + x) * 4 + 3]! > 200) { fx0 = Math.min(fx0, x); fx1 = Math.max(fx1, x); }
  }
  const feet = Math.round((fx0 + fx1) / 2) - box.left;
  const half = Math.max(feet, box.width - feet);
  const scale = (art.maxH - 12) / box.height;
  const fit = async (src: RgbaImage, kernel: 'lanczos3' | 'nearest') => {
    const cropped = await sharp(src.data, { raw: { width: src.width, height: src.height, channels: 4 } })
      .extract(box)
      .extend({ left: half - feet, right: half - (box.width - feet), background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .raw().toBuffer();
    const out = await sharp(cropped, { raw: { width: half * 2, height: box.height, channels: 4 } })
      .resize(Math.round(half * 2 * scale), art.maxH - 12, { fit: 'fill', kernel })
      .raw().toBuffer({ resolveWithObject: true });
    const framed = await sharp(out.data, { raw: { width: out.info.width, height: out.info.height, channels: 4 } })
      .extend({ top: 6, bottom: 6, left: 6, right: 6, background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .raw().toBuffer({ resolveWithObject: true });
    return { data: framed.data, width: framed.info.width, height: framed.info.height };
  };
  const full = await fit(pic, 'lanczos3');
  const small = await fit(mask, 'nearest');
  const roles = smoothMask(small.data, small.width, small.height);
  // the resize premultiplies alpha and can round 255 down to 254; the shader contract wants flat colors
  for (let i = 0; i < roles.length; i += 4) for (let k = 0; k < 3; k++) roles[i + k] = roles[i + k]! > 127 ? 255 : 0;
  for (let i = 0; i < roles.length; i += 4) {
    const a = full.data[i + 3]!;
    const lum = 0.299 * full.data[i]! + 0.587 * full.data[i + 1]! + 0.114 * full.data[i + 2]!;
    if (a < 20) full.data.fill(0, i, i + 4);
    if (a < 20 || lum < 48 || Math.max(full.data[i]!, full.data[i + 1]!, full.data[i + 2]!) < 52) roles[i] = roles[i + 1] = roles[i + 2] = 0;
    roles[i + 3] = a < 20 ? 0 : a;
  }
  const names = Object.keys(R) as Role[];
  const { diffuse, mask: finalMask } = buildHeroHsvRecolorPair(full, (i, v) => {
    const rgb: [number, number, number] = [roles[i]!, roles[i + 1]!, roles[i + 2]!];
    const name = names.find((n) => hexRgb(R[n]).every((c, k) => c === rgb[k]))!;
    return name === 'fix' ? null : { rgb, v: v * (art.gain[name] ?? 1) };
  });
  return { full, diffuse, mask: finalMask };
}

async function portraitOf(full: RgbaImage, key: string, cuts: Cuts, outPath: string): Promise<void> {
  const art = HERO_ART[key]!;
  const pad = { ...NO_PAD, ...art.pad };
  const src = prepare(cuts, art.base);
  const { pic } = await assemble(
    (() => {
      const g = grade(art.mirrored ? mirror(src) : src, art.grade);
      if (art.erase) for (let p = 0; p < g.width * g.height; p++) if (inPoly(p % g.width, Math.floor(p / g.width), art.erase)) g.data[p * 4 + 3] = 0;
      return g;
    })(),
    art.under, art.over, pad,
  );
  const [cx, cy, side] = art.portrait;
  const big = await sharp(pic.data, { raw: { width: pic.width, height: pic.height, channels: 4 } })
    .extend({ top: side, bottom: side, left: side, right: side, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .raw().toBuffer({ resolveWithObject: true });
  const head = await sharp(big.data, { raw: { width: big.info.width, height: big.info.height, channels: 4 } })
    .extract({ left: cx + pad.l + side - (side >> 1), top: cy + pad.t + side - (side >> 1), width: side, height: side })
    .resize(128, 128).png().toBuffer();
  const back = `<svg xmlns="http://www.w3.org/2000/svg" width="128" height="128"><radialGradient id="b" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="#5a5270"/><stop offset="1" stop-color="#1c1828"/></radialGradient><rect width="128" height="128" fill="url(#b)"/></svg>`;
  await sharp(Buffer.from(back)).composite([{ input: head }]).flatten().webp({ quality: 92 }).toFile(outPath);
}

/* ---------------------------------------------------------------- build */

export async function buildDerivedArt(cuts: Cuts, conceptsDir: string, outAssetsDir: string) {
  const entityDir = resolve(outAssetsDir, 'entities');
  const heroesDir = resolve(outAssetsDir, 'heroes');
  const entityFiles: string[] = [];
  for (const [id, art] of Object.entries(MONSTER_ART)) {
    const pic = await renderMonster(cuts, id);
    await exportFittedEntityWebp(pic, contentBox(pic), resolve(entityDir, `${id}.webp`), art.height);
    entityFiles.push(`${id}.webp`);
  }
  const heroFiles: string[] = [];
  const png = (img: RgbaImage, path: string) =>
    sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path);
  for (const key of Object.keys(HERO_ART)) {
    const { full, diffuse, mask } = await renderHero(cuts, key);
    await portraitOf(full, key, cuts, resolve(heroesDir, `${key}_portrait.webp`));
    await sharp(full.data, { raw: { width: full.width, height: full.height, channels: 4 } })
      .webp({ quality: 94, alphaQuality: 100, effort: 5 })
      .toFile(resolve(heroesDir, `${key}_full.webp`));
    await png(diffuse, resolve(heroesDir, `${key}_diffuse.png`));
    await png(mask, resolve(heroesDir, `${key}_mask.png`));
    heroFiles.push(`${key}_portrait.webp`, `${key}_full.webp`, `${key}_diffuse.png`, `${key}_mask.png`);
  }
  const mapIds: string[] = [];
  for (const [mapId, paint] of Object.entries(DERIVED_MAPS)) {
    const dir = resolve(outAssetsDir, 'maps', mapId);
    await mkdir(dir, { recursive: true });
    await paint(conceptsDir, dir);
    mapIds.push(mapId);
  }
  return { entityFiles, heroFiles, mapIds };
}
