// Backdrops of the content update: each is a mirrored and regraded concept painting with drawn scenery baked into
// layer 0. Scenery is authored on a 1200x540 grid and rendered at 2400x1080; the walkable band is y 379..521 there.
import sharp from 'sharp';
import { resolve } from 'node:path';
import type { RgbaImage } from './alpha-matte.js';
import { grade, seeded, toHsv, type GradeFn } from './derived-art.js';

const W = 2400;
const H = 1080;
const INK = '#1d1522';

const svg = (body: string) =>
  Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 1200 540">${body}</svg>`);
const n = (v: number) => Math.round(v * 10) / 10;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const path = (d: string, fill: string, extra = '') => `<path d="${d}" fill="${fill}" ${extra}/>`;
const inked = (d: string, fill: string, width = 2) => path(d, fill, `stroke="${INK}" stroke-width="${width}" stroke-linejoin="round"`);
const line = (d: string, color: string, width: number, extra = '') =>
  `<path d="${d}" fill="none" stroke="${color}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" ${extra}/>`;
const linear = (id: string, stops: Array<[number, string, number?]>, x2 = 0, y2 = 1) =>
  `<linearGradient id="${id}" x1="0" y1="0" x2="${x2}" y2="${y2}">${stops.map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}" stop-opacity="${a ?? 1}"/>`).join('')}</linearGradient>`;
const glow = (id: string, color: string, alpha: number) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${color}" stop-opacity="${alpha}"/><stop offset="1" stop-color="${color}" stop-opacity="0"/></radialGradient>`;
const ellipse = (cx: number, cy: number, rx: number, ry: number, fill: string, extra = '') =>
  `<ellipse cx="${n(cx)}" cy="${n(cy)}" rx="${n(rx)}" ry="${n(ry)}" fill="${fill}" ${extra}/>`;
/** Displacement filter that roughens straight vector edges into something closer to a brush line. */
const rough = (id: string, scale: number, freq = 0.045, seed = 3) =>
  `<filter id="${id}" x="-20%" y="-20%" width="140%" height="140%"><feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="3" seed="${seed}" result="t"/><feDisplacementMap in="SourceGraphic" in2="t" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/></filter>`;

async function load(conceptsDir: string, file: string, flop: boolean): Promise<RgbaImage> {
  let pipe = sharp(resolve(conceptsDir, file)).resize(W, H, { fit: 'cover', position: 'center' });
  if (flop) pipe = sharp(await pipe.png().toBuffer()).flop();
  const { data } = await pipe.ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: W, height: H };
}

const layer = async (input: Buffer): Promise<RgbaImage> => ({
  data: await sharp(input).ensureAlpha().raw().toBuffer(), width: W, height: H,
});

/** Keeps `top` only where `keep` accepts the pixel of the ungraded painting. */
function maskBy(top: RgbaImage, src: RgbaImage, keep: (h: number, s: number, v: number, x: number, y: number) => number): RgbaImage {
  const out = Buffer.from(top.data);
  for (let i = 0; i < out.length; i += 4) {
    if (!out[i + 3]) continue;
    const [h, s, v] = toHsv(src.data[i]!, src.data[i + 1]!, src.data[i + 2]!);
    out[i + 3] = Math.round(out[i + 3]! * keep(h, s, v, (i / 4) % W / 2, Math.floor(i / 4 / W) / 2));
  }
  return { data: out, width: W, height: H };
}

async function save(dir: string, base: RgbaImage, layers: Array<Buffer | RgbaImage>, atmosphere: string): Promise<void> {
  const raw = (img: RgbaImage) => ({ input: img.data, raw: { width: W, height: H, channels: 4 as const } });
  await sharp(base.data, { raw: { width: W, height: H, channels: 4 } })
    .composite(layers.map((l) => (Buffer.isBuffer(l) ? { input: l } : raw(l))))
    .flatten()
    .webp({ quality: 92, effort: 5 })
    .toFile(resolve(dir, 'l0_sky.webp'));
  const empty = svg('');
  await sharp(empty).webp({ quality: 80, alphaQuality: 100 }).toFile(resolve(dir, 'l1_far.webp'));
  await sharp(empty).webp({ quality: 80, alphaQuality: 100 }).toFile(resolve(dir, 'l2_mid.webp'));
  const vignette = svg(`<defs><radialGradient id="vg" cx=".5" cy=".5" r=".65"><stop offset=".68" stop-color="#090612" stop-opacity="0"/><stop offset="1" stop-color="#090612" stop-opacity=".24"/></radialGradient></defs><rect width="1200" height="540" fill="url(#vg)"/>`);
  await sharp(vignette).webp({ quality: 85, alphaQuality: 100 }).toFile(resolve(dir, 'l3_ground.webp'));
  await sharp(svg(atmosphere)).webp({ quality: 88, alphaQuality: 100 }).toFile(resolve(dir, 'l4_atmo.webp'));
}

