# Art Direction Bible — "HD Painted Fantasy"

> **Phase 0 Deliverable** · Visual System Contract for Project Aethelore.  
> Target: Rich hand-painted fantasy art on the heroic silhouettes and cutout bodies of classic 2D browser MMOs (ADR 0005), in **crisp 2K/Retina HD** with dynamic lighting, 5-layer Parallax, Spine 2D secondary physics, and real-time hex recoloring.

---

## 1. Visual System Axes (Concrete Rules, Zero Vague Mood Words)

| Axis | Strict Production Standard |
|---|---|
| **Master Resolution & Delivery** | Author source art at **2×–4× display scale** (character height ~512px master → ~128–160px logical on 1280×720 stage, razor-sharp at 200% zoom / Retina DPR 2). Runtime atlases exported as **premultiplied-alpha WebP (PNG fallback)** with **2px–4px edge extrusion padding** to eliminate haloing and atlas bleeding. |
| **Linework** | Thin dark brown contour, slightly heavier around the silhouette: about 1px at 120px display height. Interior forms are separated by paint, not by lines. **Never pure `#000000`.** |
| **Painted Shading (3 Steps)** | 1) **Base colour** → 2) **Warm shadow** → 3) **Sunlit highlight** from a warm key light at the upper left, plus a thin golden rim light. Visible brushwork inside each step, but the three steps must still read at game size. The far arm and leg get full colour and detail, never a dark silhouette. |
| **Proportions (Heroic Semi-Chibi)** | **4.6–5.0 heads tall**. Broad heroic shoulders/pauldrons (1.45× waist width), oversized readable gauntlets, boots, weapons (1.1–1.4× torso length), and sweeping capes/wings so every hero reads unmistakably in a 20-player room. |
| **Figure-Ground Separation** | Environments stay in **35–70% mid-value & controlled saturation**; active characters, monsters, telegraphs, and VFX claim the **darkest contours and brightest specular peaks (`90–100%`)**. Ground walkmesh stays low-noise so feet, shadows, target rings, and boss AoE telegraphs read instantaneously. |
| **Camera & Stage Space** | Logical viewport **1280 × 720** (16:9 desktop-first, responsive letterbox/expand for mobile). Straight-on orthographic 2.5D side-view; horizon sits at **62–66% height**; walkable ground band occupies the lower **30–34%** (`y ≈ 475..695` in 1280×720 space, constrained by per-cell `walkmesh` polygon). |

---

## 2. Modular Paper-Doll Skeleton Standard (Spine 2D `4.3.x`)

One universal rigged skeleton (`hero_base.skel` / `.json`) shared across Body Type A and Body Type B (sharing 100% of animations and equipment skins).

### 2.1 Canonical 20-Slot Draw Order (Back → Front)
| Order | Slot Name | Role & Runtime Toggle | Recolor Channels |
|---:|---|---|---|
| 1 | `aura_ground` | Ground target ring / prestige rune / buff halo (additive) | Glow hex / class |
| 2 | `pet_anchor` | Floating/grounded companion anchor (`showPet` toggle) | Optional |
| 3 | `cape_back` | Flowing cloaks, scarves, animated wings (`showCape` toggle) | Base / Trim / Acc |
| 4 | `hair_back` | Long rear hair locks (hidden by full-closed helms) | Hair hex |
| 5 | `weapon_offhand` | Off-hand shield, dagger, grimoire | Base / Trim / Acc |
| 6 | `arm_back` | Rear upper/lower arm + rear gauntlet | Armor + Skin |
| 7 | `shoulder_back` | Rear pauldron | Armor Base / Trim |
| 8 | `leg_back` | Rear thigh, greave, boot | Armor Base / Trim |
| 9 | `body_torso` | Cuirass, tunic, robe bodice, tabard | Base / Trim / Acc |
| 10 | `belt_hips` | Waist belt, buckle, sash, robe skirt front | Base / Trim |
| 11 | `leg_front` | Front thigh & armored knee | Armor Base / Trim |
| 12 | `boot_front` | Front armored greave & boot | Armor Base / Trim |
| 13 | `head_base` | Sculpted anime-fantasy head, ear, neck | Skin hex |
| 14 | `eyes` | Expressive brow + iris (supports blink & combat glare) | Eye hex |
| 15 | `mouth` | Idle neutral, battle shout, emote smile | Fixed ink/tone |
| 16 | `hair_front` | Bangs, crest locks (masked when closed `helm_overlay` active) | Hair hex |
| 17 | `helm_overlay` | Crowns, hats, visored greathelms (`showHelm` toggle) | Base / Trim / Acc |
| 18 | `shoulder_front` | Heroic front pauldron (pops silhouette) | Armor Base / Trim |
| 19 | `arm_front` | Front arm + gauntlet (holds main weapon bone) | Armor + Skin |
| 20 | `weapon_main` | Oversized heroic swords, staves, daggers, scepters, hammers | Optional mask / Fixed |

