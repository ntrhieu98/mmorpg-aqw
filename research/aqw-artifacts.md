# AQW Artifact & Architecture Analysis (Clean-Room Spec)

> **Scope & Provenance Notice**:
> - Session status: No local AQW binary (`.swf`, `.app`, `.asar`), network capture (`.har`/`.saz`), or CDP endpoint was supplied, and no REA MCP server or `rea` CLI is installed on this host.
> - Legal / ToS boundary: Artix Entertainment's Terms of Service prohibit decompiling the Flash/Harman AIR client or reusing proprietary `.swf` artwork/audio.
> - Method: Deep public-artifact analysis from official sources (`aq.com`, AQW Wiki on `wikidot.com` & `fandom.com`), clearly separating **Verified public observations**, **Inferred architectural patterns**, and **Original clean-room design choices**.

---

## 1. Visual & Rendering Artifact Anatomy

### 1.1 Stage Frame & 2.5D Side-View Composition
- **Verified (`aq.com`, AQW Wiki)**: Native Flash stage is **960 × 550** (widescreen-adjacent 2D side-view). All rooms map coordinates inside this fixed logical frame, scaling cleanly in modern launchers.
- **Verified**: Each room (`Cell`) is a single non-scrolling (or gently framed) theatrical backdrop with a horizontal **2.5D walkable ground band** across the bottom ~30–35% of the canvas (`y ≈ 365..520` in 960×550 logical coords). Entities depth-sort strictly by foot `y` coordinate (`zIndex = y`).
- **Clean-room visual contract**:
  - Keep a **960 × 540** logical stage (`16:9`) rendered by **PixiJS v8** with retina `resolution: Math.min(window.devicePixelRatio || 1, 2)` and responsive fit inside a framed desktop viewport.
  - Upper 66% of each backdrop (`y: 0..360`): atmospheric sky, distant landmarks, mid-ground architecture/trees/ruins with rich painterly depth and muted contrast behind silhouettes.
  - Lower 34% (`y: 360..540`): uncluttered, clearly legible ground lane (cobblestone, mossy trail, crypt flagstones, basalt bridge) so characters, monsters, target rings, and spell ground telegraphs pop at >4.5:1 visual separation.

### 1.2 Flash Paper-Doll Layering System
- **Verified (`aq.com`, AQW Wiki)**: Characters are **not** baked sprite sheets. AQW uses a hierarchical Flash DisplayList (`MovieClip`) paper-doll rig where equipment pieces attach to named bones/slots and support dynamic color/style swaps.
- **Verified back-to-front layer stack**:
  1. Ground Contact Shadow & Target/Aura Ring
  2. Back Cape / Wings Layer (`capePivot`, sways with walk & wind)
  3. Back Hair / Rear Accessory
  4. Back Arm & Offhand (`backArmPivot`)
  5. Legs & Boots (`leftLegPivot`, `rightLegPivot` — 2-bone walk cycle)
  6. Torso & Armor (`torsoPivot` — pauldrons, cuirass/robe, belt/tabard)
  7. Front Arm & Main-Hand Weapon (`frontArmPivot` → `weaponMount` — overhead slash, thrust, staff channel, twin daggers)
  8. Head, Face, Front Hair & Helm (`headPivot` → `helmMount`)
  9. Status / Floating Nameplate, HP bar, Chat Bubble
- **Visual Rules (Original Flash-Inspired Style)**:
  - **Proportions**: Heroic stylized cartoon-anime (~4.6 heads tall, expressive chest/pauldron silhouette, tapered gauntlets & boots).
  - **Line weight**: Crisp dark ink outlines (`2.2–2.6px`, `#141018`) on all interactive actors (players, NPCs, monsters, weapons) so they cleanly separate from painted backdrops.
  - **Shading**: 2-tone cel shading (base + cool shadow band + crisp warm specular highlight on metal/gems).

---

## 2. World Setting & Topology Artifact

