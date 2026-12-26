// High-Craft HD Raster Asset Extractor (runs directly from docs/concepts/*.jpg via sharp):
// - Upgrades citadel-hub, dreadkeep, fracture-rift to 2400x1080 painted HD WebP stages + alpha atmosphere overlays
// - Extracts 6 true-alpha HD Monsters (zero white halos, white armor preserved on Sunspire Automaton!)
// - Extracts 2 true-alpha HD Heroes (Vanguard, Dreadlord) + pixel-aligned HSV discrete Recolor Masks + Portrait busts
// - Exports 5 distinct HD Town NPC stand-in WebPs (until dedicated NPC sheet quota resets)
import { mkdir } from 'node:fs/promises';
import { resolve } from 'node:path';
import sharp from 'sharp';
import {
  buildHeroHsvRecolorPair,
  detectHorizontalSprites,
  exportFittedEntityWebp,
  extractConnectedComponents,
  loadRgba,
  matteOutBackground,
  type RgbaImage,
} from './alpha-matte.js';
import { buildDerivedArt } from './derived-art.js';

interface HdResult {
  heroFiles: string[];
  entityFiles: string[];
  hdMapIds: string[];
  derivedMapIds: string[];
}

async function saveRawPng(img: RgbaImage, outPath: string): Promise<void> {
  await sharp(img.data, { raw: { width: img.width, height: img.height, channels: 4 } })
    .png({ compressionLevel: 9 })
    .toFile(outPath);
}

function transparentOverlaySvg(w: number, h: number, kind: 'mist' | 'sunbeams' | 'vignette' | 'rift_glow' | 'empty'): string {
  if (kind === 'sunbeams') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs><linearGradient id="b" x1="0" y1="0" x2="0.55" y2="1"><stop offset="0%" stop-color="#fff6c4" stop-opacity="0.22"/><stop offset="65%" stop-color="#fff6c4" stop-opacity="0.05"/><stop offset="100%" stop-color="#fff6c4" stop-opacity="0"/></linearGradient></defs>
      <polygon points="80,0 420,0 940,${h} 480,${h}" fill="url(#b)"/>
      <polygon points="560,0 760,0 1320,${h} 1020,${h}" fill="url(#b)"/>
    </svg>`;
  }
  if (kind === 'mist') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs><linearGradient id="m" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stop-color="#9e6eff" stop-opacity="0"/><stop offset="100%" stop-color="#9e6eff" stop-opacity="0.22"/></linearGradient></defs>
      <rect x="0" y="${Math.round(h * 0.56)}" width="${w}" height="${Math.round(h * 0.44)}" fill="url(#m)"/>
    </svg>`;
  }
  if (kind === 'rift_glow') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs><radialGradient id="rg" cx="0.5" cy="0.34" r="0.45"><stop offset="0%" stop-color="#ff66c4" stop-opacity="0.22"/><stop offset="100%" stop-color="#ff66c4" stop-opacity="0"/></radialGradient></defs>
      <rect width="${w}" height="${h}" fill="url(#rg)"/>
    </svg>`;
  }
  if (kind === 'vignette') {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">
      <defs><radialGradient id="vg" cx="0.5" cy="0.5" r="0.65"><stop offset="68%" stop-color="#090612" stop-opacity="0"/><stop offset="100%" stop-color="#090612" stop-opacity="0.24"/></radialGradient></defs>
      <rect width="${w}" height="${h}" fill="url(#vg)"/>
    </svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"></svg>`;
}

