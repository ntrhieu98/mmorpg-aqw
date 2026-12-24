// Asset Pipeline Builder:
// 1. Rasterizes all 2x HD hero SVG parts (diffuse + pixel-aligned RGB mask) via sharp
// 2. Packs them into a 4px-extruded Texture Atlas (hero_base.webp + hero_base_mask.webp)
// 3. Emits native Spine 4.3.16 atlas (.atlas) + skeleton (.json)
// 4. Rasterizes all 5 HD Parallax layers for citadel-hub
// 5. Computes SHA-256 checksums and emits validated assets.manifest.json
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { AssetManifestSchema, type AssetEntry } from '@aethelore/shared';
import { buildAllHeroParts, type PartSpec } from './hero-svg-parts.js';
import { buildSpine43Json } from './build-spine-skeleton.js';
import { buildCitadelHubParallaxSvgs } from './parallax-citadel.js';
import { buildExtraBiomeParallaxMap } from './parallax-biomes.js';
import { buildAllEntitySvgs } from './entity-svg-assets.js';
import { buildHdRasterAssets } from './build-hd-assets.js';

const ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const OUT_ASSETS = resolve(ROOT, 'apps/client/public/assets');
const SPINE_DIR = resolve(OUT_ASSETS, 'spine');
const MAP_DIR = resolve(OUT_ASSETS, 'maps/citadel-hub');
const ENTITY_DIR = resolve(OUT_ASSETS, 'entities');

const EXTRUDE_PX = 4;
const GAP_PX = 4; // extra transparent gap beyond extrusion

interface PackedRegion {
  part: PartSpec;
  x: number; // inner sprite x (excluding extrusion)
  y: number; // inner sprite y (excluding extrusion)
  w: number;
  h: number;
}

function sha256(buf: Buffer): string {
  return createHash('sha256').update(buf).digest('hex');
}

/** Extrudes border pixels outward by `pad` px to eliminate texture bleeding during scaling/rotation. */
async function extrudeRawRgba(raw: Buffer, w: number, h: number, pad: number): Promise<Buffer> {
  const ow = w + pad * 2;
  const oh = h + pad * 2;
  const out = Buffer.alloc(ow * oh * 4);

  for (let y = 0; y < oh; y++) {
    const sy = Math.max(0, Math.min(h - 1, y - pad));
    for (let x = 0; x < ow; x++) {
      const sx = Math.max(0, Math.min(w - 1, x - pad));
      const si = (sy * w + sx) * 4;
      const di = (y * ow + x) * 4;
      out[di] = raw[si]!;
      out[di + 1] = raw[si + 1]!;
      out[di + 2] = raw[si + 2]!;
      out[di + 3] = raw[si + 3]!;
    }
  }
  return out;
}

function nextPow2(n: number): number {
  let p = 256;
  while (p < n) p *= 2;
  return p;
}

function packShelf(parts: PartSpec[], maxWidth = 2048): { width: number; height: number; regions: PackedRegion[] } {
  const sorted = [...parts].sort((a, b) => b.height - a.height);
  const regions: PackedRegion[] = [];
  let cursorX = GAP_PX;
  let cursorY = GAP_PX;
  let shelfH = 0;

  for (const part of sorted) {
    const cellW = part.width + EXTRUDE_PX * 2;
    const cellH = part.height + EXTRUDE_PX * 2;
    if (cursorX + cellW + GAP_PX > maxWidth) {
      cursorX = GAP_PX;
      cursorY += shelfH + GAP_PX;
      shelfH = 0;
    }
    regions.push({
      part,
      x: cursorX + EXTRUDE_PX,
      y: cursorY + EXTRUDE_PX,
      w: part.width,
      h: part.height,
    });
    cursorX += cellW + GAP_PX;
    shelfH = Math.max(shelfH, cellH);
  }

  return {
    width: maxWidth,
    height: nextPow2(cursorY + shelfH + GAP_PX),
    regions,
  };
}

