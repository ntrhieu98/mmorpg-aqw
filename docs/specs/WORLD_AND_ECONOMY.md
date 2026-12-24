# World, Classes, Economy & Social Spec (Vertical Slice)

> **Phase 0 Deliverable** · Original setting (**Realm of Aethelore**).

---

## 1. World Structure & Room Instancing

### 1.1 Navigation & Instancing Rules
- **Map → Cell → Pad:** Every map contains 2–4 linked cells (`Enter`, `Square`, `r2`, `r3`, `Boss`). Crossing an exit trigger moves the player to `(targetMap?, targetCell, targetPad)` with zero full-page reload.
- **Slash Commands & Instance Allocation:**
  - `/join <map>`: Server queries Redis Room Directory for lowest public room `<map>-1`, `<map>-2`, ... with `players < map.publicCap` (20 for hubs, 6 for combat zones, 7 for raids).
  - `/join <map>-<N>`: If `N < 1000`, joins/creates public room `<map>-N`; if `N >= 1000` (e.g., `/join fracture-rift-9999`), creates a **private instance** hidden from auto-fill (joinable only by exact room number or `/goto <player>` from party/friends!).
  - `/goto <player>`: Teleports to a friend/party member's room & cell (unless target is in a locked boss room or full instance).
  - `/house`: Teleports to the player's own private hub room (`citadel-hub-<number derived from the character id>`), the same one every time. Friends can join with that number or `/goto`.
- **Movement:** Click-to-move along `walkmesh` polygon (shortest clamped point inside polygon) + optional `WASD` movement, client-predicted & reconciled with server 10 Hz tick.

### 1.2 Regions
| Map ID | Name | Levels | Cells | Enemies |
|---|---|---|---|---|
| `citadel-hub` | **Hearthspire Plaza** | Safe hub (cap 20) | `Square`, `SanctumGate` | None. NPCs: Captain Rowan (quests), Sera (color salon), Vaultkeeper Orin (bank), Garrick (merge shop), Pip (inn and travel). |
| `oakwood-trail` | **Oakwood Trail** | 1–10 | `Enter`, `Glade`, `Boss` | Verdant Slime, Briar Goblin, Blightbark Stalker; mini-boss Gnarlroot Warden. |
| `saltwind-harbor` | **Saltwind Harbor** | 5–11 | `Docks`, `Shoals`, `Wreck` | Brine Slime, Gullwrack Corsair; mini-boss Morrow, the Drowned Captain. |
| `sunspire-keep` | **Sunspire Keep** | 10–20 · Order | `Gate`, `Courtyard` | Rogue Automaton. |
| `sunscar-dunes` | **Sunscar Dunes** | 11–17 | `Approach`, `Tombs`, `Throne` | Sirocco Raider, Tomb Guardian; mini-boss Oszurath, the Sandbound King. |
| `dreadkeep` | **Dreadkeep Bastion** | 15–25 · Shadow | `Bridge`, `Ossuary` | Dreadkeep Revenant. |
| `frostveil-pass` | **Frostveil Pass** | 17–22 | `Trailhead`, `Icefall`, `Glacier` | Rimeglass Jelly, Rime Revenant; mini-boss Hoarbark. |
| `emberfall-caldera` | **Emberfall Caldera** | 22–30 · Raid | `Rim`, `Forgeway`, `Crucible` | Ember Ooze, Cinderbound Knight; raid boss Pyraxis. |
| `fracture-rift` | **The Fracture Rift** | 25–30 · Raid | `Threshold`, `Sanctum` | Dreadkeep Revenant; raid boss Malakor, Architect of the Fracture. |

### 1.3 Oakwood Trail (levels 1–10)
The forest is sick: trees rot from the root and beasts turn aggressive. A strange shard sits in the roots of the Gnarlroot Warden, and its trail leads to Saltwind Harbor.

**NPCs:** Captain Rowan (hub), Tobin Reed (peddler, `Enter`), Maren Holt (ranger captain, `Glade`), Ysolde Fenn (scholar, `Glade`).