/* ---------------------------------------------------------------- saltwind harbor */

function ship(x: number, water: number, s: number, hull: string, sail: string): string {
  const p = (dx: number, dy: number) => `${n(x + dx * s)} ${n(water + dy * s)}`;
  const masts = [[-46, -172], [22, -214], [78, -148]] as const;
  let out = '';
  for (const [mx, top] of masts) {
    out += line(`M${p(mx, -36)}L${p(mx, top)}`, INK, 7 * s) + line(`M${p(mx, -36)}L${p(mx, top)}`, '#7a5238', 3.6 * s);
    for (const [f, half] of [[0.34, 36], [0.66, 27]] as const) {
      const y = -36 + (top + 36) * (1 - f);
      out += inked(`M${p(mx - half, y)}L${p(mx + half, y)}Q${p(mx + half + 10, y + 26)} ${p(mx + half - 4, y + 44)}Q${p(mx, y + 34)} ${p(mx - half + 4, y + 44)}Q${p(mx - half + 12, y + 22)} ${p(mx - half, y)}Z`, sail, 1.8);
      out += path(`M${p(mx + 6, y + 2)}L${p(mx + half, y + 1)}Q${p(mx + half + 8, y + 26)} ${p(mx + half - 6, y + 42)}Q${p(mx + 18, y + 34)} ${p(mx + 6, y + 2)}Z`, '#00000030');
      out += line(`M${p(mx - half, y)}L${p(mx + half, y)}`, INK, 4 * s);
    }
    out += path(`M${p(mx, top)}l${n(30 * s)} ${n(7 * s)}l${n(-30 * s)} ${n(9 * s)}Z`, '#2f8f9a', `stroke="${INK}" stroke-width="1.4"`);
    // shrouds
    out += line(`M${p(mx, top + 18)}L${p(mx - 34, -34)}M${p(mx, top + 18)}L${p(mx + 34, -34)}M${p(mx, top + 70)}L${p(mx - 22, -34)}M${p(mx, top + 70)}L${p(mx + 22, -34)}`, '#2a2030', 1.1 * s);
  }
  out += line(`M${p(-46, -172)}L${p(22, -214)}L${p(78, -148)}L${p(160, -72)}M${p(-46, -172)}L${p(-118, -58)}`, '#2a2030', 1.2 * s);
  out += line(`M${p(96, -30)}L${p(164, -74)}`, INK, 6 * s);
  out += inked(`M${p(-124, -62)}L${p(-84, -58)}L${p(-78, -38)}L${p(96, -36)}L${p(132, -46)}Q${p(114, 2)} ${p(74, 10)}L${p(-88, 10)}Q${p(-116, -10)} ${p(-124, -62)}Z`, hull, 2.4);
  out += line(`M${p(-112, -24)}Q${p(0, -10)} ${p(118, -28)}`, '#d8a85c', 4 * s) + line(`M${p(-100, -6)}Q${p(0, 2)} ${p(96, -8)}`, '#00000055', 3 * s);
  for (let k = -70; k <= 60; k += 26) out += ellipse(x + k * s, water - 22 * s, 4 * s, 4 * s, '#f6d27a', `stroke="${INK}" stroke-width="1.4"`);
  out += ellipse(x, water + 14 * s, 130 * s, 7 * s, '#0c2c44', 'opacity=".4"');
  return out;
}

