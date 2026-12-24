# System Architecture — Project Aethelore (2D Side-View Action MMORPG)

> **Phase 0 Deliverable** · Clean-room IP-safe architecture inspired by AdventureQuest Worlds (AQW).  
> **Dependency versions verified directly from `registry.npmjs.org` on 2026-12-23.**

---

## 1. Current Workspace Audit & Monorepo Migration Strategy

### 1.1 Existing Workspace State (Observed)
The workspace root currently contains an early single-package vertical slice (`package.json`, `vite.config.js`, `index.html`, `src/`, `server/`, `public/assets/backgrounds/`, `test/`, `research/`, `notes/`, `assets/`).

### 1.2 Target Monorepo Structure (Applied only after GATE 0 Approval)
```text
mmorpg-aqw/
├── pnpm-workspace.yaml           # apps/*, packages/*, tools/*
├── turbo.json                    # Build, typecheck, test, lint, asset-validate DAG
├── package.json                  # Root scripts & dev tooling (TS strict, Vitest, ESLint)
├── docker-compose.yml            # Local PostgreSQL 16 + Redis 7 (+ optional MinIO/R2 emulator)
├── docs/
│   ├── ARCHITECTURE.md           # System design, schema budgets, licensing, infra
│   ├── ART_DIRECTION.md          # HD Inked-Vector Visual Style Bible & shader rules
│   └── specs/
│       ├── COMBAT_FORMULAS.md    # 6 stats, 8 models, caps, mana models, auras, enhancements
│       ├── ASSET_SCHEMA.md       # Zod asset/map/recolor/Spine contracts + prompt pack
│       └── WORLD_AND_ECONOMY.md  # 5 biomes, 6 classes, rooms, quests, bank, merge, social
├── apps/
│   ├── client/                   # Vite + PixiJS v8 + Spine + React 19 + Tailwind v4 + Zustand + Rive
│   │   ├── src/
│   │   │   ├── engine/           # PixiJS v8 App, Parallax, Camera, VFX, MSDF damage, Audio
│   │   │   ├── spine/            # Paper-doll Skeleton manager, slot swapper, RecolorMaskShader
│   │   │   ├── net/              # Colyseus 0.18 SDK client, prediction, store bridge
│   │   │   ├── store/            # Zustand slices (self, target, party, chat, bag, quests, drops)
│   │   │   ├── ui/               # React 19 + Tailwind v4 + Rive badges/emblems HUD
│   │   │   └── preview/          # Phase 1 visual sandbox (/preview route)
│   │   └── public/assets/        # Built atlases, Spine/fallback rigs, parallax layers, Rive .riv
│   └── server/                   # Colyseus 0.18 Authoritative Server + REST Auth/Portal API
│       ├── src/
│       │   ├── rooms/            # ZoneRoom (Cell AoI via StateView), Party/Chat coordination
│       │   ├── systems/          # Combat loop, AI/Boss phases, Loot/Drops, Quest, Merge/Shop
│       │   ├── api/              # REST Guest-to-Account auth, character creation, health/metrics
│       │   └── redis/            # Presence, room directory, rate limiter, pub/sub whisper/guild
├── packages/
│   ├── shared/                   # Pure TS (zero DOM/Node IO): Zod schemas, combat math, game data
│   │   ├── src/combat/           # Deterministic stat models, caps, aura/DoT/crit, enhancements
│   │   ├── src/schemas/          # Zod validators for Map, Class, Skill, Item, Quest, Shop, Packet
│   │   └── src/data/             # Clean-room JSON/YAML definitions (5 maps, 6 classes, items)
│   └── db/                       # PostgreSQL + Drizzle ORM schema, migrations, atomic tx helpers
│       └── src/
│           ├── schema.ts         # accounts, characters, inventory, bank, quests, rep, guilds, blocks, reports
│           └── transactions.ts   # Anti-dupe locked inventory/bank/merge/gold transfers
└── tools/
    └── asset-pipeline/           # CLI validators: dimensions, RGBA recolor mask, atlas extrude, SHA-256 manifest
```

> **Decision needed at GATE 0:** Archive current prototype files into `_prototype-v1/` (preserving the 6 approved painted backdrops for reuse/reference) or clean-replace root during Phase 1 bootstrap.

---

