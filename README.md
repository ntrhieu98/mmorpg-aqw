# Project Aethelore — 2D Side-View Action MMORPG

Clean-room, IP-safe **2D Side-View Action MMORPG** built for Web (desktop-first, responsive mobile ready) with **2×–4× HD inked-vector cel-shaded visuals**, **Spine 4.3 modular 20-slot paper-doll + GPU 6-channel hex recolor shader**, **5-layer biome Parallax**, and an **authoritative Colyseus 0.18 + PostgreSQL + Redis backend**.

---

## Play

```bash
pnpm install
pnpm start
```
Builds the game and serves it at `http://127.0.0.1:2567`. Set `PORT` to use another port. Without a database, characters last until the server stops: use Option B below to keep them.

---

## Development

### Prerequisites
- **Node.js** `>= 22` & **pnpm** `12.x`
- *(Optional)* **Docker Desktop** for PostgreSQL 16 + Redis 7 persistence

### Option A — Instant Local Dev (Zero-Docker In-Memory Fallback)
```bash
pnpm install
pnpm dev
```
Starts both **Colyseus 0.18 server** (`http://127.0.0.1:2567`) and **Vite + PixiJS v8 client** (`http://127.0.0.1:5173`) concurrently via Turborepo.

### Option B — Full Stack with PostgreSQL 16 & Redis 7
```bash
docker compose up -d
AUTH_SECRET="<your secret>" \
DATABASE_URL="postgres://aethelore:aethelore_dev_password@127.0.0.1:5432/aethelore" \
REDIS_URL="redis://127.0.0.1:6379" \
pnpm dev   # or: pnpm start
```
*(Tables are bootstrapped automatically on first server start via `DrizzlePgRepository.ensureSchema()`.)*

`AUTH_SECRET` signs the sign-in tokens. The server does not start without it when `DATABASE_URL` is set or `NODE_ENV=production`. Generate one with `openssl rand -hex 32` and keep the same value between restarts, otherwise players have to sign in again and guests without a password lose their character.

### Tests
`pnpm test` runs the database suite against the in-memory repository. Set `TEST_DATABASE_URL` to a disposable PostgreSQL database to run it there too.

### Useful URLs
| Endpoint | Purpose |
| :--- | :--- |
| `http://127.0.0.1:5173/` | Live MMORPG World (Guest auto-login + in-place Account Upgrade) |
| `http://127.0.0.1:5173/preview` | Phase 1 Visual Benchmark Sandbox (1 vs 20 Spine rigs, 100–200% zoom, VFX) |
| `http://127.0.0.1:2567/health` | Server health probe |
| `http://127.0.0.1:2567/metrics` | JSON runtime metrics (rooms, online players, tick quantiles, combat & rate-limit counters) |
| `http://127.0.0.1:2567/metrics/prometheus` | Prometheus text exposition metrics |

---

## Controls & Slash Commands

- **Movement:** Click walkmesh ground or `WASD` / Arrow keys
- **Targeting:** Click monster or `Tab` (cycle targets) · `Esc` (clear target / close modal)
- **Combat:** `1` Auto-Attack (walks to the target and keeps swinging until it dies, you walk away or you press `Esc`) · `2–5` Class Skills · `6` Crimson Vitality Tonic · `R` Rest (out of combat)
- **Audio:** `Music` and `Sound` buttons in the top right panel (synthesized in the browser, no audio files)
- **Panels:** `M` World Map · `I` Bag/Bank/Shop · `F3` Performance & Asset Cache Profiler (FPS, frame p50/p95, WebGL draw calls, VRAM, IndexedDB cache hits)
- **Chat Commands:**
  - `/join <map>` (public auto-overflow `-1`, `-2`) or `/join <map>-9999` (private solo/party instance)
  - `/goto <playerName>` · `/house`
  - `/w <player> <msg>` · `/p <msg>` · `/g <msg>`
  - `/dance` · `/wave` · `/grantgems 500` *(test currency grant; only when the server runs with `ENABLE_DEV_COMMANDS=true`)*

---

## Monorepo Architecture

```text
├── apps/
│   ├── client/          # Vite + PixiJS v8 + Spine 4.3 + GPU RecolorMaskShader + React 19 + Tailwind v4 + Zustand + Rive
│   └── server/          # Colyseus 0.18 (Schema 5.0 + StateView Cell AoI) + REST Auth + Redis Bus + Prometheus Metrics
├── packages/
│   ├── shared/          # Deterministic 6-stat / 8-model combat engine, hard caps, 4 mana models, Zod packet/asset schemas, 5-map / 6-class catalog
│   └── db/              # Drizzle PostgreSQL schema + row-locked anti-dupe transactions (bag/bank/merge/trade/drops)
├── tools/
│   └── asset-pipeline/  # 2x HD SVG->WebP/PNG rasterizer, 4px atlas extrusion, Spine 4.3 exporter, SHA-256 manifest & validator
└── docs/                # ARCHITECTURE.md, ART_DIRECTION.md, specs/{COMBAT_FORMULAS,ASSET_SCHEMA,WORLD_AND_ECONOMY}.md
```

---

## Adding Content via JSON + Asset Bundles (Zero Engine Code Changes)

All maps, classes, monsters, quests, items, shops, and merge recipes live in data catalogs validated by Zod.