async function saltwindHarbor(conceptsDir: string, dir: string): Promise<void> {
  const art: GradeFn = (h, s, v, _x, y) => {
    if ((h < 30 || h > 345) && s > 0.4 && y < 0.62 * H) return [192, s * 0.75, v * 0.9];
    if (h > 60 && h < 170 && y < 0.66 * H) return [190, s * 0.8, v * 0.95];
    if (y > 0.68 * H) return [28, s * 1.05, v * 0.82];
    return [h, s, v];
  };
  const plain = await load(conceptsDir, 'target_hub_square.jpg', false);
  const graded = grade(plain, art);
  const base = await load(conceptsDir, 'target_hub_square.jpg', true).then((i) => grade(i, art));
  const rand = seeded(11);

  let sea = `<defs>${linear('sky', [[0, '#3f86cf'], [1, '#cdeaf4']])}${linear('sea', [[0, '#5fa9c4'], [0.45, '#2c7aa0'], [1, '#134a70']])}</defs>`;
  sea += `<rect width="1200" height="252" fill="url(#sky)"/><rect y="250" width="1200" height="160" fill="url(#sea)"/>`;
  sea += path('M0 250Q50 236 96 238Q140 214 190 232Q230 240 262 250Z', '#6d93a8') + path('M905 250Q960 232 1000 236Q1046 210 1104 228Q1160 226 1200 238V250Z', '#6d93a8');
  // lighthouse on the far headland
  sea += inked('M1046 232L1052 170H1068L1074 232Z', '#f1ead8', 1.4) + path('M1050 194h20l1 14h-22Z', '#c0503c') + inked('M1049 170h22v-10h-22ZM1048 160l12 -12 12 12Z', '#c0503c', 1.4) + ellipse(1060, 165, 4, 4, '#ffe48a');
  sea += line('M0 251H1200', '#e8fbff', 1.6, 'opacity=".8"');
  for (let k = 0; k < 420; k++) {
    const y = 256 + Math.pow(rand(), 1.3) * 140;
    const x = rand() * 1200;
    const len = 5 + (y - 250) * 0.16 * (0.5 + rand());
    sea += line(`M${n(x)} ${n(y)}q${n(len / 2)} ${n(-1.5 - (y - 250) / 80)} ${n(len)} 0`, rand() < 0.7 ? '#bfe8ee' : '#0e3c5e', n(0.8 + (y - 250) / 120), 'opacity=".55"');
  }

  // painted clouds of the source sky, feathered into the drawn one
  const cloudPatch = async (flip: boolean) => {
    const box = { left: 580, top: 0, width: 700, height: 250 };
    const big = await sharp(resolve(conceptsDir, 'target_hub_square.jpg')).resize(W, 1350, { fit: 'fill' }).extract(box).ensureAlpha().raw().toBuffer();
    for (let y = 0; y < box.height; y++) for (let x = 0; x < box.width; x++) {
      const dx = (x - box.width / 2) / (box.width / 2);
      const dy = (y - box.height / 2) / (box.height / 2);
      big[(y * box.width + x) * 4 + 3] = Math.round(255 * clamp01((1 - Math.hypot(dx, dy)) * 2.2));
    }
    let pipe = sharp(big, { raw: { width: box.width, height: box.height, channels: 4 } });
    if (flip) pipe = pipe.flop();
    return pipe.png().toBuffer();
  };
  const clouds = await sharp(svg(''))
    .composite([
      { input: await cloudPatch(false), left: 40, top: 40 },
      { input: await cloudPatch(true), left: 900, top: 0 },
      { input: await cloudPatch(false), left: 1640, top: 90 },
    ])
    .png().toBuffer();

  const ships =
    ship(470, 300, 0.55, '#6a4a3c', '#e8dcc0') +
    ship(668, 356, 1.04, '#5a3628', '#efe2c4') +
    ship(1185, 330, 0.7, '#50342c', '#e8dcc0');
  const gulls = [[330, 90], [356, 108], [392, 80], [820, 130], [846, 118], [560, 60]]
    .map(([x, y]) => line(`M${x! - 11} ${y!}q6 -8 11 0q5 -8 11 0`, '#f8fbff', 3.4) + line(`M${x! - 11} ${y!}q6 -8 11 0q5 -8 11 0`, INK, 1, 'opacity=".6"')).join('');

  // the two painted houses become the warehouses of the quay (polygons are in the unmirrored 1200x675 painting)
  const houses = svg(`<g transform="translate(0 -67.5)">
    <path d="M100 252L150 142L212 140L214 118L254 118L256 158L300 164L398 184L452 262L436 276L440 425L408 448L232 446L228 436L108 446L104 398L128 388L128 292Z" fill="#fff"/>
    <path d="M768 312L800 298L854 192L864 188L862 152L914 150L916 172L1048 154L1098 256L1082 266L1084 340L1100 346L1102 442L992 446L968 440L902 458L872 456L866 444L766 440L766 396L782 392L782 326Z" fill="#fff"/></g>`);
  const cut = await sharp(graded.data, { raw: { width: W, height: H, channels: 4 } })
    .composite([{ input: houses, blend: 'dest-in' }]).png().toBuffer();
  const mirrored = await load(conceptsDir, 'target_hub_square.jpg', true);
  const warehouses = maskBy(await layer(await sharp(cut).flop().png().toBuffer()), mirrored, (h, s, v, _x, y) =>
    y < 260 && ((h > 180 && h < 235 && s > 0.12 && v > 0.62) || (s < 0.14 && v > 0.86)) ? 0 : 1);

  // stone quay edge with bollards, coiled rope and crates; hides the seam above the cobbles
  let quay = line('M0 396H1200', INK, 4) + `<rect y="396" width="1200" height="21" fill="#8b7a70"/>` + line('M0 399H1200', '#cbb8a6', 4) + line('M0 418H1200', INK, 3);
  for (let x = 20; x < 1200; x += 46 + rand() * 20) quay += line(`M${n(x)} 402v15`, '#4c3d3a', 2);
  quay += `<rect y="420" width="1200" height="10" fill="#1d1522" opacity=".18"/>`;
  for (const x of [470, 540, 610, 690, 750]) {
    quay += inked(`M${x - 8} 398v-20q0 -6 8 -6t8 6v20Z`, '#4d5560') + ellipse(x, 373, 11, 4.5, '#77828e', `stroke="${INK}" stroke-width="1.6"`);
  }
  quay += line('M470 382Q505 402 540 382Q575 402 610 382M690 382Q720 400 750 382', '#c9a770', 3.2);
  quay += line('M646 352L640 398M660 350L668 398', INK, 5);
  for (const [x, y, s] of [[80, 372, 30], [106, 378, 24], [92, 350, 24], [1116, 374, 28]] as const) {
    quay += inked(`M${x} ${y}h${s}v${s}h${-s}Z`, '#a8743f') + line(`M${x + 2} ${y + 2}l${s - 4} ${s - 4}M${x} ${y + 5}h${s}M${x} ${y + s - 5}h${s}`, '#6a4425', 2.4);
  }

  let piers = '';
  for (const [x0, x1] of [[94, 446], [752, 1104]] as const) {
    for (let x = x0 + 14; x < x1; x += 52) piers += inked(`M${x} 372h12v30h-12Z`, '#4a3226', 1.6);
    piers += inked(`M${x0} 362H${x1}L${x1 + 8} 382H${x0 - 8}Z`, '#8d6440', 2.4) + line(`M${x0} 366H${x1}`, '#c69a68', 2.4);
    for (let x = x0 + 18; x < x1; x += 27) piers += line(`M${x} 363l${n((x - (x0 + x1) / 2) * 0.012)} 18`, '#5c3f2a', 1.6);
  }

  let atmo = `<defs>${glow('mist', '#d8f4ff', 0.4)}</defs>` + ellipse(120, 540, 320, 46, 'url(#mist)') + ellipse(1080, 540, 340, 40, 'url(#mist)');
  for (let k = 0; k < 40; k++) atmo += ellipse(rand() * 1200, 60 + rand() * 300, 1.2, 1.2, '#ffffff', 'opacity=".45"');

  await save(dir, base, [svg(sea), clouds, svg(gulls), svg(ships), svg(piers), warehouses, svg(quay)], atmo);
}