### 2.2 Secondary Physics & Constraints (Spine 4.2 Physics Constraints)
- **Physics-driven chains:** `cape_back` (3-bone chain, wind + velocity lag), `hair_back` (2-bone chain), `belt_sash` (2-bone chain), wing tips (subtle idle flap + combat flare).
- **IK Constraints:** Foot plant IK on `leg_front` / `leg_back` during `idle`, `cast_spell`, and `heavy_slam` so feet stay anchored on the walkmesh without sliding.

### 2.3 Canonical 12 Animations (60 FPS, Cross-Fade Mix Matrix)
**Base pose (painted heroes):** standing upright, legs nearly straight, far arm down, weapon hand in front of the near hip, blade tilted about 16° below horizontal, as in AQW. One-shots outside a fight leave this pose and return to it (`STANCE` in `apps/client/src/demo/knight-clips.ts`). New weapons are cut so that they show this tilt in the hand.

**Fight stance (painted heroes):** feet wide, knees bent, weapon up and forward, as in AQW. Attacks, casts and hits return to it (`GUARD` in the same file), and it is held for 4 s after the last blow. The 4 s are our own guess. Each weapon hold needs its own fight stance.

**One set of clips for everyone:** players, monsters and NPCs all play the clips in `apps/client/src/spine/humanoid-animations.ts`, with the same durations, strike time and hit flash. A character that exists only as one picture bends on the same skeleton (`rigs/flat-rig.ts`); do not add motion formulas for one character.

**Shared motions (decided 2026-12-25):**
- Stance and run are locked only after a second armor and a staff fit without a change to the skeleton.
- Every class uses the same seven skill motions: slash, thrust, spin, slam, forward shot, raise and cast, self-buff. Effects and colours make the skills differ.
- One hold per weapon type, in this order: one-handed (done), two-handed, staff, bow, daggers.
- Male and female heroes share the skeleton. Armor is painted once; a second chest is painted only where it is needed.
- Heads, hair and helms are painted at the sheet's size and worn at 125% (`HEAD_SIZE` in `knight-clips.ts`). That gives about 6 heads per body; the original has 4.5 to 5, but a larger head needs a broader body.

