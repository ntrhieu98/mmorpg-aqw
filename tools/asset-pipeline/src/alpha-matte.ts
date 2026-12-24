// Clean Flood-Fill Alpha Matte Extractor, Auto Component Slicer, Edge Decontamination
// & Smart HSV Discrete Recolor-Mask Builder for 2x HD Painted Flash-Cel Sprites.
// Zero extra dependencies — operates directly on sharp RGBA raw buffers.
import sharp from 'sharp';

export interface RgbaImage {
  data: Buffer;
  width: number;
  height: number;
}

export async function loadRgba(absPath: string): Promise<RgbaImage> {
  const { data, info } = await sharp(absPath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return { data, width: info.width, height: info.height };
}

/** Samples background color from the 4 corner 8x8 blocks (robust median-ish mean). */
export function sampleCornerBg(img: RgbaImage): [number, number, number] {
  const { data, width, height } = img;
  let r = 0, g = 0, b = 0, n = 0;
  const pts: Array<[number, number]> = [];
  for (let dy = 0; dy < 8; dy++) {
    for (let dx = 0; dx < 8; dx++) {
      pts.push([dx, dy], [width - 1 - dx, dy], [dx, height - 1 - dy], [width - 1 - dx, height - 1 - dy]);
    }
  }
  for (const [x, y] of pts) {
    const i = (y * width + x) * 4;
    r += data[i]!;
    g += data[i + 1]!;
    b += data[i + 2]!;
    n += 1;
  }
  return [Math.round(r / n), Math.round(g / n), Math.round(b / n)];
}

function colorDist(r1: number, g1: number, b1: number, r2: number, g2: number, b2: number): number {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/**
 * Edge-connected flood-fill matte:
 * - Removes solid studio background touching image borders (NEVER deletes interior white eyes/steel!).
 * - Also optionally strips flat light-grey ground shadow oval sitting below boots.
 * - Soft-feathers 1px boundary & bleeds foreground RGB outward to kill white/grey halos!
 */
export function matteOutBackground(
  img: RgbaImage,
  opts: { bg?: [number, number, number]; tolerance?: number; stripShadowGray?: boolean; removeInteriorIslands?: boolean } = {},
): RgbaImage {
  const { width, height } = img;
  const out = Buffer.from(img.data);
  const bg = opts.bg ?? sampleCornerBg(img);
  const tol = opts.tolerance ?? 32;
  const shadowTol = opts.stripShadowGray ? 54 : 0;

  const isBgLike = (idx: number, allowShadow: boolean): boolean => {
    const r = out[idx]!;
    const g = out[idx + 1]!;
    const b = out[idx + 2]!;
    const d = colorDist(r, g, b, bg[0], bg[1], bg[2]);
    if (d <= tol) return true;
    // Flat cool-grey oval shadow under feet: low saturation, darker than bg, lighter than mid-slate armor
    if (allowShadow) {
      const mx = Math.max(r, g, b);
      const mn = Math.min(r, g, b);
      const sat = mx === 0 ? 0 : (mx - mn) / mx;
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (sat < 0.14 && lum > 152 && lum < 232 && d <= shadowTol + 58) return true;
    }
    return false;
  };

  // BFS flood-fill starting from all 4 borders
  const visited = new Uint8Array(width * height);
  const qx = new Int32Array(width * height);
  const qy = new Int32Array(width * height);
  let head = 0;
  let tail = 0;

  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const p = y * width + x;
    if (visited[p]) return;
    const idx = p * 4;
    if (!isBgLike(idx, Boolean(opts.stripShadowGray && y > height * 0.72))) return;
    visited[p] = 1;
    qx[tail] = x;
    qy[tail] = y;
    tail += 1;
  };

  for (let x = 0; x < width; x++) {
    push(x, 0);
    push(x, height - 1);
  }
  for (let y = 0; y < height; y++) {
    push(0, y);
    push(width - 1, y);
  }

  while (head < tail) {
    const x = qx[head]!;
    const y = qy[head]!;
    head += 1;
    out[(y * width + x) * 4 + 3] = 0;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }

  // Optional removal of trapped interior pure-bg pockets (between sword & leg, armpit, cape loop, wing struts!)
  if (opts.removeInteriorIslands !== false) {
    const islandTol = Math.min(18, tol * 0.65);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const p = y * width + x;
        if (visited[p]) continue;
        const idx = p * 4;
        const d = colorDist(out[idx]!, out[idx + 1]!, out[idx + 2]!, bg[0], bg[1], bg[2]);
        if (d <= islandTol) {
          out[idx + 3] = 0;
          visited[p] = 1;
        }
      }
    }
  }

  // Clean 1px soft edge decontamination: shave faint bg halo pixels and bleed dark/ink color outward
  const srcAlpha = new Uint8Array(width * height);
  for (let p = 0; p < width * height; p++) srcAlpha[p] = out[p * 4 + 3]!;

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      if (srcAlpha[p] === 0) continue;
      // Check if touching transparent background
      const touchesBg =
        srcAlpha[p - 1] === 0 ||
        srcAlpha[p + 1] === 0 ||
        srcAlpha[p - width] === 0 ||
        srcAlpha[p + width] === 0;
      if (!touchesBg) continue;
      const idx = p * 4;
      const d = colorDist(out[idx]!, out[idx + 1]!, out[idx + 2]!, bg[0], bg[1], bg[2]);
      if (d < tol * 1.45) {
        // Soft fringe pixel: kill light grey fringe cleanly (dark ink outlines stay untouched!)
        out[idx + 3] = 0;
      } else {
        // Slightly fade anti-aliased bg-tinted border toward dark ink
        const lum = 0.299 * out[idx]! + 0.587 * out[idx + 1]! + 0.114 * out[idx + 2]!;
        if (lum > 185) out[idx + 3] = 190;
      }
    }
  }

  // 2px RGB bleed outward into transparent pixels so linear filtering never creates white halos
  for (let pass = 0; pass < 2; pass++) {
    const snap = Buffer.from(out);
    for (let y = 1; y < height - 1; y++) {
      for (let x = 1; x < width - 1; x++) {
        const idx = (y * width + x) * 4;
        if (snap[idx + 3]! > 0) continue;
        let rr = 0, gg = 0, bb = 0, cnt = 0;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const ni = ((y + dy) * width + (x + dx)) * 4;
          if (snap[ni + 3]! > 0) {
            rr += snap[ni]!;
            gg += snap[ni + 1]!;
            bb += snap[ni + 2]!;
            cnt += 1;
          }
        }
        if (cnt > 0) {
          out[idx] = Math.round(rr / cnt);
          out[idx + 1] = Math.round(gg / cnt);
          out[idx + 2] = Math.round(bb / cnt);
        }
      }
    }
  }

  return { data: out, width, height };
}