/* ---------------------------------------------------------------- sunscar dunes */

function pillar(x: number, y: number, h: number, w: number, tilt: number): string {
  let out = `<g transform="rotate(${tilt} ${x} ${y})">`;
  out += linear('shaft', [[0, '#c99457'], [0.25, '#f2ce8e'], [1, '#8f5c38']], 1, 0)
    + inked(`M${x - w / 2} ${y}V${y - h}l${w * 0.22} ${-w * 0.3}l${w * 0.2} ${w * 0.34}l${w * 0.3} ${-w * 0.5}l${w * 0.28} ${w * 0.3}V${y}Z`, 'url(#shaft)', 2.4);
  // stacked stone drums and a slab capital, so the shaft does not read as a wooden stake
  for (let d = y - h + w * 0.75; d < y - 4; d += w * 0.62) out += line(`M${x - w / 2} ${n(d)}q${w / 2} ${n(w * 0.16)} ${w} 0`, '#8a5a38', 2);
  out += line(`M${x - w * 0.34} ${y - h + 6}V${y}`, '#ffe4ac', 3);
  out += inked(`M${x - w * 0.72} ${y - h + w * 0.2}h${w * 1.44}v${w * 0.3}h${-w * 1.44}Z`, '#d9a868', 2);
  out += `</g>`;
  // sand banked against the foot
  return out + path(`M${x - w * 2} ${y + 6}Q${x - w * 0.6} ${y - w * 0.75} ${x + w * 0.1} ${y - w * 0.5}Q${x + w} ${y - w * 0.2} ${x + w * 2.3} ${y + 8}Q${x} ${y + 16} ${x - w * 2} ${y + 6}Z`, '#e6ae66', 'stroke="#a8683c" stroke-width="1.2"');
}