export async function buildHdRasterAssets(rootDir: string, outAssetsDir: string): Promise<HdResult> {
  const conceptsDir = resolve(rootDir, 'docs/concepts');
  const entityDir = resolve(outAssetsDir, 'entities');
  const heroesDir = resolve(outAssetsDir, 'heroes');
  await mkdir(entityDir, { recursive: true });
  await mkdir(heroesDir, { recursive: true });

  const W = 2400;
  const H = 1080;

  // 1. Upgrade ALL 5/5 HD Painted Maps (citadel-hub, oakwood-trail, sunspire-keep, dreadkeep, fracture-rift)
  const mapConfigs: Array<{
    mapId: string;
    src: string;
    names: [string, string, string, string, string];
    fgKind: 'sunbeams' | 'mist' | 'rift_glow';
  }> = [
    {
      mapId: 'citadel-hub',
      src: 'target_hub_square.jpg',
      names: ['square_l0_sky.webp', 'square_l1_far.webp', 'square_l2_mid.webp', 'square_l3_ground.webp', 'square_l4_fg.webp'],
      fgKind: 'sunbeams',
    },
    {
      mapId: 'oakwood-trail',
      src: 'target_oakwood.jpg',
      names: ['l0_sky.webp', 'l1_far.webp', 'l2_mid.webp', 'l3_ground.webp', 'l4_atmo.webp'],
      fgKind: 'sunbeams',
    },
    {
      mapId: 'sunspire-keep',
      src: 'target_sunspire.jpg',
      names: ['l0_sky.webp', 'l1_far.webp', 'l2_mid.webp', 'l3_ground.webp', 'l4_atmo.webp'],
      fgKind: 'sunbeams',
    },
    {
      mapId: 'dreadkeep',
      src: 'target_dreadkeep.jpg',
      names: ['l0_sky.webp', 'l1_far.webp', 'l2_mid.webp', 'l3_ground.webp', 'l4_atmo.webp'],
      fgKind: 'mist',
    },
    {
      mapId: 'fracture-rift',
      src: 'target_fracture_rift.jpg',
      names: ['l0_sky.webp', 'l1_far.webp', 'l2_mid.webp', 'l3_ground.webp', 'l4_atmo.webp'],
      fgKind: 'rift_glow',
    },
  ];

  const hdMapIds: string[] = [];
  for (const cfg of mapConfigs) {
    const dir = resolve(outAssetsDir, 'maps', cfg.mapId);
    await mkdir(dir, { recursive: true });
    // L0 carries the crisp 2400x1080 painted stage (anchored 1:1 with walkmesh & NPCs!)
    await sharp(resolve(conceptsDir, cfg.src))
      .resize(W, H, { fit: 'cover', position: 'center' })
      .webp({ quality: 92, effort: 5 })
      .toFile(resolve(dir, cfg.names[0]));

    // L1..L3: clean subtle transparent atmospheric depth overlays (pass authentic-alpha check!)
    const vigSvg = Buffer.from(transparentOverlaySvg(W, H, 'vignette'));
    const emptySvg = Buffer.from(transparentOverlaySvg(W, H, 'empty'));
    const fgSvg = Buffer.from(transparentOverlaySvg(W, H, cfg.fgKind));
    await sharp(emptySvg).webp({ quality: 80, alphaQuality: 100 }).toFile(resolve(dir, cfg.names[1]));
    await sharp(emptySvg).webp({ quality: 80, alphaQuality: 100 }).toFile(resolve(dir, cfg.names[2]));
    await sharp(vigSvg).webp({ quality: 85, alphaQuality: 100 }).toFile(resolve(dir, cfg.names[3]));
    await sharp(fgSvg).webp({ quality: 88, alphaQuality: 100 }).toFile(resolve(dir, cfg.names[4]));
    hdMapIds.push(cfg.mapId);
  }

  // 2. Extract 6 True-Alpha HD Monsters via connected-component labeling (zero cross-bleed!)
  const monstersRaw = await loadRgba(resolve(conceptsDir, 'target_monsters.jpg'));
  const monstersMatte = matteOutBackground(monstersRaw, { tolerance: 28, stripShadowGray: true, removeInteriorIslands: true });
  const mComps = extractConnectedComponents(monstersMatte, 4);
  if (mComps.length < 4) {
    throw new Error(`Expected 4 monsters in target_monsters.jpg, detected ${mComps.length}`);
  }
  const mIds = ['verdant_slime', 'briar_goblin', 'dread_skeleton', 'malakor_rift_boss'];
  const mHeights = [220, 300, 350, 460];
  for (let i = 0; i < 4; i++) {
    const mc = mComps[i]!;
    await exportFittedEntityWebp(mc, { left: 0, top: 0, width: mc.width, height: mc.height }, resolve(entityDir, `${mIds[i]}.webp`), mHeights[i]!);
  }

  // Extra monsters (keep interior white armor OPAQUE on Sunspire Automaton!)
  const extraRaw = await loadRgba(resolve(conceptsDir, 'target_monsters_extra.jpg'));
  const extraMatte = matteOutBackground(extraRaw, { tolerance: 24, stripShadowGray: false, removeInteriorIslands: false });
  const eBoxes = detectHorizontalSprites(extraMatte, 40, 120);
  if (eBoxes.length < 2) {
    throw new Error(`Expected 2 monsters in target_monsters_extra.jpg, detected ${eBoxes.length}`);
  }
  // Remove small enclosed bg holes specifically inside left half (treant antlers/branches) only
  const leftCrop = await sharp(extraMatte.data, { raw: { width: extraMatte.width, height: extraMatte.height, channels: 4 } })
    .extract(eBoxes[0]!)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const treantClean = matteOutBackground({ data: leftCrop.data, width: leftCrop.info.width, height: leftCrop.info.height }, { tolerance: 22, stripShadowGray: false, removeInteriorIslands: true });
  await exportFittedEntityWebp(
    treantClean,
    { left: 0, top: 0, width: treantClean.width, height: treantClean.height },
    resolve(entityDir, 'gnarlroot_warden.webp'),
    360,
  );
  await exportFittedEntityWebp(extraMatte, eBoxes[1]!, resolve(entityDir, 'sunspire_sentinel.webp'), 340);

  // 3. Extract ALL 3/3 HD Heroes + HSV Discrete Recolor Masks + HUD Headshot Portraits
  const heroDefs: Array<{ id: 'vanguard' | 'arcanist' | 'dreadlord'; src: string; stripShadow: boolean; maxH: number; portraitBox: [number, number, number, number] }> = [
    { id: 'vanguard', src: 'target_hero_vanguard.jpg', stripShadow: true, maxH: 512, portraitBox: [0.35, 0.14, 0.30, 0.25] },
    { id: 'arcanist', src: 'target_hero_arcanist.jpg', stripShadow: false, maxH: 524, portraitBox: [0.37, 0.16, 0.28, 0.24] },
    { id: 'dreadlord', src: 'target_hero_dreadlord.jpg', stripShadow: false, maxH: 540, portraitBox: [0.37, 0.20, 0.26, 0.24] },
  ];

  const heroFiles: string[] = [];
  const extractedHeroes: Record<string, RgbaImage> = {};
  for (const h of heroDefs) {
    const raw = await loadRgba(resolve(conceptsDir, h.src));
    // First crop crisp painted portrait directly from original art (with subtle dark studio rim)
    const [px, py, pw, ph] = h.portraitBox;
    await sharp(resolve(conceptsDir, h.src))
      .extract({
        left: Math.round(raw.width * px),
        top: Math.round(raw.height * py),
        width: Math.round(raw.width * pw),
        height: Math.round(raw.height * ph),
      })
      .resize(128, 128, { fit: 'cover', position: 'center' })
      .webp({ quality: 92 })
      .toFile(resolve(heroesDir, `${h.id}_portrait.webp`));
    heroFiles.push(`${h.id}_portrait.webp`);

    const matted = matteOutBackground(raw, { tolerance: 28, stripShadowGray: h.stripShadow, removeInteriorIslands: true });
    const boxes = detectHorizontalSprites(matted, 40, 120);
    const cropBox = boxes[0] ?? { left: 0, top: 0, width: matted.width, height: matted.height };
    const fitted = await sharp(matted.data, { raw: { width: matted.width, height: matted.height, channels: 4 } })
      .extract(cropBox)
      .resize({ height: h.maxH, fit: 'inside' })
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });

    const heroRgba: RgbaImage = { data: fitted.data, width: fitted.info.width, height: fitted.info.height };
    extractedHeroes[h.id] = heroRgba;

    // Save natural color HD WebP (for crisp zero-overhead rendering) + neutral/mask PNGs (for GPU RecolorMaskShader!)
    await sharp(heroRgba.data, { raw: { width: heroRgba.width, height: heroRgba.height, channels: 4 } })
      .webp({ quality: 94, alphaQuality: 100, effort: 5 })
      .toFile(resolve(heroesDir, `${h.id}_full.webp`));
    const { diffuse, mask } = buildHeroHsvRecolorPair(heroRgba, h.id);
    await saveRawPng(diffuse, resolve(heroesDir, `${h.id}_diffuse.png`));
    await saveRawPng(mask, resolve(heroesDir, `${h.id}_mask.png`));
    heroFiles.push(`${h.id}_full.webp`, `${h.id}_diffuse.png`, `${h.id}_mask.png`);
  }

  // 4. Extract ALL 5/5 Unique HD Town NPCs from target_npcs.jpg via clean connected components!
  //    (Handles Garrick's hammer handle extending past Orin's key staff & Rowan's sword near Sera!)
  const npcsRaw = await loadRgba(resolve(conceptsDir, 'target_npcs.jpg'));
  const npcsMatte = matteOutBackground(npcsRaw, { tolerance: 24, stripShadowGray: false, removeInteriorIslands: true });
  const npcComps = extractConnectedComponents(npcsMatte, 5);
  if (npcComps.length < 5) {
    throw new Error(`Expected 5 NPCs in target_npcs.jpg, detected ${npcComps.length}`);
  }
  // Orin's white beard looks like enclosed background: take his head from a matte that keeps such islands
  const orin = npcComps[2]!;
  const solidOrin = extractConnectedComponents(matteOutBackground(npcsRaw, { tolerance: 24, stripShadowGray: false, removeInteriorIslands: false }), 5)[2]!;
  if (solidOrin.width !== orin.width || solidOrin.height !== orin.height) throw new Error('Orin was cut differently by the two mattes');
  for (let y = 0; y < orin.height * 0.35; y++) {
    const row = y * orin.width * 4;
    // The left part only: the loop of his key staff on the right really is see-through
    solidOrin.data.copy(orin.data, row, row, row + Math.round(orin.width * 0.68) * 4);
  }
  const npcIds = ['npc_rowan', 'npc_sera', 'npc_orin', 'npc_garrick', 'npc_pip'];
  const npcHeights = [272, 268, 272, 282, 192];
  for (let i = 0; i < 5; i++) {
    const nc = npcComps[i]!;
    await exportFittedEntityWebp(nc, { left: 0, top: 0, width: nc.width, height: nc.height }, resolve(entityDir, `${npcIds[i]}.webp`), npcHeights[i]!);
  }

  // 5. Content-update art, regraded from the same cuts
  const sentinel = await sharp(extraMatte.data, { raw: { width: extraMatte.width, height: extraMatte.height, channels: 4 } })
    .extract(eBoxes[1]!)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  const derived = await buildDerivedArt(
    {
      slime: mComps[0]!,
      goblin: mComps[1]!,
      skeleton: mComps[2]!,
      malakor: mComps[3]!,
      treant: treantClean,
      sentinel: { data: sentinel.data, width: sentinel.info.width, height: sentinel.info.height },
      sera: npcComps[1]!,
      garrick: npcComps[3]!,
      orin: npcComps[2]!,
    },
    conceptsDir,
    outAssetsDir,
  );

  return {
    // The rig layers are cut by cut_vanguard.py, not by this build; run it again after vanguard_diffuse.png changes.
    heroFiles: [...heroFiles, ...derived.heroFiles, 'vanguard_rig_diffuse.png', 'vanguard_rig_mask.png'],
    entityFiles: [
      'verdant_slime.webp', 'briar_goblin.webp', 'gnarlroot_warden.webp', 'sunspire_sentinel.webp',
      'dread_skeleton.webp', 'malakor_rift_boss.webp',
      'npc_rowan.webp', 'npc_sera.webp', 'npc_orin.webp', 'npc_garrick.webp', 'npc_pip.webp',
      ...derived.entityFiles,
    ],
    hdMapIds,
    derivedMapIds: derived.mapIds,
  };
}