export interface BBox {
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * Extracts the `expectedCount` largest opaque connected components from a matted sprite sheet,
 * returned sorted left-to-right! Handles diagonally overlapping swords/wings cleanly without clipping.
 */
export function extractConnectedComponents(img: RgbaImage, expectedCount: number): RgbaImage[] {
  const { data, width, height } = img;
  const labels = new Int32Array(width * height);
  const compMeta: Array<{ id: number; area: number; minX: number; maxX: number; minY: number; maxY: number }> = [];
  const q = new Int32Array(width * height);
  let nextLabel = 1;

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const start = y * width + x;
      if (labels[start] !== 0 || data[start * 4 + 3]! <= 40) continue;
      const id = nextLabel++;
      let head = 0, tail = 0;
      q[tail++] = start;
      labels[start] = id;
      let area = 0, minX = x, maxX = x, minY = y, maxY = y;
      while (head < tail) {
        const p = q[head++]!;
        const px = p % width;
        const py = (p - px) / width;
        area += 1;
        if (px < minX) minX = px;
        if (px > maxX) maxX = px;
        if (py < minY) minY = py;
        if (py > maxY) maxY = py;
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
          const nx = px + dx, ny = py + dy;
          if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
          const np = ny * width + nx;
          if (labels[np] === 0 && data[np * 4 + 3]! > 40) {
            labels[np] = id;
            q[tail++] = np;
          }
        }
      }
      compMeta.push({ id, area, minX, maxX, minY, maxY });
    }
  }

  const chosen = compMeta
    .sort((a, b) => b.area - a.area)
    .slice(0, expectedCount)
    .sort((a, b) => (a.minX + a.maxX) - (b.minX + b.maxX));

  return chosen.map((c) => {
    const pad = 6;
    const x0 = Math.max(0, c.minX - pad);
    const y0 = Math.max(0, c.minY - pad);
    const w = Math.min(width, c.maxX + pad) - x0;
    const h = Math.min(height, c.maxY + pad) - y0;
    const out = Buffer.alloc(w * h * 4);
    for (let yy = 0; yy < h; yy++) {
      for (let xx = 0; xx < w; xx++) {
        const sp = (y0 + yy) * width + (x0 + xx);
        if (labels[sp] !== c.id) continue;
        const si = sp * 4;
        const di = (yy * w + xx) * 4;
        out[di] = data[si]!;
        out[di + 1] = data[si + 1]!;
        out[di + 2] = data[si + 2]!;
        out[di + 3] = data[si + 3]!;
      }
    }
    return { data: out, width: w, height: h };
  });
}