## 2. Verified Pinned Dependency Matrix

| Layer | Package | Pinned Version | Peer / Runtime Notes (Verified) | License |
|---|---|---:|---|---|
| Renderer | `pixi.js` | `~8.24.0` | WebGPU / WebGL2 / Canvas fallback; satisfies `spine-pixi-v8` (`^8.16.0`) | MIT |
| Skeletal Rig | `@esotericsoftware/spine-pixi-v8` | **`~4.3.16`** | **Locked to 4.3.x branch** (peer: `pixi.js ^8.16.0`); Spine Editor exporter must match `4.3.x` | **Proprietary (Spine Runtimes License)** |
| UI Framework | `react`, `react-dom` | `^19.3.1` | Strictly decoupled HUD overlay | MIT |
| Styling | `tailwindcss`, `@tailwindcss/vite` | `^4.3.5` | CSS-first design tokens | MIT |
| State Bridge | `zustand` | `^5.1.1` | Non-React `getState()` / `subscribe()` bridge from Colyseus → React HUD | MIT |
| UI Micro-Anim | `@rive-app/react-canvas` | `^4.45.0` | Peer supports React `^19.0`; animated rank emblems, boss warnings, faction crests | MIT (runtime) / SaaS (Editor) |
| Game Server | `colyseus` | `~0.18.12` | Schema 5.0 (`setTimestep()`, no `client.id`, max 63 fields/Schema), `StateView` AoI | MIT |
| State Sync | `@colyseus/schema` | `~5.0.53` | Decorator-free `schema({...})`, ~2.4× faster encoder vs v4 | MIT |
| Client Net | `@colyseus/sdk` | `~0.18.10` | Matches Colyseus `0.18.x` wire protocol & prediction helpers | MIT |
| Validation | `zod` | `^4.6.7` | Runtime validation for all JSON game data & client intent payloads | MIT |
| Database | `drizzle-orm` + `pg` | `~0.45.4` + `^8.13.0` | Explicit SQL transactions (`FOR UPDATE`), aligns with Colyseus 0.18 ecosystem | Apache-2.0 / MIT |
| Cache/PubSub | `ioredis` | `^6.2.0` | Sessions, sliding-window rate limits, room directory, whisper/guild pub/sub | MIT |
| Monorepo/Test | `turbo`, `vitest`, `typescript` | `^2.11.17`, `^5.1.2`, `^5.8.0` | Strict mode (`noUncheckedIndexedAccess`, `exactOptionalPropertyTypes`) | MPL-2.0 / MIT / Apache-2.0 |

---

## 3. Core Architectural Invariants

### 3.1 Strict Separation: 60 FPS Simulation/Render vs React HUD
- **PixiJS Ticker Loop (`apps/client/src/engine/`)** NEVER triggers React renders directly.
- High-frequency transforms (`x, y, facing, animationState, projectile pos, particles, camera shake`) stay inside mutable engine refs updated from Colyseus patches and interpolated at 60–144 FPS.
- Low-frequency UI snapshots (`hp, maxHp, mp, cooldown timestamps, active auras, target summary, chat, bag, quests, drops`) push throttled updates into **Zustand slices** using shallow equality selectors so React re-renders only changed HUD widgets.

### 3.2 Authoritative Colyseus 0.18 Server & Cell-Scoped AoI
- **Room Topology:** One Colyseus `ZoneRoom` corresponds to one Map Instance (`<mapId>-<roomNumber>`, e.g., `citadel-hub-1`, `fracture-rift-9999`).
  - Public instances (`1..999`): auto-assigned by Redis Room Directory with per-map player cap (default `20` in hubs, `6–7` in combat/raid maps), auto-overflowing to `-2`, `-3`.
  - Private instances (`>= 1000`, e.g., `/join fracture-rift-9999`): directly addressable by solo/party without random joiners.
- **Cell-Level AoI (`StateView`):**
  - Colyseus 0.18 `StateView` filters `players` and `monsters` maps per client so each client **only receives state diffs for entities in its current `cellId`** — turning broadcast cost from `O(N_room^2)` into `O(N_cell^2)` and preventing client-side map-hacking of unseen rooms.
