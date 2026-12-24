# Handoff — Project Aethelore (`mmorpg-aqw`)

Written: `2026-12-24T07:06:11+07:00`
Every claim below was true at that timestamp but may have moved on — verify workspace files, build output, and running processes before acting. Note: workspace is **not** a Git repository (`git status` returned `not a git repository`).

## Workspace & Context
- Root: `/Users/hieunguyen/Documents/deepseek-harness/vibe-coding-workspace/mmorpg-aqw`
- Workspace rule: `AGENTS.md` requires loading the `router` skill first for any game-development task.
- Language convention: respond in Vietnamese (keep technical terms in English); keep code and code comments in English.
- Clean-room policy: zero Artix Entertainment `.swf` extraction, copyrighted names, or proprietary assets. Reference spec: `research/aqw-visual-reference.md`.
- Related existing docs (not duplicated here): `docs/ARCHITECTURE.md`, `docs/ART_DIRECTION.md`, `docs/specs/ASSET_SCHEMA.md`, `docs/specs/COMBAT_FORMULAS.md`, `docs/specs/WORLD_AND_ECONOMY.md`.

## What Was Completed This Session (Graphics Phase >95% HD Pass)
1. **AQW Wiki Visual Research**: saved clean-room visual comparison & rules in `research/aqw-visual-reference.md`.
2. **Initial Blind SVG Attempt (Replaced)**: rewrote `hero-svg-parts.ts`, `build-spine-skeleton.ts` (2-bone arms/legs, 3-bone cape, 2-bone hair, 25 slots), `parallax-citadel.ts`, `parallax-biomes.ts`, and `entity-svg-assets.ts`, then honestly flagged after visual inspection that hand-typed SVG coordinates looked too geometric (~15–25% of target quality). User approved switching to the highest-quality path (>95%).
3. **HD Raster Pipeline (Active)**:
   - 11 AI-generated clean-room source artworks saved in `docs/concepts/` (`target_hub_square.jpg`, `target_oakwood.jpg`, `target_sunspire.jpg`, `target_dreadkeep.jpg`, `target_fracture_rift.jpg`, `target_hero_vanguard.jpg`, `target_hero_arcanist.jpg`, `target_hero_dreadlord.jpg`, `target_monsters.jpg`, `target_monsters_extra.jpg`, `target_npcs.jpg`).
   - Added `tools/asset-pipeline/src/alpha-matte.ts` (border flood-fill matting, shadow strip, connected-component separation, 2px RGB edge decontamination, HSV discrete recolor-mask builder) and `tools/asset-pipeline/src/build-hd-assets.ts`, wired into `tools/asset-pipeline/src/build-assets.ts`.
   - Upgraded schema/validator: added `'entity'` asset kind in `packages/shared/src/schemas/asset.ts` and `tools/asset-pipeline/src/validate-assets.ts` (skips alpha check on `_portrait`).
   - Generated & validated **52 runtime assets** (`buildHash=f0efda595f91`): 5× `2400×1080` WebP biome stages (`l0_sky.webp` carries the painted stage; `l1–l4` carry alpha overlays/vignette/sunbeams/mist/rift glow), 3× HD hero bundles in `apps/client/public/assets/heroes/` (`_full.webp`, `_diffuse.png`, `_mask.png`, `_portrait.webp`), 6× HD monsters + 5× unique Town NPCs in `apps/client/public/assets/entities/`.
   - Legacy `apps/client/public/assets/spine/hero_base.*` remains intact and validated (`25 slots, 12 animations, 2 physics constraints, 2048x1024, extrude=4px, misaligned=0, pma:false`).
4. **Client Rendering & HUD Upgrades**:
   - `apps/client/src/spine/recolor-shader.ts`: fixed anti-aliasing bleed using `scaleMode = 'nearest'` and `step(0.5, ...)` on discrete RGB IDs; fixed stray `maskTexture` line inside `createHitFlashFilter`.
   - `apps/client/src/spine/paperdoll-rig.ts`: renders all 3 HD hero sprites (`vanguard`, `arcanist`, `dreadlord`) with live 6-channel GPU `RecolorMaskShader`, procedural motion curves for all 12 canonical animations, prestige aura ring, and `bundle.destroy()`.
   - `apps/client/src/engine/entity-sprites.ts`: loads entity WebP sprites via `Assets.load`, adds breathing squash/stretch + `triggerAttack()` lunge; scales `npc_pip` to `132`, `npc_garrick` to `208`, other NPCs to `196`.
   - `apps/client/src/engine/world-scene.ts` & `apps/client/src/engine/preview-scene.ts`: preload entity textures, pass `npc.id` into `createNpcSprite`, trigger monster attack lunge on `combat_event`, lock grounded stage layers to `parallaxX = 1.0`, call `this.bundle?.destroy()` on unmount.
   - `apps/client/src/ui/SkillIcons.tsx` (new) & `apps/client/src/ui/GameHud.tsx`: gothic-gold chrome, real cropped hero portraits (`vanguard`/`arcanist`/`dreadlord`), vector icons for slots 1–6, Rest heart button, full-width bottom purple XP + gold Class Rank CP bars.
   - `packages/shared/src/data/preview-catalog.ts`: added `offhand_dreadlord_buckler` to `weapon_dreadlord_runeblade`.