/** Finds non-empty horizontal sprite slices from a transparent lineup sheet using column alpha projection. */
export function detectHorizontalSprites(img: RgbaImage, minGapPx = 10, minWidthPx = 40): BBox[] {
  const { data, width, height } = img;
  const colHas = new Uint8Array(width);
  for (let x = 0; x < width; x++) {
    let count = 0;
    for (let y = 0; y < height; y++) {
      if (data[(y * width + x) * 4 + 3]! > 40) count += 1;
    }
    colHas[x] = count >= 4 ? 1 : 0;
  }

  const rawRanges: Array<[number, number]> = [];
  let inRun = false;
  let start = 0;
  let gap = 0;
  for (let x = 0; x < width; x++) {
    if (colHas[x]) {
      if (!inRun) {
        start = x;
        inRun = true;
      }
      gap = 0;
    } else if (inRun) {
      gap += 1;
      if (gap >= minGapPx) {
        const end = x - gap;
        if (end - start >= minWidthPx) rawRanges.push([start, end]);
        inRun = false;
      }
    }
  }
  if (inRun && width - 1 - start >= minWidthPx) rawRanges.push([start, width - 1]);

  return rawRanges.map(([x0, x1]) => {
    let minY = height;
    let maxY = 0;
    for (let y = 0; y < height; y++) {
      for (let x = x0; x <= x1; x++) {
        if (data[(y * width + x) * 4 + 3]! > 40) {
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
          break;
        }
      }
    }
    const pad = 6;
    const left = Math.max(0, x0 - pad);
    const top = Math.max(0, minY - pad);
    const right = Math.min(width, x1 + pad);
    const bottom = Math.min(height, maxY + pad);
    return { left, top, width: right - left, height: bottom - top };
  });
}

/** Crops a tight alpha-trimmed bbox and fits cleanly inside (targetW x targetH) bottom-centered. */
export async function exportFittedEntityWebp(
  img: RgbaImage,
  bbox: BBox,
  outPath: string,
  targetH: number,
  opts: { padPx?: number; quality?: number } = {},
): Promise<{ width: number; height: number }> {
  const pad = opts.padPx ?? 8;
  const cropped = await sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } })
    .extract(bbox)
    .resize({ height: targetH - pad * 2, fit: 'inside', withoutEnlargement: false })
    .extend({ top: pad, bottom: pad, left: pad, right: pad, background: { r: 0, g: 0, b: 0, alpha: 0 } })
    .webp({ quality: opts.quality ?? 93, alphaQuality: 100, effort: 5 })
    .toBuffer({ resolveWithObject: true });

  await sharp(cropped.data).toFile(outPath);
  return { width: cropped.info.width, height: cropped.info.height };
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255, gn = g / 255, bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;
  let h = 0;
  if (d > 0) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return [h, s, max];
}

export type HeroMaskTheme = 'vanguard' | 'arcanist' | 'dreadlord';

/** Theme rule of a derived set: mask colour and shading value for the pixel at byte offset `i`, null = fixed art. */
export type HeroMaskRule = (i: number, v: number) => { rgb: [number, number, number]; v: number } | null;

/**
 * Generates a 1:1 pixel-aligned discrete RGB ID recolor mask + neutral luminance-calibrated
 * shading texture for a painted HD hero cutout so GPU RecolorMaskShader works identically
 * on artist-grade raster characters while preserving #120f1c ink & gleaming silver blades!
 *   #ff0000 = Base | #00ff00 = Trim | #0000ff = Acc/Glow | #ff00ff = Skin | #000000 = Fixed Ink/Steel
 */