| Animation | Loop | Duration | Purpose / Mix Time (`0.12s` default) |
|---|---:|---:|---|
| `idle` | Yes | 1.6s | Breathing chest rise, gentle weapon sway, eye blink track |
| `walk` | Yes | 0.72s (not measured) | Smooth patrol stride inside hubs |
| `run` | Yes | 0.52s | Crisp combat/exploration movement with leaning torso & trailing cape |
| `auto_attack_1` | No | 0.42s (measured) | Snappy diagonal slash / bolt cast (mix-back `0.10s` to `idle`) |
| `auto_attack_2` | No | 0.42s (measured) | Reverse follow-through combo swing (alternates with `_1`) |
| `cast_spell` | No | 0.30s (measured) | Raised staff/hand channel with chest flare & anticipation frame |
| `heavy_slam` | No | 1.00s (not measured) | High anticipation jump/overhead cleave for Rank 5 / burst skills |
| `dodge_back` | No | 0.36s | Quick crouched sidestep/lean + afterimage trigger |
| `hit_react` | No | 0.28s | Additive track recoil + white hit-flash (never blocks movement) |
| `death` | No | 0.85s | Dramatic knee-drop collapse + weapon drop |
| `emote_dance` | Yes | 1.4s | Social town rhythm dance (`/dance`) |
| `emote_wave` | No | 1.0s | Friendly greeting wave (`/wave`) |

Measured means timed on AQW footage; the source is named in `knight-clips.ts`. The live game still uses its older clips and durations until it gets the painted hero.

---

## 3. Custom Color Shader (`RecolorMaskShader`)

Allows real-time 6-channel hex customization (`Base`, `Trim`, `Accessory/Glow`, `Hair`, `Skin`, `Eyes`) across all players in a room **without duplicating textures**.

### 3.1 Dual-Texture Input Convention
1. **Diffuse / Shading Texture (`uTexture`)**: Neutral grayscale-calibrated shading map + baked dark ink outlines + specular highlights (stored as premultiplied RGBA). Non-recolorable pixels (metal glint, baked leather, fixed FX) have `mask.rgb == (0,0,0)` and pass through untouched!
2. **Recolor Mask Texture (`uMaskTexture`, exact same UV coordinates in paired atlas)**:
   - `mask.r` (0..1): Weight for **Base Color** (`uColorBase`)
   - `mask.g` (0..1): Weight for **Trim Color** (`uColorTrim`)
   - `mask.b` (0..1): Weight for **Accessory / Glow Color** (`uColorAcc`)
   - `uInkPreserve`: Pixels whose luminance falls below `0.18` preserve original tinted ink (`#120f1c`) so bright hex colors (e.g., `#FFFFFF` or `#FFFF00`) **never wash out linework**!

### 3.2 Blend Math (Preserving 3-Step Cel Shading & Specular)
For each pixel (un-premultiplied `rgb = tex.rgb / max(tex.a, 1e-4)`):
- Compute `maskSum = clamp(m.r + m.g + m.b, 0.0, 1.0)`.
- Compute blended target color: `target = (m.r * uBase + m.g * uTrim + m.b * uAcc) / max(maskSum, 1e-4)`.
- **Ink & Highlight-Safe Shading:**
  - Luminance `L = dot(rgb, vec3(0.299, 0.587, 0.114))`.
  - Below `0.55` (ink + core shadow): multiply `target * (L / 0.55)` with subtle cool shadow shift, keeping ink near `L < 0.16` almost pure original ink.
  - Above `0.78` (rim/specular): `mix(target, vec3(1.0), (L - 0.78) / 0.22 * 0.75)` so highlights stay crisp white-gold even on dark hexes like `#1a1a24`!
- Output premultiplied: `vec4(finalRgb * tex.a, tex.a)`.

### 3.3 PixiJS v8 Dual-Backend Requirement (GLSL ES 3.00 + WGSL)
- Per PixiJS v8 filter rules: `GlProgram.from({ vertex: defaultFilterVert, fragment: recolorFragGlsl })` for WebGL2 **and** `GpuProgram.from({ vertex, fragment: recolorWgsl })` for WebGPU, avoiding per-pixel branches (`mix`/`smoothstep`/`clamp` only).
- **Atlas Batching Optimization:** Uniforms (`uColorBase`, `uColorTrim`, `uColorAcc`, `uHitFlash`) bind per-character container filter or custom Spine Mesh Shader; Phase 1 benchmarks 20 recolored characters on screen at ≥ 60 FPS!

---

## 4. 5-Layer Parallax, Lighting, Combat Juice & MSDF Typography