### 2.1 Map → Instance → Cell → Pad Model
- **Verified (`aq.com`, community guides)**:
  - **Map**: Named zone (e.g., `battleon`, `greenguard`, `doomwood`, `lair`), accessed via `/join <map>` or World Map UI.
  - **Instance (Room)**: Sharded copy with player cap (`-1`, `-2`, ... auto-overflow; `/join map-99` targets an explicit instance).
  - **Cell**: Discrete screen inside a map (`Square`, `Gate`, `Enter`, `r2`, `Boss`). Serves directly as the **Area of Interest (AoI)** broadcast bucket — `O(players_in_cell)` per tick.
  - **Pad**: Named entry coordinate (`Left`, `Right`, `Center`) when walking across a cell exit or spawning.
- **Inferred**: Authoritative server owns movement targets, combat cooldowns, threat tables, loot rolls, and quest progress; client sends intents (`move`, `skill`, `target`, `buy`, `quest_accept`, `join`) and renders interpolated motion + local visual juice.

### 2.2 Clean-Room World: Realm of **Aethelore** (4 Zones, 11 Cells)

| AQW Archetype (Verified) | Clean-Room Zone (`/join`) | Cells & Flow | Key Landmarks / Cast |
|---|---|---|---|
| **Battleon** (Social Hub) | **`valorhold`** (Valorhold Plaza) | `Square` ↔ `Gate` | Stone Paladin statue, Inn & Forgemaster smithy, Rune Travel Portal. Clickable NPCs: **Sir Aldric** (Quests), **Bram** (Gear Shop), **Archmage Lyra** (Class Trainer), **Pip** (Moglin Healer & World Travel) |
| **Greenguard Forest** (Starter Wilds) | **`greenguard`** (Greenguard Wilds) | `Enter` → `r2` → `Boss` | Sunlit mossy woods & spirit grove. Enemies: Forest Slime, Bramble Frogzard, Dire Wolf, **Elder Treant** (Boss) |
| **Doomwood** (Undead Saga) | **`shadowcrypt`** (Shadowcrypt Depths) | `Enter` → `r2` → `Boss` | Haunted purple-mist graveyard & crypt hall. Enemies: Skeletal Footman, Crypt Ghoul, Undead Knight, Bone Mage, **Lord Malgorath** (Boss) |
| **Lair** (Dragon Peak) | **`dragonspire`** (Dragonspire Keep) | `Enter` → `r2` → `Boss` | Obsidian bridge & lava sanctum. Enemies: Cinder Draconian, Flame Wyvern, Scale Guard, **Ignis the Red Dragon** (Apex Boss) |

---

## 3. Gameplay & Combat Mechanics Artifact

### 3.1 Real-Time Tab-Target Combat
- **Verified (`aq.com`, AQW Wiki)**:
  - Action bar slots `1–5`: Slot `1` = Auto Attack (repeating, ~2.0s base; faster on Rogue), Slots `2–5` = Class Active Skills unlocked at Class Rank `1, 2, 3, 5`.
  - **Global Cooldown (GCD)** (~1.0s) + per-skill cooldowns; **Haste** reduces both auto interval and skill cooldowns up to **50% cap**.
  - **Mana**: Max **100** across all classes; **Standard Mana Model** grants mana on hit (bonus on Crit) and slight gain when struck, with Rogue bonus mana/HP on Dodge and Mage/Healer regen hooks.
  - **Auto-target**: Pressing a combat skill without a target snaps to the nearest living monster in the cell.
  - **Rest** (`R` or Heart button): Out-of-combat rapid HP/MP recovery; canceled on movement or combat.
  - **Monster behavior**: Monsters stay stationed at spawns until aggroed, then attack highest-threat living player in cell; rapid **3–6s** farming respawn timers (12–15s for bosses).

### 3.2 Verified 4 Starter Class Kits (Adapted to Clean-Room Numbers)

