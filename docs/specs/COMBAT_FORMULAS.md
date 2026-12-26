# Combat, Stats, Class Models & Enhancement Spec (`packages/shared`)

> **Phase 0 Deliverable** · Deterministic math contract shared by Colyseus server (authoritative) and client (tooltips/preview).  
> Every formula below is pure, stateless, and covered by Vitest unit tests in Phase 2.

---

## 1. Six Primary Stats & Level Pool

Primary stats: `STR`, `INT`, `END`, `DEX`, `WIS`, `LCK`.

### 1.1 Base Level Stat Pool (Level `1..100`, vertical slice cap `50`)
```ts
// Smooth AQW-parity progression curve (verified framework: base + linear level pool)
export function baseStatPool(level: number, maxLevel = 100): number {
  return Math.round(15 + (747 * (level - 1)) / (maxLevel - 1));
}
```
Each Class belongs to one of **8 Stat Models**, which determines:
1. How `baseStatPool(level)` distributes into `STR, INT, END, DEX, WIS, LCK`.
2. How each primary stat (from Base + 4 Enhancement slots + Auras) converts into Secondary Combat Stats.

---

## 2. The 8 Stat Models (Exact Clean-Room Conversion Matrices)

### 2.1 Base Stat Weight Distribution (sums to `1.00`)
| Stat Model | Archetype Examples | STR | INT | END | DEX | WIS | LCK |
|---|---|---:|---:|---:|---:|---:|---:|
| `TANK_MELEE` | Vanguard, Templar | 0.27 | 0.05 | 0.30 | 0.22 | 0.10 | 0.06 |
| `DODGE_MELEE` | Shadowblade | 0.22 | 0.05 | 0.20 | 0.34 | 0.09 | 0.10 |
| `POWER_MELEE` | Berserker / Warlord | 0.36 | 0.05 | 0.23 | 0.22 | 0.08 | 0.06 |
| `DEFENSIVE_CASTER` | Luminar (Healer) | 0.05 | 0.30 | 0.28 | 0.07 | 0.24 | 0.06 |
| `OFFENSIVE_CASTER` | Arcanist (Mage) | 0.05 | 0.38 | 0.18 | 0.07 | 0.26 | 0.06 |
| `POWER_CASTER` | Soulbinder (Necro) | 0.05 | 0.34 | 0.22 | 0.07 | 0.26 | 0.06 |
| `FULL_HYBRID` | Battlemage / Riftblade | 0.24 | 0.24 | 0.20 | 0.16 | 0.10 | 0.06 |
| `LUCK_HYBRID` | Chronomancer / Gambler | 0.18 | 0.18 | 0.18 | 0.14 | 0.10 | 0.22 |

### 2.2 Secondary Combat Stat Conversion Coefficients
All models start from base constants:
- `baseHit = 0.90`, `baseCrit = 0.05`, `baseCritMult = 1.50`, `baseDodge = 0.04`, `baseHaste = 0.00`, `baseMaxHp = 360 + level * 22`
- `END → MaxHP`: `+5.0 HP` per `END` across all models.
- `LCK → CritMult`: `+0.005` (`+0.5%` crit multiplier) per `LCK` across all models (`+0.0065` for `LUCK_HYBRID`).