## Verification Snapshot (At Timestamp Above)
- `build-assets.ts` + `validate-assets.ts`: **PASS (52/52 files, `buildHash=f0efda595f91`)**.
- `./node_modules/.bin/tsc -p <pkg>/tsconfig.json --noEmit` (`packages/shared`, `tools/asset-pipeline`, `apps/client`, `apps/server`): **PASS (0 errors)**.
- `./node_modules/.bin/vitest run`: **PASS (3/3 files, 22/22 tests)**.
- `./apps/client/node_modules/.bin/vite build apps/client`: **PASS (2.19s)**.
- Visual scene composites inspected (via `sharp`, `1600×720`):
  - `/Users/hieunguyen/.gemini/antigravity-cli/brain/835d8dde-60bb-40a2-b31e-fbb91b0f2414/scratch/preview_hub_scene.png`
  - `/Users/hieunguyen/.gemini/antigravity-cli/brain/835d8dde-60bb-40a2-b31e-fbb91b0f2414/scratch/preview_oakwood_scene.png`
  - `/Users/hieunguyen/.gemini/antigravity-cli/brain/835d8dde-60bb-40a2-b31e-fbb91b0f2414/scratch/preview_raid_scene.png`
- Tooling note: in sandbox, `pnpm` failed reading `/Users/hieunguyen/Library/Preferences/pnpm/config.yaml`; invoking `./node_modules/.bin/tsx`, `./node_modules/.bin/tsc`, `./node_modules/.bin/vitest`, and `./apps/client/node_modules/.bin/vite` directly succeeded.

## Known Caveats & Unverified Areas
- **No live browser WebGL playtest yet**: Playwright is not installed in the repo (`/Applications/Google Chrome.app` is present). Shader recoloring live in WebGL, HUD wrapping, click-to-move, combat VFX, and Colyseus sync have not been visually verified in a live browser session.
- **Sera's floating mirror**: excluded by connected-component extraction on `target_npcs.jpg` (pose still reads cleanly). If wanted, merge small floating components inside `npc_sera`'s horizontal band in `build-hd-assets.ts`.
- **Minor mask speck**: `arcanist_mask.png` has a few magenta skin pixels touching the brim shadow edge; double-check visually during live Color Salon testing.
- **Hero rig trade-off**: currently full-body HD sprite + whole-body procedural animation + 6-channel HSV GPU recolor (zero seam gaps). Individual Spine bone swapping of helms/weapons/capes is currently NOT active on the HD sprite path (`showHelm`/`showCape`/`showPet` toggles in Salon won't visually hide pieces on the full-body sprite). If modular paper-doll piece-swapping is required later, author separate occluded part sheets and bind to `build-spine-skeleton.ts`.
- **AI provenance**: all 11 images in `docs/concepts/` came from `image-generator` (Nano Banana); record `source.kind` in manifest before any commercial release (e.g., Steam AI disclosure).
- **Audio**: zero SFX/BGM files exist yet.

## Prioritized Next Steps
1. **Live WebGL Smoke & Visual Check**: run server + client (`pnpm dev` outside sandbox if needed), test `/` and `/preview`, inspect Color Salon recolor on all 3 hero sets (especially `arcanist` brim & `dreadlord` obsidian wings), check HUD layout at `1280×720`, and fix any visual issues found.
2. **Phase 2 — Map**:
   - Key parallax layers and `lightsForBiome` in `apps/client/src/engine/world-scene.ts` by `cellId` (currently keyed only on `mapId`, so cells inside one map share one backdrop).
   - Replace `STD_WALK` / `STD_PADS` reuse in `packages/shared/src/data/world-catalog.ts` with per-cell walkmesh polygons matching the actual drawn floors.
   - Replace AABB `getWalkBounds` in `apps/server/src/rooms/ZoneRoom.ts` with shared `clampPointToWalkmesh` from `packages/shared/src/schemas/map.ts`.
   - Add missing cells (`Boss` cells for `sunspire-keep` and `dreadkeep`, plus `ForgeHall`, `Ruins`, `ThroneApproach`, `Shards` from `docs/specs/WORLD_AND_ECONOMY.md`), real doorway/archway exit sprites, cell transition fades, and minimap/cell diagram.
   - Optional: generate per-cell HD backdrops and restore multi-depth `L1/L2` cutouts if parallax depth between buildings is desired.
3. **Phase 3 — Gameplay**:
   - Fix **auto-attack loop**: `rt.autoAttackReadyAt` is written in `apps/server/src/rooms/ZoneRoom.ts` (~line 991) but never read in `simulationTick`.
   - Fix **out-of-range click**: clicking a far monster in `apps/client/src/engine/world-scene.ts` immediately fires `cast_skill(1)` → `OUT_OF_RANGE`; add auto-approach into skill range.
   - Fix **Forge perk damage**: `triggerForgePerks` in `ZoneRoom.ts` ignores `proc.bonusDamage` (affects `emberbrand`).
   - Add monster interpolation, facing, chase/leash, and distinct skill VFX/projectiles (currently `world-scene.ts` routes 6 skills to `spawnSpellBurst` with hex colors only) + combo callouts (`SHATTER!`, `EVISCERATE!`).
   - Share kill credit/XP/loot across living party members in the same cell (currently only `threatTable.keys()` receive credit, excluding pure Healers).
   - Persist character progress periodically and after boss kills / quest turn-ins / equip / enhance / class switch (currently only saved in `onLeave`). Add `temp_quest` cleanup, shop NPC proximity check, `/sell`, guild/friend/trade, real `/house`, and Web Audio SFX/BGM bus.

## Suggested Skills
- `router` (load first per workspace `AGENTS.md`)
- `web-game-playtest` (live browser WebGL verification & screenshots)
- `pixijs-rendering` (cell-scoped parallax, VFX projectiles, shader checks)
- `create-game-assets` (if generating per-cell backdrops, skill icons, or modular paper-doll part sheets)
- `level-design` (per-cell walkmesh polygons, exit pads, missing Boss cells)
- `rpg` (combat/party/drop/quest/persistence fixes)
- `surgical-patch` (focused bug fixes in `ZoneRoom.ts` and `world-scene.ts`)