**Story quests** (one chain, soloable, taken and turned in by talking):

| # | Quest | Level | Objective | Set reward |
|---|---|---|---|---|
| 1 | A Word from the Captain | 1 | Talk to Maren | |
| 2 | Oakwood Trail Patrol | 1 | Kill slimes, collect goblin fangs | |
| 3 | Rot at the Root | 3 | Collect rot samples | Oakwarden Band |
| 4 | Thin the Warband | 4 | Kill goblins | Oakwarden Cloak |
| 5 | Bark and Bite | 5 | Kill blightbark stalkers | |
| 6 | Splinters of Light | 6 | Collect shard slivers | Oakwarden Jerkin |
| 7 | What the Scholar Knows | 7 | Talk to Ysolde | |
| 8 | Heart of the Hollow | 8 | Defeat the Gnarlroot Warden | |

Required kills plus story XP take a new character to level 10. Sunspire's first quest still requires only quest 2, so older characters stay unlocked.

**Side quests** (Tobin): Special Delivery, Slightly Chewed; Sap for the Stall; Cold Call. **Daily:** Keep the Trail Clear (from the quest list).

**Oakwarden set:** the Cleaver (level 8) drops from the Warden. The other three pieces come from quests and also drop from the Warden at 10%, because a turn-in with a full bag loses the reward.

### 1.4 Worn Gear Stats
Armor, helm and cape add max HP and reduce damage taken, growing with level requirement and rarity. A full set tops out at 12% HP and 8% reduction. Pets add nothing.

---

## 2. Six Playable Classes (4 Starters + 2 Unlockables)

| Class | Archetype | Stat Model | Mana Model | Unlock Source | Signature Kit (Skills 1–5 + R4 & R10 Passives) |
|---|---|---|---|---|---|
| **Vanguard** | Warrior | `TANK_MELEE` | `WARRIOR_TANK` | Starter | `1` Cleave · `2` **Armor Break** (Armor Shred +20% dmg taken) · `3` **Shield Slam** (Stun 2.5s + **Taunt 5s**) · `4` **Battle Focus** (3 guaranteed Crits + 25% Haste) · `5` **Bulwark Cleave** (Heavy burst + 40% All-In DR 6s) · *R4:* +15% HP/AP · *R10:* +15% Crit Mult & +10% DR |
| **Arcanist** | Mage | `OFFENSIVE_CASTER` | `MAGE_CASTER` | Starter | `1` Arcane Bolt · `2` **Pyroclasm** (Fire burst + Scorch DoT; **2× Shatter vs Frostbite**) · `3` **Frostbite** (Slows enemy haste & applies *Frostbite*) · `4` **Nova Detonation** (3-target AoE burst) · `5` **Aether Barrier** (65% Mana Shield + MP surge) · *R4:* +15% Haste/SP · *R10:* +20% Spell Crit Dmg |
| **Shadowblade** | Rogue | `DODGE_MELEE` | `ROGUE_DODGE` | Starter | `1` Twin Strike (1.5s fast) · `2` **Nightshade** (Stacking Venom DoT up to 3 stacks) · `3` **Shadow Veil** (+45% Dodge & +25% Haste 7s — dodges Raid Nukes!) · `4` **Heartseeker** (Execute +50% below 45% HP) · `5` **Eviscerate** (Consumes Venom stacks for massive crit burst) · *R4:* +15% Dodge/Crit · *R10:* Dodges grant +10% All-Out dmg stack |
| **Luminar** | Healer | `DEFENSIVE_CASTER` | `HEALER_SUPPORT` | Starter | `1` Radiant Ray · `2` **Mending Light** (Party heal up to 5 allies + Radiance HoT) · `3` **Pulse of Life** (Damage scaling with own current HP%) · `4` **Radiant Link** (Weakens target -25% All-Out + links allies for MP regen) · `5` **Sanctuary Nova** (AoE smite + halves party MP costs + +20% Haste) · *R4:* +20% Heal / +15% HP · *R10:* Party +15% All-In DR during Radiance |
| **Templar** | Paladin | `FULL_HYBRID` | `WARRIOR_TANK` | **Order of Light** Rank 6 + Merge | `1` Dawn Strike · `2` **Consecrate** (AoE holy DoT + Bonus dmg vs Undead/Chaos + self-heal 15% of damage) · `3` **Oath of Iron** (**Taunt 6s** + 45% All-In DR + HoT) · `4` **Light's Judgment** (Stun + Armor Shred) · `5` **Solar Reckoning** (Massive hybrid burst + party barrier) · *R4:* +20% DR/Heal · *R10:* Unkillable 1× cheat-death ward (60s ICD) |
| **Soulbinder** | Necromancer | `POWER_CASTER` | `MAGE_CASTER` | **Shadow Covenant** Rank 6 + Merge | `1` Soul Lash · `2` **Withering Curse** (Stacking DoT + -25% enemy All-Out) · `3` **Blood Pact** (Sacrifice 15% HP → +40 MP & +35% All-Out buff) · `4` **Drain Essence** (Heavy dark burst + 100% lifesteal) · `5` **Reaper's Command** (Summons spectral scythe AoE scaling with active DoT stacks) · *R4:* +18% SP/Crit · *R10:* +25% DoT power & +15% Haste |