| Stat Model | AP / STR | SP / INT | Crit% / Stat | Hit% / Stat | Dodge% / Stat | Haste% / Stat | MagRes / INT |
|---|---:|---:|---|---|---|---|---|
| `TANK_MELEE` | 2.0 | 1.0 | `0.0004*STR + 0.0003*LCK` | `0.0002*DEX + 0.0001*LCK` | `0.0003*DEX + 0.0002*WIS + 0.0001*LCK` | `0.0003*DEX + 0.0001*LCK` | `0.0002*INT` |
| `DODGE_MELEE` | 1.8 | 1.0 | `0.0004*STR + 0.0004*LCK` | `0.0003*DEX + 0.0001*LCK` | `0.0005*DEX + 0.0003*WIS + 0.00015*LCK` | `0.0005*DEX + 0.0001*LCK` | `0.0002*INT` |
| `POWER_MELEE` | 2.3 | 1.0 | `0.0007*STR + 0.0003*LCK` | `0.00025*DEX + 0.0001*LCK` | `0.00025*DEX + 0.0002*WIS + 0.0001*LCK` | `0.0003*DEX + 0.0001*LCK` | `0.0002*INT` |
| `DEFENSIVE_CASTER` | 1.0 | 2.0 | `0.0004*WIS + 0.0003*LCK` | `0.00025*WIS + 0.0001*LCK` | `0.0003*DEX + 0.0003*WIS + 0.0001*LCK` | `0.0005*INT + 0.0001*LCK` | `0.0004*INT` |
| `OFFENSIVE_CASTER` | 1.0 | 2.3 | `0.0004*WIS + 0.00035*LCK` | `0.00025*WIS + 0.0001*LCK` | `0.00025*DEX + 0.00025*WIS + 0.0001*LCK` | `0.0006*INT + 0.0001*LCK` | `0.0003*INT` |
| `POWER_CASTER` | 1.0 | 2.2 | `0.0007*WIS + 0.00035*LCK` | `0.00035*WIS + 0.0001*LCK` | `0.00025*DEX + 0.0003*WIS + 0.0001*LCK` | `0.0004*INT + 0.0001*LCK` | `0.00035*INT` |
| `FULL_HYBRID` | 2.0 | 2.0 | `0.0004*STR + 0.0004*WIS + 0.0003*LCK` | `0.0002*DEX + 0.0002*WIS` | `0.0003*DEX + 0.00025*WIS + 0.0001*LCK` | `0.0003*DEX + 0.0002*INT` | `0.0003*INT` |
| `LUCK_HYBRID` | 1.7 + `0.9*LCK` | 1.7 + `0.9*LCK` | `0.0006*LCK + 0.00025*STR` | `0.0002*DEX + 0.0002*LCK` | `0.0003*DEX + 0.00025*LCK` | `0.00025*DEX + 0.00025*LCK` | `0.00025*INT` |

> **Modifier Stack Invariant:** Derived stats are ALWAYS recomputed cleanly from `Base(level, model) + Enhancements(4 slots) + RankPassives + ActiveAuras(by sourceId)`. Removing a buff or swapping gear NEVER drifts stats or heals via max-HP manipulation (HP clamps to `min(hp, newMaxHp)`).

---

## 3. Authoritative Server Stat Caps & Damage Pipeline

### 3.1 Hard Server Caps (Unit-Tested Edge Cases)
1. **Haste Cap (`HASTE_MAX = 0.50`):**
   - `effectiveHaste = clamp(rawHaste, -0.50, 0.50)`
   - Applies to BOTH Auto-Attack interval and Skill Cooldowns (`cd = baseCd * (1 - effectiveHaste)`), and GCD (`gcd = max(500, Math.round(BASE_GCD_MS * (1 - effectiveHaste)))`, where `BASE_GCD_MS = 1000`? Actually `BASE_GCD_MS = 1500` → at 50% haste GCD floors cleanly at `750ms` — classic crisp AQW rhythm!).
2. **Damage Resistance Cap (`ALL_IN_DR_MAX = 0.80`):**
   - `allInMod = max(1 - 0.80, 1 + sumAllInDebuffs - sumAllInBuffs)` → incoming multiplier from `All In` cannot go below **`0.20`** (80% max reduction).
   - **Multiplicative layering with damage-type resistance (`physIn`, `magIn`):**
     ```ts
     const allInMult = Math.max(0.20, 1 - Math.min(0.80, target.allInDr) + target.allInVuln);
     const typeDr = dmgType === 'physical' ? target.physInDr : target.magInDr;
     const typeMult = Math.max(0.20, 1 - Math.min(0.80, typeDr) + target.typeVuln);
     const incomingMult = allInMult * typeMult; // multiplicative cross-layer!
     ```
3. **Outgoing Damage Penalty Floor (`ALL_OUT_MIN = -0.90` → minimum `10%` output):**
   - `allOutMult = Math.max(0.10, 1 + attacker.allOutBonus - attacker.allOutPenalty)`
   - Even under stacked weaken debuffs totaling `-150%`, an attacker STILL deals at least **`10%`** of base damage.