export function buildHeroHsvRecolorPair(img: RgbaImage, theme: HeroMaskTheme | HeroMaskRule): { diffuse: RgbaImage; mask: RgbaImage } {
  const { data, width, height } = img;
  const diffOut = Buffer.from(data);
  const maskOut = Buffer.alloc(data.length);

  for (let y = 0; y < height; y++) {
    const yn = y / height;
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const a = data[i + 3]!;
      if (a < 20) {
        diffOut[i] = 0; diffOut[i + 1] = 0; diffOut[i + 2] = 0; diffOut[i + 3] = 0;
        continue;
      }
      const r = data[i]!, g = data[i + 1]!, b = data[i + 2]!;
      const [h, s, v] = rgbToHsv(r, g, b);
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;

      // Always protect deep calligraphic ink outlines!
      const ink = lum < 48 || v < 0.20;
      if (typeof theme === 'function') {
        const hit = theme(i, v);
        maskOut[i] = hit?.rgb[0] ?? 0; maskOut[i + 1] = hit?.rgb[1] ?? 0; maskOut[i + 2] = hit?.rgb[2] ?? 0; maskOut[i + 3] = a;
        if (hit) {
          const gVal = Math.max(54, Math.min(246, Math.round(hit.v * 218 + 20)));
          diffOut[i] = gVal; diffOut[i + 1] = gVal; diffOut[i + 2] = Math.min(255, gVal + 6);
        }
        continue;
      }
      if (ink) {
        maskOut[i] = 0; maskOut[i + 1] = 0; maskOut[i + 2] = 0; maskOut[i + 3] = a;
        continue;
      }

      const xn = x / width;
      let mr = 0, mg = 0, mb = 0;
      let matched = false;

      // Warm peach skin detection strictly inside Vanguard's exposed head box (closed helm Dreadlord has zero skin!)
      const isSkin = theme !== 'dreadlord' && yn < 0.27 && xn > 0.41 && xn < 0.67 && h >= 10 && h <= 38 && s >= 0.16 && s <= 0.66 && v >= 0.48;
      if (isSkin) {
        mr = 255; mg = 0; mb = 255; matched = true;
      } else if (theme === 'vanguard') {
        if ((h >= 330 || h <= 18) && s >= 0.26) { mr = 255; matched = true; }        // Crimson armor -> Base
        else if (h >= 26 && h <= 62 && s >= 0.26) { mg = 255; matched = true; }       // Gold trim -> Trim
        else if (h >= 166 && h <= 216 && s >= 0.30) { mb = 255; matched = true; }     // Cyan core/runes -> Acc
      } else if (theme === 'arcanist') {
        if (h >= 204 && h <= 262 && s >= 0.26) { mr = 255; matched = true; }          // Cobalt coat -> Base
        else if (h >= 26 && h <= 62 && s >= 0.26) { mg = 255; matched = true; }       // Gold trim -> Trim
        else if (h >= 162 && h <= 204 && s >= 0.32) { mb = 255; matched = true; }     // Cyan glow -> Acc
      } else {
        if (h >= 162 && h <= 212 && s >= 0.28) { mb = 255; matched = true; }          // Cyan rune glow -> Acc
        else if (h >= 24 && h <= 60 && s >= 0.22) { mg = 255; matched = true; }       // Antique gold trim -> Trim
        else if (h >= 218 && h <= 332 && s >= 0.08 && lum >= 46) { mr = 255; matched = true; } // Obsidian-violet plate/wings -> Base (noise-free!)
      }

      if (matched) {
        maskOut[i] = mr; maskOut[i + 1] = mg; maskOut[i + 2] = mb; maskOut[i + 3] = a;
        // Convert recolorable pixel into clean neutral greyscale preserving EXACT 3-step cel shading!
        // Calibrate mid-tone around ~158 so RecolorMaskShader matches natural richness cleanly.
        const gVal = Math.max(54, Math.min(246, Math.round(v * 218 + 20)));
        diffOut[i] = gVal;
        diffOut[i + 1] = gVal;
        diffOut[i + 2] = Math.min(255, gVal + 6);
        diffOut[i + 3] = a;
      } else {
        // Keep fixed steel blades, dark hair, leather straps & crisp highlights untouched!
        maskOut[i] = 0; maskOut[i + 1] = 0; maskOut[i + 2] = 0; maskOut[i + 3] = a;
      }
    }
  }

  return {
    diffuse: { data: diffOut, width, height },
    mask: { data: maskOut, width, height },
  };
}