async function sunscarDunes(conceptsDir: string, dir: string): Promise<void> {
  const base = grade(await load(conceptsDir, 'target_sunspire.jpg', true), (h, s, v, _x, y) => {
    const t = y / H;
    if (h > 180 && h < 250 && s > 0.22) return t < 0.55 ? [30 + (0.55 - t) * -10, s * 0.75, v * 1.02 + 0.04] : [14, s * 0.8, v];
    if (h > 60 && h < 180 && s > 0.18) return [48, s * 0.9, v];
    return [34, 0.3 + s * 0.5 + (1 - v) * 0.35, v * (t > 0.7 ? 0.9 : 0.98)];
  });
  const rand = seeded(23);
  const defs = `<defs>${linear('far', [[0, '#f0c184'], [1, '#d8975c']])}${linear('mid', [[0, '#eeb56c'], [1, '#c98a4e']])}${linear('near', [[0, '#e9b068'], [0.7, '#d69c5c'], [1, '#d69c5c', 0]])}${glow('sun', '#fff2c0', 0.95)}${rough('r', 5)}</defs>`;

  let ruin = defs + ellipse(330, 78, 100, 100, 'url(#sun)') + ellipse(330, 78, 27, 27, '#fff6d8');
  // cracked facade around the rose window
  ruin += line('M706 -4L732 34L718 62L744 96L736 130M732 34L762 44M744 96L780 108L786 140M852 -4L838 40L862 74L852 118L872 150M838 40L812 52', '#6a3f2a', 3, 'opacity=".85"');

  let dunes = defs;
  const ridge = (d: string, fill: string, shade: string) => `<g filter="url(#r)">${path(d, fill, 'stroke="#a8683c" stroke-width="1.6"')}${path(shade, '#8c4e34', 'opacity=".38"')}</g>`;
  dunes += ridge('M-20 318Q90 254 214 278Q330 236 438 300Q520 330 560 352V420H-20Z', 'url(#far)', 'M214 278Q262 300 250 340Q330 330 380 392L214 420Q232 340 214 278Z');
  dunes += ridge('M520 352Q640 292 762 258Q868 232 962 292Q1080 262 1220 300V420H520Z', 'url(#far)', 'M762 258Q806 286 792 326Q880 334 920 392L770 420Q790 330 762 258Z');
  dunes += pillar(206, 372, 184, 52, -11) + pillar(886, 382, 214, 58, 8) + pillar(1024, 366, 96, 44, 24) + pillar(458, 380, 84, 40, -28);
  dunes += ridge('M-20 372Q70 312 168 330Q272 342 352 376Q470 352 566 388Q600 396 640 400V430H-20Z', 'url(#mid)', 'M168 330Q196 356 170 376Q260 380 300 420H150Q178 374 168 330Z');
  dunes += ridge('M560 402Q676 356 786 362Q866 332 948 350Q1060 316 1220 356V430H560Z', 'url(#mid)', 'M948 350Q986 372 956 388Q1044 392 1090 426H934Q968 384 948 350Z');
  dunes += path('M-20 396Q140 372 300 398Q470 414 620 392Q780 374 920 398Q1060 414 1220 386V440Q1000 424 840 438Q640 450 430 434Q200 420 -20 446Z', 'url(#near)', 'filter="url(#r)"');
  // contour lines following the slopes
  for (const [x, y, len] of [[40, 326, 130], [70, 340, 150], [330, 318, 130], [350, 334, 160], [580, 340, 120], [640, 322, 110], [690, 312, 100], [960, 326, 150], [990, 342, 170], [240, 368, 120], [760, 388, 130]] as const) {
    dunes += line(`M${x} ${y}q${len / 2} -16 ${len} 4`, '#f8d69a', 2, 'opacity=".75" filter="url(#r)"') + line(`M${x + 8} ${y + 5}q${len / 2} -15 ${len - 12} 4`, '#a8683c', 1.2, 'opacity=".55" filter="url(#r)"');
  }
  // wind ripples and rubble, faint over the walkable floor
  for (let k = 0; k < 120; k++) {
    const x = rand() * 1200;
    const y = 330 + rand() * 100;
    dunes += line(`M${n(x)} ${n(y)}q${n(10 + rand() * 14)} -3 ${n(24 + rand() * 26)} 0`, rand() < 0.5 ? '#fbe0a8' : '#a86c40', 1.2, 'opacity=".55"');
  }
  for (let k = 0; k < 16; k++) {
    const x = rand() * 1200;
    const s = 5 + rand() * 9;
    if (x > 380 && x < 800) continue;
    const y = 388 + rand() * 18;
    dunes += inked(`M${n(x)} ${n(y)}l${n(s * 0.6)} ${n(-s * 0.7)}l${n(s)} ${n(s * 0.2)}l${n(s * 0.3)} ${n(s * 0.6)}Z`, '#c8955c', 1.4);
  }

  let atmo = `<defs>${glow('h', '#f6c884', 0.34)}</defs>` + ellipse(150, 540, 360, 50, 'url(#h)') + ellipse(1040, 540, 380, 44, 'url(#h)');
  for (let k = 0; k < 90; k++) {
    const x = rand() * 1200;
    const y = 200 + rand() * 330;
    atmo += line(`M${n(x)} ${n(y)}l${n(8 + rand() * 16)} ${n(-1 - rand() * 3)}`, '#ffe6b0', 1.1, `opacity="${n(0.25 + rand() * 0.35)}"`);
  }
  const sand = await layer(svg(dunes));
  for (let i = 0; i < sand.data.length; i += 4) {
    if (!sand.data[i + 3]) continue;
    const grain = (rand() - 0.5) * 22;
    for (let c = 0; c < 3; c++) sand.data[i + c] = Math.max(0, Math.min(255, sand.data[i + c]! + grain));
  }
  await save(dir, base, [svg(ruin), sand], atmo);
}

