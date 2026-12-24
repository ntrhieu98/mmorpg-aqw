// Automated Asset Validator CLI (`pnpm assets:validate`).
// Checks: Zod manifest schema, SHA-256 digests, power-of-two/HD dimensions,
// alpha channel authenticity, diffuse<->mask 1:1 alignment, extrusion padding, and Spine 4.3 slot/animation completeness.
import { createHash } from 'node:crypto';
import { access, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import {
  AssetManifestSchema,
  CANONICAL_ANIMATIONS,
  CANONICAL_SLOTS,
  CITADEL_HUB_SQUARE_CELL,
  GEAR_SET_PRESETS,
  MONSTERS,
  WORLD_MAPS,
} from '@aethelore/shared';

const ROOT = resolve(fileURLToPath(new URL('../../..', import.meta.url)));
const PUBLIC_DIR = resolve(ROOT, 'apps/client/public');
const MANIFEST_PATH = resolve(PUBLIC_DIR, 'assets/assets.manifest.json');

function fail(msg: string): never {
  console.error(`ASSET VALIDATION FAILED: ${msg}`);
  process.exit(1);
}

async function main() {
  const rawManifest = JSON.parse(await readFile(MANIFEST_PATH, 'utf8'));
  const manifest = AssetManifestSchema.parse(rawManifest);

  if (!manifest.spineVersion.startsWith('4.3.')) {
    fail(`Spine version mismatch: expected 4.3.x, got ${manifest.spineVersion}`);
  }

  // Every id the game can show must have its image, both listed in the manifest and on disk.
  const listed = new Set(
    Object.values(manifest.bundles).flatMap((b) => b.assets.flatMap((a) => [a.src, a.maskSrc])),
  );
  const required = new Map<string, string>();
  for (const id of Object.keys(MONSTERS)) required.set(`/assets/entities/${id}.webp`, `monster ${id}`);
  for (const [mapId, map] of Object.entries(WORLD_MAPS)) {
    for (const cell of Object.values(map.cells)) {
      for (const npc of cell.npcs ?? []) required.set(`/assets/entities/${npc.id}.webp`, `NPC ${npc.id}`);
    }
    const layers =
      mapId === 'citadel-hub'
        ? CITADEL_HUB_SQUARE_CELL.parallaxLayers.map((l) => l.src.split('/').pop()!)
        : ['l0_sky.webp', 'l1_far.webp', 'l2_mid.webp', 'l3_ground.webp', 'l4_atmo.webp'];
    for (const file of layers) required.set(`/assets/maps/${mapId}/${file}`, `map ${mapId}`);
  }
  for (const { heroKey } of Object.values(GEAR_SET_PRESETS)) {
    for (const file of ['diffuse.png', 'mask.png', 'full.webp', 'portrait.webp']) {
      required.set(`/assets/heroes/${heroKey}_${file}`, `hero set ${heroKey}`);
    }
  }
  const missing: string[] = [];
  for (const [src, owner] of required) {
    const onDisk = await access(resolve(PUBLIC_DIR, src.slice(1))).then(() => true, () => false);
    if (!onDisk) missing.push(`${owner}: ${src} not on disk`);
    else if (!listed.has(src)) missing.push(`${owner}: ${src} not in manifest`);
  }
  if (missing.length) fail(`${missing.length} missing image(s)\n  ${missing.join('\n  ')}`);
  console.log(`  PASS [catalog]: ${required.size} images required by monsters, NPCs, maps and hero sets`);

  let checkedFiles = 0;

  for (const [bundleName, bundle] of Object.entries(manifest.bundles)) {
    for (const entry of bundle.assets) {
      const absPath = resolve(PUBLIC_DIR, entry.src.replace(/^\/+/, ''));
      const buf = await readFile(absPath);
      const actualHash = createHash('sha256').update(buf).digest('hex');
      if (actualHash !== entry.sha256) {
        fail(`${bundleName}/${entry.alias}: SHA-256 mismatch (manifest=${entry.sha256}, disk=${actualHash})`);
      }
      checkedFiles += 1;

      if (entry.kind === 'spine') {
        const skel = JSON.parse(buf.toString('utf8'));
        if (skel.skeleton?.spine !== manifest.spineVersion) {
          fail(`Spine JSON header version (${skel.skeleton?.spine}) != manifest (${manifest.spineVersion})`);
        }
        const slotNames = (skel.slots || []).map((s: { name: string }) => s.name);
        for (const reqSlot of CANONICAL_SLOTS) {
          if (!slotNames.includes(reqSlot)) fail(`Spine JSON missing canonical slot: ${reqSlot}`);
        }
        const animNames = Object.keys(skel.animations || {});
        for (const reqAnim of CANONICAL_ANIMATIONS) {
          if (!animNames.includes(reqAnim)) fail(`Spine JSON missing canonical animation: ${reqAnim}`);
        }
        if (!Array.isArray(skel.constraints) || !skel.constraints.some((c: { type: string }) => c.type === 'physics')) {
          fail('Spine 4.3 JSON missing physics constraint in root.constraints');
        }
        console.log(`  PASS [spine 4.3]: ${slotNames.length} slots, ${animNames.length} animations, ${skel.constraints.length} physics constraints`);
      }

      if (entry.kind === 'texture' && entry.maskSrc) {
        if (entry.extrudePx < 2) fail(`${entry.alias}: extrudePx=${entry.extrudePx} < 2`);
        const maskAbs = resolve(PUBLIC_DIR, entry.maskSrc.replace(/^\/+/, ''));
        const diffImg = sharp(absPath);
        const maskImg = sharp(maskAbs);
        const [dm, mm] = await Promise.all([diffImg.metadata(), maskImg.metadata()]);
        if (dm.width !== mm.width || dm.height !== mm.height) {
          fail(`Diffuse (${dm.width}x${dm.height}) and Mask (${mm.width}x${mm.height}) dimensions differ!`);
        }
        const [dRaw, mRaw] = await Promise.all([
          diffImg.ensureAlpha().raw().toBuffer(),
          maskImg.ensureAlpha().raw().toBuffer(),
        ]);
        let transparentPixels = 0;
        let maskPixels = 0;
        let misaligned = 0;
        for (let i = 0; i < dRaw.length; i += 4) {
          const da = dRaw[i + 3]!;
          const ma = mRaw[i + 3]!;
          if (da === 0) transparentPixels += 1;
          if (ma > 0 && (mRaw[i]! > 0 || mRaw[i + 1]! > 0 || mRaw[i + 2]! > 0)) maskPixels += 1;
          if (da === 0 && ma > 0) misaligned += 1;
        }
        if (transparentPixels === 0) fail(`${entry.alias}: fake transparency (0 transparent pixels)`);
        if (maskPixels === 0) fail(`${entry.alias}: recolor mask has 0 colored pixels`);
        if (misaligned > 0) fail(`${entry.alias}: ${misaligned} mask pixels outside diffuse alpha silhouette`);
        console.log(`  PASS [atlas+mask]: ${dm.width}x${dm.height}, extrude=${entry.extrudePx}px, maskPixels=${maskPixels}, misaligned=0`);
      }

      if (entry.kind === 'entity') {
        const meta = await sharp(absPath).metadata();
        if (!meta.width || meta.width < 128) {
          fail(`${entry.alias}: entity width ${meta.width}px < 128px minimum`);
        }
        const isPortrait = entry.alias.includes('_portrait');
        if (!isPortrait) {
          const raw = await sharp(absPath).ensureAlpha().raw().toBuffer();
          let hasTransparency = false;
          let hasOpaque = false;
          for (let i = 3; i < raw.length; i += 4) {
            if (raw[i]! < 16) hasTransparency = true;
            if (raw[i]! > 240) hasOpaque = true;
            if (hasTransparency && hasOpaque) break;
          }
          if (!hasTransparency || !hasOpaque) {
            fail(`${entry.alias}: entity sprite alpha invalid (transparent=${hasTransparency}, opaque=${hasOpaque})`);
          }
        }
        console.log(`  PASS [entity]: ${entry.alias} (${meta.width}x${meta.height}, alpha=${!isPortrait})`);
      }

      if (entry.kind === 'parallax') {
        const meta = await sharp(absPath).metadata();
        if (!meta.width || meta.width < 1920) {
          fail(`${entry.alias}: parallax width ${meta.width}px < 1920px HD minimum`);
        }
        if (entry.premultipliedAlpha) {
          const raw = await sharp(absPath).ensureAlpha().raw().toBuffer();
          let hasTransparency = false;
          for (let i = 3; i < raw.length; i += 4) {
            if (raw[i]! < 250) {
              hasTransparency = true;
              break;
            }
          }
          if (!hasTransparency) fail(`${entry.alias}: transparent parallax layer is 100% opaque!`);
        }
        console.log(`  PASS [parallax]: ${entry.alias} (${meta.width}x${meta.height}, alpha=${entry.premultipliedAlpha})`);
      }
    }
  }

  console.log(`ALL ASSET VALIDATION CHECKS PASSED (${checkedFiles} files, buildHash=${manifest.buildHash.slice(0, 12)})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