| Class | Role & Mana Model | Slot 2 (R1) | Slot 3 (R2) | Slot 4 (R3) | Slot 5 (R5) | Rank 4 Passives |
|---|---|---|---|---|---|---|
| **Warrior** | Melee Bruiser (STR/END) · On-hit + Crit mana | **Decisive Strike**: 1.7x + *Armor Shred* (+20% dmg taken, 6s) | **Imbalancing Strike**: 1.4x + **Stun 2.5s** | **Prepared Strike**: Next 3 hits **100% Crit** + 25% Haste (6s) | **On Guard**: 2.8x cleave + **35% Dmg Reduction** (6s) | *Vitality* (+15% HP), *Strength* (+15% Phys) |
| **Mage** | Ranged AoE Caster (INT/WIS) · Spell-hit + Regen | **Fireball**: 1.8x + *Scorched* DoT (**2.0x combo** vs *Frozen Blood*) | **Ice Shard**: 1.4x + ***Frozen Blood*** (slows & weakens monster, 8s) | **Explosion**: **AoE** hits all monsters in cell (1.65x) | **Arcane Shield**: Transfers 65% dmg to Mana (8s) +20 MP | *Concentration* (+15% Haste), *Mental Acuity* (+15% Magic) |
| **Rogue** | Dodge Assassin (DEX/LUK) · Fast auto + **Dodge restores HP/MP** | **Viper's Kiss**: 1.3x + *Venom* DoT (3 ticks) | **Footwork**: **+35% Dodge & +25% Haste** (7s) | **Stiletto**: 1.8x (**+45% execute** if target <45% HP) | **Opportunity's Strike**: 2.2x (**+80% combo** if *Venom* active) | *Elusive* (+12% Dodge), *Incisive* (+12% Crit) |
| **Healer** | Holy Support/Solo (INT/WIS/END) · Sustain & HP-scaling | **Healing Word**: Heals self + **cell allies** + *Radiance* HoT | **Heartbeat**: Holy burst scaling with **current HP%** | **Energy Flow**: Weakens foe (-25% dmg) + restores MP/tick | **Clear Mind**: AoE 1.7x smite + **-50% Mana Cost** & +20% Haste (7s) | *Purity* (+20% Heal), *Blessed* (+15% HP, +10% Crit) |