- **Colyseus Schema 5.0 63-Field Budget Rule:**
  - Never create a monolithic `PlayerSchema`. Split cleanly into composable sub-schemas (each ≤ 15 fields):
    - `PlayerSchema` (`sessionId`, `characterId`, `name`, `cellId`, `x`, `y`, `facing`, `level`, `classId`, `classRank`, `state`, `vitals`, `appearance`, `auras`)
    - `VitalsSchema` (`hp`, `maxHp`, `mp`, `maxMp`, `inCombat`, `resting`, `dead`, `targetId`)
    - `AppearanceSchema` (`bodyType`, `armorId`, `helmId`, `capeId`, `weaponId`, `petId`, `showHelm`, `showCape`, `showPet`, `colorBase`, `colorTrim`, `colorAcc`, `colorHair`, `colorSkin`, `colorEye`) — hex colors encoded as `uint32` (`0xRRGGBB`) for compact wire diffs!
    - `AuraSchema` (`id`, `name`, `kind`, `stacks`, `expiresAt`, `sourceId`)
  - Private player data (full inventory, bank, active quest progress, pending drop queue, exact gold/gems) syncs via targeted server messages (`client.send('self_sync', ...)`), never broadcast to other players.
- **Simulation Tick:** `this.setTimestep(100)` (10 Hz authoritative combat/AI/movement tick; client smoothly interpolates movement & predicts walk path along shared `walkmesh` polygon). Zero client-trust: client sends **intents only** (`move_to`, `cast_skill`, `select_target`, `equip_item`, `accept_drop`, `turn_in_quest`, `merge_craft`).

### 3.3 PostgreSQL Anti-Dupe & Concurrency Design (`packages/db`)
- Every inventory mutation (Drop accept, Shop buy, Merge craft, Bank deposit/withdraw, Quest reward, Trade) executes inside a **single PostgreSQL transaction** (`db.transaction`) using:
  1. `SELECT ... FROM characters WHERE id = $1 FOR UPDATE` (serialized per-character lock; for 2-player trades, always lock `min(charA, charB)` before `max(charA, charB)` to guarantee zero deadlocks).
  2. Server-side invariants checked inside the lock: `gold >= cost`, `gems >= cost`, `bagSlotsUsed < bagCapacity`, `unique` item not already in inventory **or** bank, `stack <= maxStack`.
  3. Idempotency key (`dropId` / `txId`) recorded or consumed atomically so double-click/packet replay cannot duplicate items or double-spend currency.
  4. Audit log table (`economy_ledger`) for currency/rare-drop mutations.

### 3.4 Auth & Guest-to-Account Upgrade
- New players enter frictionlessly via **Guest Session** (`POST /api/auth/guest` → creates `accounts(is_guest=true)` + signed HttpOnly session token + Redis session entry).
- Guest can upgrade in-place (`POST /api/auth/upgrade` with email/username + Argon2id password hash) **preserving the exact `account_id` and `character_id`** without losing progress, inventory, or active room session.

### 3.5 Blocks & Player Reports (`packages/db`)
- **Block** (`blocks`, up to `MAX_BLOCKED` = 100): ends the friendship and removes friend requests and guild invites between the two; guild membership is untouched. Friend requests and guild invites are refused in both directions, and the blocked player only sees the neutral `CANNOT_SEND`. Unblocking restores nothing.
- **Report** (`player_reports`): the same player once per 24 h, `REPORTS_PER_DAY` = 10 reports per 24 h. The evidence is the reported player's own chat lines as the server delivered them to the reporter, never client input. `reported_name` keeps the name at report time.
- **Retention:** `REPORT_RETENTION_DAYS` = 90; older rows are deleted with `purgeReports`. Deleting either character also deletes the report.
- **Privacy:** evidence includes private chat (whispers). Limit access to `player_reports` to the people who moderate, and do not copy its contents into logs or tickets.

There is no moderation UI; review with `psql`. Control characters are blanked so chat text cannot fake extra lines or drive the terminal. Times are in the session time zone.

Latest reports:

```sql
SELECT r.created_at,
       reporter.name   AS reporter,
       reported.name   AS reported_now,
       r.reported_name AS reported_then,
       r.reason,
       regexp_replace(r.note, '[[:cntrl:]]', ' ', 'g') AS note,
       (SELECT string_agg(
                 format('%s [%s] %s',
                        to_char(to_timestamp((e.line->>'sentAt')::numeric / 1000), 'MM-DD HH24:MI:SS'),
                        e.line->>'channel',
                        regexp_replace(e.line->>'text', '[[:cntrl:]]', ' ', 'g')),
                 E'\n' ORDER BY e.n)
          FROM jsonb_array_elements(r.evidence) WITH ORDINALITY AS e(line, n)) AS evidence
  FROM player_reports r
  JOIN characters reporter ON reporter.id = r.reporter_id
  JOIN characters reported ON reported.id = r.reported_id
 ORDER BY r.created_at DESC
 LIMIT 20;
```

Most reported players in the last 7 days, by distinct reporters:

```sql
SELECT c.name, count(DISTINCT r.reporter_id) AS reporters, count(*) AS reports
  FROM player_reports r
  JOIN characters c ON c.id = r.reported_id
 WHERE r.created_at > now() - interval '7 days'
 GROUP BY c.id
 ORDER BY reporters DESC, reports DESC
 LIMIT 20;
```

All reports about one name (current or at report time):

```sql
\set name 'PlayerName'
SELECT r.created_at, reporter.name AS reporter, reported.name AS reported_now, r.reported_name AS reported_then,
       r.reason, regexp_replace(r.note, '[[:cntrl:]]', ' ', 'g') AS note, jsonb_pretty(r.evidence) AS evidence
  FROM player_reports r
  JOIN characters reporter ON reporter.id = r.reporter_id
  JOIN characters reported ON reported.id = r.reported_id
 WHERE lower(reported.name) = lower(:'name') OR lower(r.reported_name) = lower(:'name')
 ORDER BY r.created_at DESC;
```

---

## 4. Licensing, Legal & Operational Cost Assessment (Production)

| Component | Dev / Internal Cost | Commercial Production Requirement | Risk & Mitigation |
|---|---:|---|---|
| **Spine 2D (`@esotericsoftware/spine-pixi-v8`)** | Free to evaluate | **Paid Spine Editor license required** (Essential ~$69 one-time or Professional ~$329+ one-time per seat; Enterprise if annual revenue > $500k) to legally distribute any app bundling Spine Runtimes | **High if overlooked.** Keep a clean `ICharacterRig` adapter interface so Spine 4.2/4.3 is the primary renderer while our Phase 1 vector/rig adapter remains a clean fallback or swap point. |
| **Rive (`@rive-app/react-canvas`)** | Runtime MIT ($0); Editor Free tier adds Rive splash screen | **Cadet ($9–17/mo)** or **Voyager ($32+/mo)** seat during asset authoring to export splash-free `.riv` files; zero runtime royalties | **Low.** Isolate Rive behind `<AnimatedBadge />` component with crisp SVG fallback when `.riv` assets are absent. |
| **Clean-Room IP Policy** | $0 | Zero Artix Entertainment names, `.swf` extracts, sprites, audio, or lore text | **Zero IP infringement risk.** All zones, factions, classes, items, and dialogue live in original data files under `packages/shared/src/data/`. |
| **Infra (Postgres + Redis + Cloudflare R2 + Node host)** | $0 local (`docker-compose.yml`) | ~$25–80/mo for small launch (Managed PG + Redis + R2 zero-egress CDN + 1–2 Colyseus instances) | Content-hashed immutable CDN asset URLs (`Cache-Control: immutable`) keep R2 bandwidth near-free. |

---

## 5. Trade-Offs & When NOT to Use This Stack

- **Why this stack:** Maximizes visual fidelity (PixiJS v8 WebGPU/WebGL2 + Spine mesh/IK + custom recolor shader + 5-layer Parallax) while keeping MMO server networking rock-solid (Colyseus 0.18 `StateView` AoI + Drizzle PG transactions + Redis pub/sub).
- **Trade-offs:** Higher initial engineering complexity than a single-process Node+Canvas demo (monorepo build graph, Postgres/Redis local Docker dependency, Spine licensing gate for commercial launch).
- **When NOT to use:** Pure single-player offline RPGs (no Colyseus/Redis needed), pixel-art tilemap platformers needing heavy client physics (Phaser/Godot fits better), or zero-budget commercial releases unwilling to purchase a single Spine Editor license (would replace Spine runtime with MIT-licensed procedural/DragonBones/PixiJS rig).