### 4.1 5-Layer Parallax Cell Architecture
| Layer | Parallax Factor (`X`) | Content & Visual Role |
|---|---:|---|
| **L0 — Sky & Gradient** | `0.05` | Atmospheric sky dome, sun/moon/rift glow, drifting clouds |
| **L1 — Far Silhouette** | `0.20` | Distant mountain ridges, castle spires, floating rift islands (low contrast) |
| **L2 — Mid Architecture/Props** | `0.55` | Town inns, forge, stone ruins, crypt vaults, banners, animated torchlight |
| **L3 — Playable Stage + Walkmesh** | `1.00` | Walkable ground floor, ground telegraphs, depth-sorted (`zIndex = y`) Players, NPCs, Monsters, Drops |
| **L4 — Foreground Occlusion & Lighting** | `1.18` | Subtle framing foliage/arch edges (never obscuring walkmesh), drifting motes/embers, additive 2D light shafts, subtle vignette |

### 4.2 Combat Juice & Accessibility Contract
- **Hit-Stop:** `35ms` normal heavy skill, `50ms` Crit/Boss slam (local visual animation pause ONLY — never freezes authoritative server or drops player input!).
- **Camera Micro-Shake:** Trauma-squared (`trauma * trauma * maxOffset`) decaying in real time (`decay = 2.0/s`), 0–100% slider + Reduce Motion toggle.
- **White Hit-Flash:** 80ms additive white/warm flash uniform on struck entity (capped ≤ 3 flashes/s for WCAG 2.3.1 compliance, with Reduce Flashing option).
- **Slash & Spell Ribbons:** PixiJS `MeshRope` / ribbon trails sweeping along weapon arcs + additive particle emitters.
- **MSDF Floating Combat Numbers** (crisp at every zoom/scale, outline `#120f1c`):
  - Normal Hit: **White** `#F7F9FF` (18px)
  - Critical Hit: **Gold** `#FFD84D` (26px, sunburst icon + back-out scale pop)
  - Heal / HoT: **Emerald** `#5CFFA1` (20px, `+` prefix)
  - DoT Tick: **Violet** `#C57BFF` (16px)
  - Mana Gain: **Azure** `#56C2FF` (15px, `+MP`)
  - Dodge / Miss: **Silver-Grey** `#B5BECE` (17px, italic)

---

## 5. Five-Biome Signature Palettes

| Biome (`/join`) | Archetype | Ink Tone | Sky / Ambience | Accent / Light | Ground Walkmesh Tone |
|---|---|---:|---|---|---|
| `citadel-hub` | Cozy medieval hub (Battleon) | `#16121f` | Sunlit azure `#68b2e8` → warm cream | Crimson banners `#c43333`, gold `#f2c252`, forge glow | Warm sunlit cobblestone `#cbb897` |
| `oakwood-trail` | Starter woodland (Oaklore) | `#0e1714` | Golden morning sunbeams, lush teal | Emerald foliage `#2d7a47`, amber mushrooms | Earthy trail & mossy edge `#8c7656` |
| `sunspire-keep` | Order / Good citadel (Swordhaven) | `#141624` | High crisp cobalt sky, golden clouds | Royal blue `#2d63d6`, alabaster stone `#e6e2d6`, radiant gold | Polished white-marble pavers `#d4d0c5` |
| `dreadkeep` | Evil / Shadow fortress (Shadowfall) | `#150e21` | Eclipse indigo `#1c1433`, pale moon | Obsidian `#252038`, ghostly cyan `#3ff0dc`, violet `#8e52ff` | Cracked slate flagstones `#464359` |
| `fracture-rift` | Chaos raid realm (Chaos Rift) | `#1a0d1f` | Torn magenta-crimson storm `#3d1236` | Chaos neon violet `#c94dff`, corrupted crimson `#ff385c`, unstable gold | Fractured obsidian floating causeway `#2e2036` |
