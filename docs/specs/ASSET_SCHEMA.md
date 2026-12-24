# Asset Schema, Validation Pipeline & Production Prompt Pack

> **Phase 0 Deliverable** · Strict Zod contracts in `packages/shared/src/schemas/` + CLI tooling in `tools/asset-pipeline/` so Phase 1 proof artwork can be swapped seamlessly for final Spine 2D / 2K HD artist assets **with zero code edits**.

---

## 0. Painted items (one item, one set of files)

Every hero shares the skeleton in `apps/client/src/spine/rigs/knight-rig.ts`. An item is three files, loaded only when worn and joined by `apps/client/src/spine/wardrobe.ts`:

| File | Content |
|---|---|
| `<id>@1.5x.png` | The item's layers, 1.5 pixels per rig unit, transparent background |
| `<id>_mask@1.5x.png` | Same layout. Red = base, green = trim, blue = accessory, yellow = hair, magenta = skin, cyan = eye, black = never recoloured. No soft edges |
| `<id>.json` | Per layer: `z` (place in the dressed hero, back to front), `src` (rectangle on the 600 x 512 rig picture), `at` (corner in the PNG, in rig units), `skin` (bone or bone blend) |

Recolourable areas are painted around the average colours in `PAINT_COLORS` (`recolor-shader.ts`); with those colours the art shows exactly as painted.

---

## 1. Content-Addressed Asset Manifest (`assets.manifest.json`)

Ready for local static serving AND Cloudflare R2/CDN immutable caching + IndexedDB client cache versioning:

```json
{
  "schemaVersion": "1.0.0",
  "spineVersion": "4.3.16",
  "buildHash": "sha256:9f3a...",
  "bundles": {
    "core-hero": {
      "version": "1.0.0",
      "assets": [
        {
          "alias": "hero_skeleton",
          "src": "spine/hero_base.json",
          "atlas": "atlases/hero_base.atlas",
          "texture": "atlases/hero_base.webp",
          "maskTexture": "atlases/hero_base_mask.webp",
          "sha256": "...",
          "bytes": 412890,
          "premultipliedAlpha": true,
          "extrudePx": 4
        }
      ]
    },
    "map-citadel-hub": {
      "version": "1.0.0",
      "assets": [
        { "alias": "citadel_square_l0", "src": "maps/citadel-hub/square_l0_sky.webp", "sha256": "..." },
        { "alias": "citadel_square_l1", "src": "maps/citadel-hub/square_l1_far.webp", "sha256": "..." },
        { "alias": "citadel_square_l2", "src": "maps/citadel-hub/square_l2_mid.webp", "sha256": "..." },
        { "alias": "citadel_square_l3", "src": "maps/citadel-hub/square_l3_ground.webp", "sha256": "..." },
        { "alias": "citadel_square_l4", "src": "maps/citadel-hub/square_l4_fg.webp", "sha256": "..." }
      ]
    }
  }
}
```

---

## 2. Equipment & Paper-Doll Attachment Schema (Zod)

Every wearable item maps declaratively to Spine skeleton slots (or Phase 1 layered vector rig fallback):

```ts
// packages/shared/src/schemas/item.ts (Zod contract)
export const ItemVisualSchema = z.object({
  rigAsset: z.string(), // e.g., "armor_vanguard_plate"
  slotAttachments: z.record(
    z.enum([
      'cape_back', 'hair_back', 'body_torso', 'arm_back', 'leg_back',
      'belt_hips', 'leg_front', 'boot_front', 'head_base', 'eyes',
      'mouth', 'hair_front', 'helm_overlay', 'shoulder_back',
      'shoulder_front', 'arm_front', 'weapon_main', 'weapon_offhand',
      'aura_ground', 'pet_anchor',
    ]),
    z.string(), // Attachment region name inside atlas
  ),
  hideHairFront: z.boolean().default(false), // true for closed visored helms
  hideHairBack: z.boolean().default(false),
  recolorable: z.object({
    base: z.boolean().default(true),
    trim: z.boolean().default(true),
    acc: z.boolean().default(true),
  }),
  defaultHex: z.object({
    base: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    trim: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
    acc: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  }).optional(),
  weaponTrailColor: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
});
```