### 3.2 Deterministic Hit Resolution Order (Server-Side)
1. **Validation:** Actor alive, not Stunned, not Silenced (for non-auto skills), off GCD & off skill CD, sufficient MP (`cost * manaCostMult`), target alive in same `cellId`, `distance(actor, target) <= skill.range + RANGE_TOLERANCE_PX` (`+45px` lag buffer).
   - **Auto-attack loop:** casting slot 1 outside a safe cell starts a loop on the selected monster, or on the nearest living one in the cell when none is selected. The server repeats the attack on the first tick (100 ms) after its cooldown ends. Out of range, the hero first runs to slot 1's own range; if the walkable area ends too far away, the player gets one `OUT_OF_RANGE` and the loop ends. The swings wait while the player is short of mana; a run goes on. A stun stops any run, also one started by hand, and a move made while stunned is ignored without ending the loop; the loop runs and swings again once the stun is over. The loop ends, and the run with it, when the target dies or changes, or when the player moves by hand, leaves the cell or dies. Slots 2 to 5 never make the hero run.
2. **Dodge / Hit Roll** (skipped for `unavoidable: true`, heals, self-buffs, and DoT ticks):
   - `missChance = clamp(target.dodgeChance - attacker.hitChance + 0.90, 0.0, 0.95)` (if `dodge > hit`, target can achieve high evade up to 95%, or 100% under explicit `guaranteedDodge` boss-dodge window).
   - If dodged → emit `DODGE`, trigger `onDodge` hooks (e.g., **Shadowblade** Rogue mana/HP restore!).
3. **Base Damage:**
   - Weapon base range `[weapon.minDmg, weapon.maxDmg]` scaled by `weapon.dps` + `0.10 * (physical ? AP : magical ? SP : (AP + SP) * 0.55)`.
   - Multiply by `skill.damageMult`, `allOutMult`, `typeOutMult`, `incomingMult`, and ±8% deterministic seeded RNG roll.
4. **Crit Roll (NEVER applies to DoT ticks!):**
   - **Invariant:** `if (isDotTick) isCrit = false;` (unit-tested explicitly!).
   - Otherwise: `isCrit = forcedCrit || rng() < clamp(attacker.critChance, 0, 1.0)`.
   - If crit → `damage *= attacker.critMult`.
5. **Shield Absorption (Mana Shield / Barrier) → Clamp `Math.max(1, Math.round(damage))` → Apply HP delta → Trigger `onHit` / `onCrit` / `onDamaged` Forge perks & Mana Model hooks → Check Boss Phase thresholds & Death.**

---

## 4. Four Distinct Class Mana Models (Max MP = 100)

| Mana Model | Classes | Exact Server Regeneration Rules |
|---|---|---|
| `WARRIOR_TANK` | Vanguard, Templar | `+10 MP` on normal hit (`+16 MP` on Crit) **+ `floor(damageTaken / maxHp * 45)`** (min `+4`, max `+18` MP) whenever struck by an enemy. |
| `MAGE_CASTER` | Arcanist, Soulbinder | `+12 MP` on skill/auto damage dealt (`+22 MP` on Crit) + `+2.5 MP/s` passive arcane trickle. |
| `ROGUE_DODGE` | Shadowblade | `+9 MP` on hit (`+14 MP` on Crit) **+ `+14 MP` and `+5% Max HP`** every time you **Dodge** an enemy attack. |
| `HEALER_SUPPORT` | Luminar | `+8 MP` on auto hit + **`+12 MP`** when casting a Heal/HoT on self/allies + **`+6 MP`** whenever an ally carrying your *Radiant Link* takes damage (1s internal CD). |

---

## 5. Aura, Status & Buff/Debuff Engine

Each entity holds `auras: Map<string, ActiveAura>`:
- **Kinds:** `BUFF`, `DEBUFF`, `HOT`, `DOT`, `STUN`, `SILENCE`, `TAUNT` (forces monster target onto taunter for duration — critical for Raid Boss!), `FOCUS`.
- **Stacking Policy (Data-Driven per Aura ID):**
  - `stackMode: 'refresh'` — resets `expiresAt`, keeps 1 stack.
  - `stackMode: 'stack_refresh'` — increments `stacks = min(maxStacks, stacks + 1)` and refreshes `expiresAt`.
  - `stackMode: 'overwrite'` — replaces value & timer cleanly.
  - `stackMode: 'independent'` — separate instance per `sourceId` (e.g., two Rogues' *Venom* DoTs don't erase each other!).