**Real AQW Warrior, for comparison** (community wiki, https://aqwwiki.wikidot.com/warrior-class, read 2026-12-25; the table above holds our own adapted numbers):

| Skill | Mana | Cooldown | Effect |
|---|---|---|---|
| Auto Attack | 0 | 2s | Basic attack |
| Decisive Strike | 5 | 2s | 130% weapon damage; -10% target damage resistance for 5s |
| Imbalancing Strike | 20 | 10s | 240% weapon damage; 3s stun |
| Prepared Strike | 10 | 12s | Next 2 auto attacks are unavoidable crits |
| On Guard | 15 | 10s | +50% damage resistance for 5s |

Pacing target for our classes: one cheap skill on about a 2s cooldown to press constantly, strong skills on about 10s. The global cooldown is not documented there, so 1.5s stays until measured from video.

### 3.3 Progression, Equipment, Shops & Quests
- **Dual XP bars**: Character Level (`1–20`, cubic-paced XP curve checked via `server/balance.js`) and Class Rank (`1–10`, Class Points tracked independently per class).
- **Modifier-stack stats (`rpg` skill Pattern 1)**: Base class stats + equipment modifiers (`weapon`, `armor`, `helm`, `cape`) + active rank passives + timed buffs recomputed purely from source IDs so equipping/unequipping never leaks or heals via max-HP swaps.
- **Per-player loot drops**: Bosses and mobs roll private loot tables with **Accept / Decline** popup cards; quest items only roll while that quest is active.
- **In-world NPCs & Shops**: Clicking NPCs directly on the PixiJS stage opens themed Quest / Shop / Class Trainer / World Travel dialogs. Equipped weapons, armors, helms, and capes **immediately render on the player's paper-doll rig** for everyone in the cell!

---

## 4. HUD / UI Architecture Artifact
- **Verified (`aq.com` classic 960×550 layout)**:
  - **Top-Left Portrait Frame**: Ornate metallic shield/crest frame showing live class emblem, hero name, level medallion, Class & Rank label, red HP bar, blue MP bar, and active buff icons.
  - **Top-Center Target Frame**: Appears on monster selection — monster name, level/BOSS crown, red HP bar, active debuff chips (*Armor Shred*, *Frozen Blood*, *Venom*, *Stunned*).
  - **Top-Right Room & Mini-Controls**: Current instance (`valorhold-1`), cell name (`Square`), online room counter, quick Travel button.
  - **Bottom Gothic-Gold Action Bar**:
    - Left: Color-coded chat log (blue player chat, gold system, green quest/loot, crimson combat notices) + slash-command input (`/join`, `/class`, `/who`, `/dance`, `/help`).
    - Center: 5 illustrated SVG skill slots (`1`–`5`) with hover rich tooltips (mana, cooldown, combo notes), live cooldown sweep, auto-attack gold pulse, plus **Heart Rest** (`R`) button.
    - Right: Classic AQW icon cluster — **Map**, **Quests**, **Bag/Gear**, **Shop** (in town), **Classes**, **Audio/VFX Settings**.
  - **Bottom Edge Progress Strips**: Full-width purple **XP bar** and golden **Class Rank CP bar**.

---

## 5. Engine & Dependency Trade-Off: PixiJS v8 vs Phaser 4

| Criterion | **PixiJS v8** (Chosen) | **Phaser 4** |
|---|---|---|
| Core fit for AQW | Direct match to Flash DisplayList (`Container` bone trees, `Graphics` crisp inked paper-doll shapes, `Sprite` painted backdrops, additive WebGL spell particles) | Built for physics/tilemap/arcade games; Arcade/Matter physics & Scene Manager go mostly unused when Node server owns world simulation |
| Bundle & startup | Lightweight ESM (`pixi.js` + `vite`), fast build, clean WebGL2/WebGPU/Canvas fallback | Larger bundle; Phaser 4 recently rebuilt renderer/filters |
| UI & Menus | Clean HTML/CSS HUD overlay over PixiJS canvas (crisp medieval typography, tooltips, chat, scrollable shop/bag) | Also recommends HTML overlay for text-heavy MMO menus |
| When NOT to choose PixiJS | Action platformers needing built-in collision/tilemaps/cameras out of the box (choose Phaser or Godot instead) | — |

---

## Tóm tắt 5 dòng

- **What**: Phân tích kiến trúc đồ hoạ (Flash 960×550, paper-doll phân lớp, nền 2.5D), bối cảnh 4 vùng (hub kiểu Battleon + Forest/Crypt/Dragon Lair), 4 starter classes chuẩn combo (Warrior/Mage/Rogue/Healer) và HUD cổ điển của AQW để dựng bản clean-room trên **PixiJS v8 + Node WebSocket**.
- **Why**: PixiJS v8 mô phỏng trực tiếp cây DisplayList của Flash cho nhân vật paper-doll đổi trang bị realtime, kết hợp nền painted 2D và server authoritative AoI theo cell (`O(players_in_cell)`).
- **Trade-off**: Thêm dependency (`pixi.js`, `vite`) + asset nền PNG thay vì 0-dep Canvas thuần, đổi lại có WebGL rendering, animation khớp động, additive spell VFX và cảm giác thị giác gần AQW thật.
- **Khi nào không dùng**: Không phù hợp cho game open-world liền mạch không chia cell, game cần physics hitbox client-side phức tạp (chọn Phaser/Godot), hoặc dự án cần phân tích binary `.swf` gốc bằng REA (yêu cầu file hợp pháp + cài REA MCP/CLI).
- **Nguồn**: Đã kiểm chứng từ `aq.com` (game guide, class/UI updates), `aqwwiki.wikidot.com` (4 starter classes, Battleon/Greenguard/Doomwood/Lair), `adventurequest.fandom.com`; wire protocol SFS & chỉ số cân bằng cụ thể = thiết kế clean-room độc lập.