---

## 3. Map / Cell / Pad / Walkmesh / Parallax Schema (Zod)

```ts
export const CellSchema = z.object({
  id: z.string(),                     // e.g., "Enter", "Square", "r2", "Boss"
  title: z.string(),
  safeZone: z.boolean().default(false),
  ambientPreset: z.enum(['hub', 'forest', 'citadel', 'crypt', 'rift']),
  stageWidth: z.number().default(1600), // Wide cell supports gentle camera pan + Parallax!
  stageHeight: z.number().default(720),
  parallaxLayers: z.array(z.object({
    id: z.string(),
    assetAlias: z.string(),
    parallaxX: z.number().min(0).max(1.5),
    parallaxY: z.number().min(0).max(0.5).default(0),
    zOrder: z.number().int(),
    blendMode: z.enum(['normal', 'add', 'screen', 'multiply']).default('normal'),
    alpha: z.number().min(0).max(1).default(1),
  })).min(4),
  // Walkmesh polygon in logical world coords — shared by server validation & client click-to-move!
  walkmesh: z.array(z.tuple([z.number(), z.number()])).min(3),
  pads: z.record(
    z.enum(['Enter', 'Spawn', 'Left', 'Right', 'Top', 'Bottom', 'Up', 'Down']),
    z.object({ x: z.number(), y: z.number(), facing: z.union([z.literal(1), z.literal(-1)]) }),
  ),
  exits: z.array(z.object({
    id: z.string(),
    label: z.string(),
    bounds: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }),
    targetMap: z.string().optional(), // Omit to stay in same map
    targetCell: z.string(),
    targetPad: z.enum(['Enter', 'Spawn', 'Left', 'Right', 'Top', 'Bottom', 'Up', 'Down']),
  })),
  npcs: z.array(z.object({ npcId: z.string(), x: z.number(), y: z.number(), facing: z.union([z.literal(1), z.literal(-1)]) })),
  spawns: z.array(z.object({ monsterId: z.string(), x: z.number(), y: z.number(), facing: z.union([z.literal(1), z.literal(-1)]).default(-1) })),
  lights: z.array(z.object({
    x: z.number(), y: z.number(), radius: z.number(),
    color: z.string().regex(/^#[0-9a-fA-F]{6}$/), intensity: z.number(), flicker: z.boolean().default(false),
  })).default([]),
});
```

---

## 4. `tools/asset-pipeline` Automated Quality Gates

Executed on CI and via `pnpm assets:validate` before build:
1. **Dimension & Scale Check:** Verifies every atlas/backdrop satisfies power-of-two / multiple-of-4 bounds and minimum 2× HD resolution (`>= 1920×1080` for full parallax layers, `>= 256px` for major character attachments).
2. **Alpha & Halo Check:** Rejects opaque fake-checkerboard images on transparent layers (`requireAlpha: true`) and checks edge premultiplication.
3. **Recolor Mask Channel Integrity Check:** For every `*_mask.png/.webp`, asserts:
   - Exact pixel dimensions equal its paired diffuse texture.
   - `R + G + B <= 1.05` (no unnormalized channel overflow causing blown-out colors).
   - Non-zero alpha mask pixels align 1:1 with diffuse opaque pixels (zero floating mask halo).
4. **Atlas Padding / Extrusion Check:** Ensures ≥ `2px` extruded border between packed sprites (`extrudePx: 2..4`) to eliminate subpixel bleeding during camera zoom.
5. **Manifest Generation & SHA-256 Digest:** Emits `apps/client/public/assets/assets.manifest.json` with deterministic SHA-256 hashes + byte budgets per bundle.

---

## 5. Phase 1 Dual-Track Asset Strategy (Zero-Code-Change Swap Guarantee)