function buildSpineAtlasText(pageFile: string, width: number, height: number, regions: PackedRegion[]): string {
  const lines = [
    '',
    pageFile,
    `size:${width},${height}`,
    'format:RGBA8888',
    'filter:Linear,Linear',
    'pma:false',
  ];
  for (const r of regions) {
    lines.push(r.part.name);
    lines.push(`  bounds:${r.x},${r.y},${r.w},${r.h}`);
  }
  return `${lines.join('\n')}\n`;
}

async function makeAssetEntry(
  alias: string,
  kind: AssetEntry['kind'],
  absPath: string,
  relSrc: string,
  extra: Partial<AssetEntry> = {},
): Promise<AssetEntry> {
  const buf = await readFile(absPath);
  return {
    alias,
    kind,
    src: relSrc,
    sha256: sha256(buf),
    bytes: buf.byteLength,
    premultipliedAlpha: true,
    extrudePx: 0,
    ...extra,
  };
}

async function main() {
  await mkdir(SPINE_DIR, { recursive: true });
  await mkdir(MAP_DIR, { recursive: true });

  // 1. Build 2x HD Hero Diffuse & Mask Atlases (4px extruded)
  const parts = buildAllHeroParts();
  const packed = packShelf(parts, 2048);
  console.log(`Packing ${parts.length} 2x HD hero parts into ${packed.width}x${packed.height} atlas (extrude=${EXTRUDE_PX}px)...`);

  const diffuseComposites: sharp.OverlayOptions[] = [];
  const maskComposites: sharp.OverlayOptions[] = [];

  for (const r of packed.regions) {
    const diffRaw = await sharp(Buffer.from(r.part.diffuseSvg))
      .resize(r.w, r.h)
      .ensureAlpha()
      .raw()
      .toBuffer();
    const maskRaw = await sharp(Buffer.from(r.part.maskSvg))
      .resize(r.w, r.h)
      .ensureAlpha()
      .raw()
      .toBuffer();

    // Clamp mask alpha strictly to diffuse alpha AND snap RGB to exact discrete chroma ID
    // (eliminates any anti-aliased edge bleed into Hair=R+G / Skin=R+B / Eye=G+B!)
    for (let i = 0; i < diffRaw.length; i += 4) {
      if (diffRaw[i + 3]! === 0) {
        maskRaw[i] = 0;
        maskRaw[i + 1] = 0;
        maskRaw[i + 2] = 0;
        maskRaw[i + 3] = 0;
      } else {
        maskRaw[i] = maskRaw[i]! >= 128 ? 255 : 0;
        maskRaw[i + 1] = maskRaw[i + 1]! >= 128 ? 255 : 0;
        maskRaw[i + 2] = maskRaw[i + 2]! >= 128 ? 255 : 0;
        maskRaw[i + 3] = diffRaw[i + 3]!;
      }
    }

    const ew = r.w + EXTRUDE_PX * 2;
    const eh = r.h + EXTRUDE_PX * 2;
    const diffExt = await extrudeRawRgba(diffRaw, r.w, r.h, EXTRUDE_PX);
    const maskExt = await extrudeRawRgba(maskRaw, r.w, r.h, EXTRUDE_PX);

    diffuseComposites.push({
      input: diffExt,
      raw: { width: ew, height: eh, channels: 4 },
      left: r.x - EXTRUDE_PX,
      top: r.y - EXTRUDE_PX,
    });
    maskComposites.push({
      input: maskExt,
      raw: { width: ew, height: eh, channels: 4 },
      left: r.x - EXTRUDE_PX,
      top: r.y - EXTRUDE_PX,
    });
  }

  const diffAtlasPath = resolve(SPINE_DIR, 'hero_base.png');
  const maskAtlasPath = resolve(SPINE_DIR, 'hero_base_mask.png');
  const spineAtlasPath = resolve(SPINE_DIR, 'hero_base.atlas');
  const spineJsonPath = resolve(SPINE_DIR, 'hero_base.json');

  await sharp({
    create: { width: packed.width, height: packed.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(diffuseComposites)
    .png({ compressionLevel: 9 })
    .toFile(diffAtlasPath);

  await sharp({
    create: { width: packed.width, height: packed.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } },
  })
    .composite(maskComposites)
    .png({ compressionLevel: 9 })
    .toFile(maskAtlasPath);

  const atlasText = buildSpineAtlasText('hero_base.png', packed.width, packed.height, packed.regions);
  await writeFile(spineAtlasPath, atlasText, 'utf8');

  const spineJson = buildSpine43Json(parts);
  await writeFile(spineJsonPath, JSON.stringify(spineJson, null, 2), 'utf8');

  // 2. Build 5 HD Parallax Layers for ALL 5 Biomes (citadel-hub + 4 adventure/raid biomes)
  const allBiomeLayers: Record<string, ReturnType<typeof buildCitadelHubParallaxSvgs>> = {
    'citadel-hub': buildCitadelHubParallaxSvgs(),
    ...buildExtraBiomeParallaxMap(),
  };

  const biomeBundles: Record<string, { version: string; assets: AssetEntry[] }> = {};
  const allMapEntries: AssetEntry[] = [];

  for (const [mapId, layers] of Object.entries(allBiomeLayers)) {
    const dir = resolve(OUT_ASSETS, 'maps', mapId);
    await mkdir(dir, { recursive: true });
    const entries: AssetEntry[] = [];
    for (const layer of layers) {
      const outPath = resolve(dir, layer.filename);
      await sharp(Buffer.from(layer.svg))
        .webp({ quality: 90, alphaQuality: 100, effort: 4 })
        .toFile(outPath);
      entries.push(
        await makeAssetEntry(layer.alias, 'parallax', outPath, `/assets/maps/${mapId}/${layer.filename}`, {
          width: layer.width,
          height: layer.height,
          premultipliedAlpha: !layer.opaque,
        }),
      );
    }
    biomeBundles[`map-${mapId}`] = { version: '1.0.0', assets: entries };
    allMapEntries.push(...entries);
  }

  // 3. Build vector fallbacks first, then overlay >95% HD painted raster maps/entities/heroes from docs/concepts/
  await mkdir(ENTITY_DIR, { recursive: true });
  const entitySpecs = buildAllEntitySvgs();
  for (const spec of entitySpecs) {
    const outPath = resolve(ENTITY_DIR, spec.filename);
    await sharp(Buffer.from(spec.svg))
      .webp({ quality: 92, alphaQuality: 100, effort: 4 })
      .toFile(outPath);
  }
  const hd = await buildHdRasterAssets(ROOT, OUT_ASSETS);

  // Re-hash HD upgraded biome parallax files into manifest
  for (const mapId of hd.hdMapIds) {
    const layers = allBiomeLayers[mapId];
    if (!layers) continue;
    const entries: AssetEntry[] = [];
    for (const layer of layers) {
      const outPath = resolve(OUT_ASSETS, 'maps', mapId, layer.filename);
      entries.push(
        await makeAssetEntry(layer.alias, 'parallax', outPath, `/assets/maps/${mapId}/${layer.filename}`, {
          width: layer.width,
          height: layer.height,
          premultipliedAlpha: !layer.opaque,
        }),
      );
    }
    biomeBundles[`map-${mapId}`] = { version: '2.0.0', assets: entries };
  }

  // Content-update maps exist only as painted rasters; layer 0 alone is opaque.
  for (const mapId of hd.derivedMapIds) {
    const entries: AssetEntry[] = [];
    for (const [i, file] of ['l0_sky', 'l1_far', 'l2_mid', 'l3_ground', 'l4_atmo'].entries()) {
      const relSrc = `maps/${mapId}/${file}.webp`;
      entries.push(
        await makeAssetEntry(`${mapId}_${file.slice(3)}`, 'parallax', resolve(OUT_ASSETS, relSrc), `/assets/${relSrc}`, {
          width: 2400,
          height: 1080,
          premultipliedAlpha: i > 0,
        }),
      );
    }
    biomeBundles[`map-${mapId}`] = { version: '2.0.0', assets: entries };
  }
  const refreshedMapEntries = Object.values(biomeBundles).flatMap((b) => b.assets);

  // Hash final HD entity sprites into manifest
  const entityEntries: AssetEntry[] = [];
  for (const filename of hd.entityFiles) {
    const outPath = resolve(ENTITY_DIR, filename);
    const meta = await sharp(outPath).metadata();
    entityEntries.push(
      await makeAssetEntry(`entity_${filename.replace(/\.webp$/, '')}`, 'entity', outPath, `/assets/entities/${filename}`, {
        width: meta.width ?? 256,
        height: meta.height ?? 256,
        premultipliedAlpha: false,
      }),
    );
  }

  // Hash HD hero full sprites, HSV recolor masks & HUD portrait busts
  const hdHeroEntries: AssetEntry[] = [];
  for (const filename of hd.heroFiles) {
    const outPath = resolve(OUT_ASSETS, 'heroes', filename);
    const meta = await sharp(outPath).metadata();
    hdHeroEntries.push(
      await makeAssetEntry(`hd_hero_${filename.replace(/\.(png|webp)$/, '')}`, 'entity', outPath, `/assets/heroes/${filename}`, {
        width: meta.width ?? 256,
        height: meta.height ?? 256,
        premultipliedAlpha: false,
      }),
    );
  }

  // 4. Generate SHA-256 Asset Manifest (validated by Zod)
  const coreEntries: AssetEntry[] = [
    await makeAssetEntry('hero_skeleton', 'spine', spineJsonPath, '/assets/spine/hero_base.json', {
      atlasSrc: '/assets/spine/hero_base.atlas',
      extrudePx: EXTRUDE_PX,
      premultipliedAlpha: false,
    }),
    await makeAssetEntry('hero_atlas', 'atlas', spineAtlasPath, '/assets/spine/hero_base.atlas', {
      extrudePx: EXTRUDE_PX,
      premultipliedAlpha: false,
    }),
    await makeAssetEntry('hero_texture', 'texture', diffAtlasPath, '/assets/spine/hero_base.png', {
      maskSrc: '/assets/spine/hero_base_mask.png',
      width: packed.width,
      height: packed.height,
      extrudePx: EXTRUDE_PX,
      premultipliedAlpha: false,
    }),
    await makeAssetEntry('hero_mask', 'mask', maskAtlasPath, '/assets/spine/hero_base_mask.png', {
      width: packed.width,
      height: packed.height,
      extrudePx: EXTRUDE_PX,
      premultipliedAlpha: false,
    }),
  ];

  const buildHash = sha256(
    Buffer.from([...coreEntries, ...hdHeroEntries, ...entityEntries, ...refreshedMapEntries].map((e) => `${e.alias}:${e.sha256}`).join('\n')),
  );

  const manifest = AssetManifestSchema.parse({
    schemaVersion: '1.0.0',
    spineVersion: '4.3.16',
    generatedAt: new Date().toISOString(),
    buildHash,
    bundles: {
      'core-hero': { version: '2.0.0', assets: coreEntries },
      'hd-heroes': { version: '2.0.0', assets: hdHeroEntries },
      entities: { version: '2.0.0', assets: entityEntries },
      ...biomeBundles,
    },
  });

  const manifestPath = resolve(OUT_ASSETS, 'assets.manifest.json');
  await writeFile(manifestPath, JSON.stringify(manifest, null, 2), 'utf8');
  console.log(`Built ${coreEntries.length + hdHeroEntries.length + entityEntries.length + refreshedMapEntries.length} assets (HD maps: ${[...hd.hdMapIds, ...hd.derivedMapIds].join(', ')}) -> ${manifestPath} (buildHash=${buildHash.slice(0, 12)})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