/* ---------------------------------------------------------------- frostveil pass */

async function frostveilPass(conceptsDir: string, dir: string): Promise<void> {
  const plain = await load(conceptsDir, 'target_oakwood.jpg', true);
  const base = grade(plain, (h, s, v, _x, y) => {
    const t = y / H;
    if (t > 0.72 && !(h > 45 && h < 190 && s > 0.55 && v < 0.35)) return [214, 0.2 - v * 0.08, clamp01(0.34 + v * 0.8)];
    if (h > 45 && h < 190) {
      const vv = v > 0.62 ? clamp01(0.62 + v * 0.45) : clamp01(0.14 + v * 0.9);
      return [208, clamp01(0.64 - vv * 0.46), vv];
    }
    return [218, s * 0.4 + 0.12, 0.08 + v * 0.86];
  });
  const rand = seeded(37);

  // sky and distance of the painting become a cold sky with snow peaks
  let back = `<defs>${linear('sky', [[0, '#27466e'], [0.6, '#6d97c0'], [1, '#c4dcec']])}</defs><rect width="1200" height="372" fill="url(#sky)"/>`;
  const peak = (lx: number, x: number, y: number, rx: number, by: number, rock: string) => {
    // jagged flank from a to b
    const flank = (ax: number, ay: number, bx: number, byy: number) =>
      [0.18, 0.33, 0.5, 0.68, 0.84].map((t) => `L${n(ax + (bx - ax) * t + (rand() - 0.5) * 18)} ${n(ay + (byy - ay) * t + (rand() - 0.5) * 22)}`).join('') + `L${bx} ${byy}`;
    const right = flank(x, y, rx, by);
    const left = flank(x, y, lx, by);
    const cap = (side: number, dir: number) =>
      `L${n(x + (side - x) * 0.42)} ${n(y + (by - y) * 0.42)}L${n(x + dir * 26)} ${n(y + (by - y) * 0.3)}L${n(x + dir * 14)} ${n(y + (by - y) * 0.52)}L${x} ${n(y + (by - y) * 0.34)}`;
    return `<g filter="url(#p)">` + inked(`M${x} ${y}${right}L${lx} ${by}${left.split('L').reverse().filter(Boolean).map((q) => `L${q}`).join('')}Z`, rock, 1.6)
      + path(`M${x} ${y}${cap(rx, 1)}Z`, '#b4cdec') + path(`M${x} ${y}${cap(lx, -1)}Z`, '#f2f8ff')
      + line(`M${x} ${n(y + (by - y) * 0.34)}l14 ${n((by - y) * 0.3)}l-6 ${n((by - y) * 0.2)}`, '#35557e', 3, 'opacity=".6"') + `</g>`;
  };
  back += rough('p', 12, 0.04, 2);
  back += peak(250, 420, 96, 620, 330, '#5578a0') + peak(560, 760, 120, 960, 330, '#5578a0') + peak(380, 590, 50, 820, 340, '#46668f');
  back += linear('haze', [[0, '#c4dcec', 0], [1, '#c4dcec', 0.6]]) + `<rect y="230" width="1200" height="142" fill="url(#haze)"/>`;
  const sky = maskBy(await layer(svg(back)), plain, (h, s, v, x, y) => {
    const fade = clamp01((345 - y) / 90) * clamp01((x - 190) / 120) * clamp01((1010 - x) / 120);
    if (!fade) return 0;
    const open = s < 0.42 && v > 0.74 ? 1 : h > 70 && h < 215 && s < 0.45 && v > 0.55 ? 0.82 : 0;
    return open * Math.min(1, fade * 1.6);
  });

  let snow = `<defs>${linear('drift', [[0, '#f7fbff'], [1, '#a8c2e0']])}${linear('ice', [[0, '#f4fcff'], [1, '#7fc4ee']])}${rough('r', 7, 0.05, 9)}</defs>`;
  // snow resting on the ruined arch and its steps
  snow += `<g filter="url(#r)">` + path('M306 236Q330 196 362 178Q408 150 462 178Q496 196 510 232Q486 222 470 214Q444 186 410 184Q372 186 350 216Q332 228 306 236Z', 'url(#drift)', 'stroke="#6f8cb4" stroke-width="1.5"')
    + path('M272 372Q300 356 330 370Q316 382 292 380ZM500 372Q530 358 556 376Q534 386 512 382Z', 'url(#drift)') + `</g>`;
  const icicle = (x: number, y: number, len: number, w: number) =>
    inked(`M${n(x - w)} ${y}Q${x} ${y - 3} ${n(x + w)} ${y}L${n(x + w * 0.15)} ${n(y + len)}Z`, 'url(#ice)', 0.9);
  for (const [x, y, len] of [[322, 236, 20], [336, 224, 30], [352, 214, 16], [368, 204, 12], [452, 200, 14], [470, 214, 32], [486, 222, 18], [498, 230, 24]] as const) snow += icicle(x, y, len, 4);
  // icicles under the two big limbs
  for (const [x0, y0, x1, y1] of [[128, 78, 262, 42], [878, 42, 1012, 80], [292, 74, 372, 62], [806, 76, 856, 88]] as const) {
    for (let t = 0.04; t < 1; t += 0.12) {
      const x = n(x0 + (x1 - x0) * t);
      const y = n(y0 + (y1 - y0) * t + (rand() - 0.5) * 6);
      snow += ellipse(x, y, 8 + rand() * 6, 3.5, '#f4faff') + icicle(x, y + 1, n(10 + rand() * 30), n(2.4 + rand() * 2.2));
    }
  }
  // drifts along the back edge of the path
  snow += `<g filter="url(#r)">` + path('M-20 392Q40 340 120 368Q180 346 250 386Q330 366 392 398Q300 410 200 404Q90 414 -20 428Z', 'url(#drift)', 'stroke="#7d98bd" stroke-width="1.5"')
    + path('M780 398Q850 364 920 380Q990 340 1070 374Q1140 346 1220 380V424Q1110 402 1000 408Q880 412 780 398Z', 'url(#drift)', 'stroke="#7d98bd" stroke-width="1.5"') + `</g>`;
  for (let k = 0; k < 70; k++) {
    const x = rand() * 1200;
    const y = 388 + rand() * 140;
    snow += ellipse(x, y, 5 + rand() * 16, 1 + rand() * 1.6, rand() < 0.5 ? '#ffffff' : '#7f9cc4', 'opacity=".45"');
  }

  let atmo = '';
  for (let k = 0; k < 230; k++) {
    const x = rand() * 1200;
    const y = rand() * 540;
    const r = 0.8 + Math.pow(rand(), 3) * 2.8;
    atmo += ellipse(x, y, r, r, '#ffffff', `opacity="${n(0.45 + rand() * 0.45)}"`);
  }
  await save(dir, base, [sky, svg(snow)], atmo);
}