Because we do not assume Spine Editor Pro is installed locally on day 1, Phase 1 delivers:
1. **Production Runtime Ready:** `@esotericsoftware/spine-pixi-v8` (`4.3.16`) + `RecolorMaskShader` (GLSL + WGSL) + `AtlasLoader` + `ICharacterRig` adapter wired end-to-end.
2. **Phase 1 High-Craft Proof Rig:** Procedural 2× rasterized high-detail SVG-to-Texture layered attachments **paired with real `R/G/B` recolor mask textures** and exported as a **Spine 4.3-compatible JSON skeleton + atlas** (loaded through the real Spine runtime OR swapped via `ICharacterRig` without touching game logic!), proving:
   - 3 full armor/weapon/helm/cape sets swapping live on all 20 slots
   - Real-time 6-channel hex recoloring (`Base`, `Trim`, `Acc`, `Hair`, `Skin`, `Eyes`) preserving crisp `#120f1c` ink and 3-step cel highlights
   - 5-layer Parallax cell of `citadel-hub` with dynamic light shafts, dust motes, slash ribbon trails, and MSDF floating damage numbers!

---

## 6. Artist / AI Asset Specification & Prompt Pack (Drop-In Ready)

### 6.1 Naming & Pixel Dimensions
| Asset Type | Filename Pattern | Master Size (2×–4×) | Alpha / Mask |
|---|---|---|---|
| Parallax L0 Sky | `maps/<map>/<cell>_l0_sky.webp` | `2560 × 1440` | Opaque |
| Parallax L1 Far | `maps/<map>/<cell>_l1_far.webp` | `2560 × 1440` | Transparent PNG/WebP |
| Parallax L2 Mid | `maps/<map>/<cell>_l2_mid.webp` | `2880 × 1440` | Transparent PNG/WebP |
| Parallax L3 Ground | `maps/<map>/<cell>_l3_ground.webp` | `3200 × 1440` | Transparent above horizon |
| Parallax L4 FG Framing | `maps/<map>/<cell>_l4_fg.webp` | `3200 × 1440` | Transparent center 80% |
| Armor Part (diffuse + mask) | `parts/<set>/<slot>.png` + `_mask.png` | `512 × 512` (scaled to slot) | Premultiplied RGBA + RGB mask |
| Weapon (diffuse + mask) | `weapons/<id>.png` + `_mask.png` | `512 × 1024` (pivot at hilt) | Premultiplied RGBA + RGB mask |
| Boss Sprite / Spine Atlas | `bosses/<id>/<id>.atlas` | `2048 × 2048` atlas | 4px extrusion, premultiplied |

### 6.2 Locked AI / Artist Style Prompts (Copy-Paste Ready)
> The inked-vector wording below is outdated (ADR 0005). For hero parts use `docs/hero-art/MUSE_PROMPT.md`; the map prompt is rewritten when the first map is painted.

- **Parallax Layer Template (Mid/Ground):**
  > `ROLE: 2D HD side-view MMORPG environment layer. STYLE: Crisp inked-vector medieval fantasy cel-shading, variable-weight dark indigo-black ink outlines (#120f1c), 3-step cel shading (vibrant base + cool-violet shadow + crisp top-left golden rim highlight). VIEW: Straight-on orthographic 2.5D side-view, horizon at 64% height. LAYOUT: Lower 32% is an uncluttered horizontal stone/earth walkable lane for characters. EXCLUDE: No characters, no monsters, no text, no UI, no watermarks, no foreground blockers over the walk lane.`
- **Paper-Doll Neutral Shading Armor Sheet Template (for `RecolorMaskShader`):**
  > `ROLE: Neutral grayscale-calibrated modular 2D fantasy armor sprite parts for real-time shader recoloring. STYLE: Crisp inked-vector fantasy, bold #120f1c variable-weight outer contours, clean 3-step cel shading calibrated at 60% neutral mid-grey base, 35% core shadow, 92% crisp specular highlight. VIEW: Orthographic 3/4 side-view facing right, separated modular parts on solid transparent background (cuirass, front/back pauldrons, gauntlets, greaves, helm, flowing cape, greatsword). EXCLUDE: No cast floor shadows, no background scenery, no text.`