---

## 3. Progression, Economy, Bank & Merge Shop

- **Quest System:** Floating collapsible Quest Tracker HUD. Quests track `kill` counters and `tempItem` drops (stored in transient quest bag, auto-cleared on leave/abandon, only roll while quest active). Turn-in grants atomic Gold + XP + Class Points + Faction Reputation + Reward Drops.
- **Drop Queue Bar:** Compact bottom-above-skill-bar queue displaying pending loot (`Accept` / `Reject` / `Keep`). Stackable tokens stack cleanly up to `maxStack`; `unique: true` items check both `inventory` AND `bank` before rolling so duplicates never waste drop slots.
- **Inventory & Bank (Vault):**
  - Default Inventory: `40` slots (expandable via Gold/Gems).
  - Default Bank Vault: `30` normal slots, **plus unlimited storage for items tagged `storageTag: 'ARCHIVE_FREE'` (rare/premium/badge items cost `0` Bank slots)**.
  - All Bank deposits/withdrawals run inside locked PostgreSQL transactions (`packages/db`).
- **Merge Shop (Crafting):** Converts boss/quest tokens (e.g., `25× Rift Shard + 10× Shadow Sigil + 2500 Gold` → *Fracture Greatblade* or *Soulbinder Class*) atomically on server.
- **Dual Currency:** **Gold** (earned from monsters/quests, soft cap `10,000,000`) and **Aether Gems** (premium/cosmetic currency — awarded via milestone quests and test `/grantgems` dev command when the server runs with `ENABLE_DEV_COMMANDS=true`).
- **Reputation Factions (Rank 1–10):** `order_of_light`, `shadow_covenant`, `rift_wardens` — gate higher-tier Merge Shops, Forge Enhancements, and unlockable Classes.

---

## 4. Social, Party, Guild & Chat Protocols

- **Live Multiplayer Appearance Sync:** Every hero in the same cell renders with exact equipped attachments, `showHelm/showCape/showPet` toggles, and 6-channel hex colors via Colyseus `AppearanceSchema`.
- **Click Player → Inspect Card:** Shows live paper-doll preview, Class/Rank, Equipped items + Enhancements + Forge Perks, Faction Ranks, and quick actions: `Whisper`, `Invite Party`, `Add Friend`, `Goto`, `Report`.
- **Party (4–7 players):** Shared quest kill credit & per-player loot rolls on tagged enemies; Party HUD frame displays live member HP/MP/Auras for Healer targeting.
- **Guilds & Multi-Channel Chat (Redis Pub/Sub across rooms):**
  - Zone (`/s`), Whisper (`/w <name> <msg>`), Party (`/p <msg>`), Guild (`/g <msg>`), System announcements (gold), Emotes (`/dance`, `/wave`).