### 1. Add a New Map Biome
1. **Export 5 HD Parallax WebP layers** (`2400×1080`) into `apps/client/public/assets/maps/<map-id>/`:
   - `l0_sky.webp` (opaque), `l1_far.webp`, `l2_mid.webp`, `l3_ground.webp`, `l4_atmo.webp`
   - Or add a theme entry in [`tools/asset-pipeline/src/parallax-biomes.ts`](tools/asset-pipeline/src/parallax-biomes.ts) and run `pnpm assets:build && pnpm assets:validate`.
2. **Register the Map JSON** in `WORLD_MAPS` inside [`packages/shared/src/data/world-catalog.ts`](packages/shared/src/data/world-catalog.ts):
   ```ts
   'frostpeak-citadel': {
     id: 'frostpeak-citadel',
     name: 'Frostpeak Citadel',
     biome: 'citadel',
     levelRange: 'Lv 20–30',
     publicCap: 6,
     startCell: 'Gate',
     startPad: 'Left',
     cells: {
       Gate: {
         id: 'Gate',
         title: 'Frozen Gate',
         walkmesh: [[50, 505], [1550, 505], [1560, 695], [40, 695]],
         pads: { Left: { x: 140, y: 605, facing: 1 }, Right: { x: 1450, y: 605, facing: -1 } },
         exits: [{ id: 'to_hub', label: '◀ Hearthspire', x: 90, y: 605, targetMap: 'citadel-hub', targetCell: 'Square', targetPad: 'Spawn' }],
         npcs: [],
         spawns: [{ monsterId: 'dread_skeleton', x: 980, y: 600 }],
       },
     },
   }
   ```
3. Immediately playable via `/join frostpeak-citadel`, World Map UI, and IndexedDB manifest caching without modifying `ZoneRoom` or `WorldScene`.

### 2. Add a New Class
1. Add an entry to `CLASSES` in [`packages/shared/src/data/world-catalog.ts`](packages/shared/src/data/world-catalog.ts) specifying:
   - `statModel` (one of the 8 server models, e.g. `LUCK_HYBRID`, `POWER_MELEE`)
   - `manaModel` (`WARRIOR_TANK` | `MAGE_CASTER` | `ROGUE_DODGE` | `HEALER_SUPPORT`)
   - `passiveRank4`, `passiveRank10`, and 5 `skills` (slots `1..5` with `unlockRank`, `cooldownMs`, `manaCost`, `applyDebuff` / `applySelfBuff`).
2. Server combat loop, Rank 1–10 progression, cooldowns, and React Class/Skill Bar UI pick it up automatically.

### 3. Add a New Equipment Item, Visual Set, or Merge Recipe
1. **Artwork (Drop-In Modular Parts):** Supply 2× HD diffuse + RGB recolor mask (`R=Base`, `G=Trim`, `B=Acc`, `A=Ink/Shade`) matching the 20 canonical Spine slots in [`docs/ART_DIRECTION.md`](docs/ART_DIRECTION.md) and [`docs/specs/ASSET_SCHEMA.md`](docs/specs/ASSET_SCHEMA.md), then run:
   ```bash
   pnpm assets:build
   pnpm assets:validate
   ```
2. **Item & Merge JSON:** Register visual slot mappings in [`packages/shared/src/data/preview-catalog.ts`](packages/shared/src/data/preview-catalog.ts) and economy properties (`storageTag: 'NORMAL' | 'ARCHIVE_FREE'`, `unique`, `maxStack`, `goldPrice` / `gemPrice`) + optional `MERGE_RECIPES` entry in [`packages/shared/src/data/world-catalog.ts`](packages/shared/src/data/world-catalog.ts).

---

## Verification & Measured Benchmarks

```bash
pnpm typecheck        # Strict TypeScript check across all 5 workspaces
pnpm test             # Vitest suite (combat caps, anti-dupe DB tx, auth/rate-limit/Prometheus)
pnpm build            # Production Vite build (code-split vendor chunks)
pnpm playthrough      # Bots play every quest with the weakest character allowed to take it (about 3 minutes)
pnpm load-test        # 30-bot concurrent Colyseus 0.18 single-room load test
pnpm assets:validate  # Spine 4.3, 4px extrusion, RGB mask pixel alignment & SHA-256 manifest audit
```

### Key Measured Results
| Metric | Result | Notes |
| :--- | :--- | :--- |
| **Typecheck & Unit Tests** | `0 errors · all pass` | Haste 50% cap, All-In DR 80% multiplicative cap, All-Out -90% floor, DoT non-crit, anti-dupe concurrency |
| **30-Bot Single-Room Load Test** | `p50: 0.07ms · p95: 0.46ms · max: 1.03ms` | 100ms tick budget (>200× headroom), 0 errors, Cell AoI verified (`20` vs `10`) |
| **Client Rendering & Draw Calls** | `17 draw calls/frame · 60 FPS (GPU)` | Measured in full 5-layer Hub scene; 15 FPS under CPU SwiftShader headless software rasterizer |
| **VRAM Bounding & Cache** | `100% IDB hit on warm reload · ≤ 10 biome textures` | SHA-256 manifest eviction + 2-biome LRU GPU texture cap (`~122.9 MB` est.) |
| **Vite Bundle Splitting** | `index.js: 1,587 kB → 242.8 kB (-84.7%)` | `69.9 kB gzip` app bundle with separate long-lived engine vendor chunks |
| **2-Context Live E2E** | `PASS · 0 browser errors` | Live hex recolor + gear sync across peers, co-op Boss kill + Drop Queue accept, Malakor Sanctum |