/* ---------------------------------------------------------------- emberfall caldera */

async function emberfallCaldera(conceptsDir: string, dir: string): Promise<void> {
  const base = grade(await load(conceptsDir, 'target_fracture_rift.jpg', true), (h, s, v) => {
    const wrapped = h < 60 ? h + 360 : h;
    const t = clamp01((wrapped - 250) / 110);
    return [(4 + 34 * Math.pow(v, 1.3) * (1 - 0.35 * t)) % 360, clamp01(s * 1.35 + 0.08), clamp01(v * 1.06)];
  });
  const rand = seeded(51);
  const defs = `<defs>${linear('rock', [[0, '#4a241e'], [0.55, '#2e161a'], [1, '#1c0e14']])}${linear('lava', [[0, '#fff0a0'], [0.35, '#ff9a1c'], [1, '#b82c0c']])}${glow('fire', '#ffb030', 0.95)}${glow('smoke', '#3a2226', 0.92)}${glow('under', '#c8481c', 0.85)}${rough('r', 14, 0.035, 5)}${rough('s', 26, 0.022, 8)}</defs>`;

  let smoke = defs + `<g filter="url(#s)">`;
  for (const [x, y, r] of [[606, 76, 34], [636, 50, 46], [600, 26, 56], [674, 10, 68], [752, 2, 80], [846, 6, 66], [548, -2, 58]] as const) {
    smoke += ellipse(x, y, r * 1.2, r * 0.85, '#2c1a20', 'opacity=".86"') + ellipse(x - r * 0.3, y - r * 0.2, r * 0.6, r * 0.4, '#4a3038', 'opacity=".9"') + ellipse(x - r * 0.1, y + r * 0.42, r * 0.8, r * 0.34, 'url(#under)');
  }
  smoke += `</g>`;

  let cone = defs + ellipse(600, 92, 170, 96, 'url(#fire)');
  cone += `<g filter="url(#r)">`;
  cone += inked('M232 396L352 320L404 290L462 192L506 104L530 90L566 106L602 84L646 104L690 88L712 108L756 200L808 292L866 320L978 396Z', 'url(#rock)', 3);
  cone += path('M690 90L712 108L756 200L808 292L866 320L978 396L716 396L704 270L660 160Z', '#12080e', 'opacity=".55"');
  cone += line('M512 108L466 196L408 292L350 326', '#9a4a2c', 4) + line('M536 160L494 286L446 396M664 190L690 290L746 396M470 250L404 396M606 250L590 396', '#0e0608', 5, 'opacity=".6"');
  cone += `</g>`;
  cone += `<g filter="url(#r)">` + inked('M510 104Q560 130 604 110Q650 130 708 106L688 88L646 104L602 86L566 106L532 90Z', 'url(#lava)', 2);
  for (const [d, w] of [['M566 114Q548 164 574 214Q550 268 536 330Q516 364 522 396', 13], ['M648 116Q668 160 650 214Q684 258 678 300Q712 338 712 396', 10], ['M530 108Q500 184 478 236Q466 290 420 330Q394 360 378 396', 7]] as const) {
    cone += line(d, '#7a1a08', w + 5) + line(d, '#ff7a14', w) + line(d, '#ffe27a', w * 0.35);
  }
  cone += `</g>`;
  for (let k = 0; k < 22; k++) {
    const x = 608 + (rand() - 0.5) * 150;
    cone += ellipse(x, 84 - rand() * 60, 1.6 + rand() * 2.6, 2 + rand() * 3, '#ffc24a');
  }

  let river = defs + `<g filter="url(#r)">`;
  river += path('M-20 374Q140 360 300 376Q460 390 600 372Q760 356 900 378Q1060 392 1220 366V404Q1040 418 900 404Q760 388 600 402Q440 416 300 402Q140 390 -20 406Z', 'url(#lava)', 'stroke="#5a1408" stroke-width="4"');
  for (let k = 0; k < 34; k++) {
    const x = rand() * 1200;
    river += ellipse(x, 385 + Math.sin(x / 95) * 9 + (rand() - 0.5) * 12, 7 + rand() * 20, 2 + rand() * 3, '#4a1a10', 'opacity=".85"');
  }
  // basalt bank between the lava and the walkable floor
  let bank = 'M-20 440L-20 398';
  for (let x = 20; x <= 1220; x += 44) bank += `L${x - 22} ${n(398 + rand() * 12)}L${x} ${n(400 + rand() * 9)}`;
  river += inked(`${bank}L1220 424Q900 416 620 426Q300 416 -20 440Z`, '#2a161a', 2.4) + `</g>`;
  river += linear('heat', [[0, '#ff6a10', 0], [1, '#ff6a10', 0.24]]) + `<rect y="332" width="1200" height="64" fill="url(#heat)"/>`;
  for (let k = 0; k < 26; k++) {
    let x = rand() * 1200;
    let y = 428 + rand() * 104;
    let d = `M${n(x)} ${n(y)}`;
    for (let j = 0; j < 3; j++) {
      x += 10 + rand() * 18;
      y += (rand() - 0.5) * 9;
      d += `L${n(x)} ${n(y)}`;
    }
    river += line(d, '#c8420e', 2.2, 'opacity=".55"');
  }

  let atmo = `<defs>${glow('e', '#ff8a2a', 0.9)}${glow('h', '#ff5a10', 0.2)}</defs>` + ellipse(600, 545, 700, 60, 'url(#h)');
  for (let k = 0; k < 110; k++) {
    const x = rand() * 1200;
    const y = 40 + rand() * 490;
    const r = 0.8 + Math.pow(rand(), 2) * 2;
    atmo += ellipse(x, y, r * 3, r * 3, 'url(#e)', 'opacity=".55"') + ellipse(x, y, r, r * 1.3, '#ffd46a');
  }
  await save(dir, base, [svg(smoke), svg(cone), svg(river)], atmo);
}

export const DERIVED_MAPS: Record<string, (conceptsDir: string, dir: string) => Promise<void>> = {
  'saltwind-harbor': saltwindHarbor,
  'sunscar-dunes': sunscarDunes,
  'frostveil-pass': frostveilPass,
  'emberfall-caldera': emberfallCaldera,
};