- **DoT / HoT Tick Cadence:** `2000ms` server tick; snapshots caster's `AP/SP` at application time (`snapshotPower`); **DoT NEVER crits**; HoT can crit if skill specifies `canCrit: true`.
- **Loopable Design:** Core self-buffs (e.g., *Battle Rhythm*, *Shadow Veil*) have `duration >= effectiveCooldown` at moderate haste so skillful rotation maintains 100% uptime.

---

## 6. Class Rank 1–10 & Enhancements (with Special Forge Perks)

### 6.1 Class Rank Progression
- Cumulative Class Points (`RANK_CP`, Ranks 1→10): `[0, 60, 180, 380, 680, 1100, 1650, 2350, 3200, 4200]`.
- Unlocks:
  - **Rank 1:** Skill 1 (Auto) + Skill 2
  - **Rank 2:** Skill 3
  - **Rank 3:** Skill 4
  - **Rank 4:** **Passive 1** (always active once Rank ≥ 4)
  - **Rank 5:** Skill 5 (Ultimate / Capstone)
  - **Rank 10:** **Passive 2** (Mastery Passive — prestige power spike!)
- **Combat Lock:** Server rejects `switch_class` if `now < player.inCombatUntil` (`4500ms` after dealing/taking damage).

### 6.2 Enhancements (4 Slots: `Weapon`, `Class`, `Helm`, `Cape`)
Enhancement budget scales with `enhLevel` (`1..50`):
| Enhancement | Stat Split | Primary Target |
|---|---|---|
| `Fighter` | 45% STR, 35% END, 20% DEX | Tank/Power Melee |
| `Thief` | 45% DEX, 30% STR, 25% LCK | Dodge Melee |
| `Wizard` | 50% INT, 30% WIS, 20% LCK | Offensive/Power Caster |
| `Lucky` | 60% LCK, 15% STR, 15% INT, 10% DEX | Crit-burst / Luck Hybrid |
| `Healer` | 45% END, 35% INT, 20% WIS | Defensive Caster / Support |
| `Hybrid` | 30% STR, 30% INT, 20% DEX, 20% END | Full Hybrid |

### 6.3 Special Forge-Style Weapon/Helm/Cape Perks (Data-Driven Procs)
| Forge Perk | Slot | Deterministic Proc Rule |
|---|---|---|
| **Emberbrand** | Weapon | Auto-attacks have 25% chance to trigger a burning explosion (`1.15×` spell/phys hybrid dmg, 3s ICD). |
| **Aegis Ward** | Cape | When struck below 50% HP, grants `+25% All-In DR` for 4s (12s ICD). |
| **Chrono Spark** | Weapon | Using Skill 5 grants `+15% Haste` & `-15% Mana Cost` for 6s (10s ICD). |
| **Vampiric Edge** | Weapon | Crits heal the attacker for `12%` of damage dealt (capped at `10% Max HP`, 2s ICD). |
| **Elysium Flow** | Weapon | Skill 3 restores missing Mana inversely proportional to current MP (`up to +25 MP`, 6s ICD). |
| **Penitence** | Cape | Permanently grants `+20% All-In DR` at the cost of `-8% Crit Chance` (ideal for Raid Tanks!). |

---

## 7. 3-Phase Raid Boss Mechanics (`fracture-rift`)

Boss **Malakor, Architect of the Fracture** (Level 30 Raid Boss, designed for 4–7 player party):
- **Phase 1 (`100% → 65% HP`):** Standard melee sweeps + periodic *Rift Bolt* on highest-threat player; spawns 1 ground **Telegraph Zone** (`1.8s` warning circle → heavy magical blast; step out on walkmesh to avoid!).
- **Phase 2 (`65% → 30% HP`):** Emits phase-shift shockwave, gains *Fractured Armor* (`+25% All-In DR` until hit by Armor Shred/Debuff), and begins casting **Oblivion Cleave** (`2.2s` cast bar + pulsing crimson lock-on): **must be Taunted by a Tank with DR up OR Dodged** (`Shadowblade` *Shadow Veil*), otherwise deals lethal `85% Max HP` true burst!
- **Phase 3 (`30% → 0% HP`):** Enraged rift storm — dual overlapping ground telegraphs + room-wide *Entropy Pulse* DoT requiring **Luminar** party heals + timed **Taunt** rotations on *Oblivion Cleave* until defeat!
