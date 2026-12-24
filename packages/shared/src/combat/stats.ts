// Deterministic 6-Primary-Stat, 8-Stat-Model, Enhancement, Forge Perk & Hard-Cap Engine.
// Pure functions — zero DOM/Node IO, shared identically between Colyseus server & React client tooltips.

export type PrimaryStat = 'STR' | 'INT' | 'END' | 'DEX' | 'WIS' | 'LCK';

export type StatModelId =
  | 'TANK_MELEE'
  | 'DODGE_MELEE'
  | 'POWER_MELEE'
  | 'DEFENSIVE_CASTER'
  | 'OFFENSIVE_CASTER'
  | 'POWER_CASTER'
  | 'FULL_HYBRID'
  | 'LUCK_HYBRID';

export type EnhancementType = 'fighter' | 'thief' | 'wizard' | 'lucky' | 'healer' | 'hybrid';
export type EnhancementSlot = 'weapon' | 'class' | 'helm' | 'cape';

export type ForgePerkId =
  | 'emberbrand'
  | 'aegis_ward'
  | 'chrono_spark'
  | 'vampiric_edge'
  | 'elysium_flow'
  | 'penitence';

export interface PrimaryStatBlock {
  STR: number;
  INT: number;
  END: number;
  DEX: number;
  WIS: number;
  LCK: number;
}

export interface EnhancementConfig {
  type: EnhancementType;
  level: number;
  perk?: ForgePerkId | null;
}

export interface AuraStatModifiers {
  primary?: Partial<PrimaryStatBlock>;
  apPct?: number;
  spPct?: number;
  hpPct?: number;
  critChance?: number;
  critMult?: number;
  hitChance?: number;
  dodgeChance?: number;
  haste?: number;
  allInDr?: number;      // + reduces incoming damage (capped at 0.80)
  allInVuln?: number;    // + increases incoming damage taken
  physInDr?: number;
  magInDr?: number;
  allOutBonus?: number;  // + increases outgoing damage
  allOutPenalty?: number;// + decreases outgoing damage (floored at -0.90 -> min 10% dmg)
  manaCostMult?: number; // multiplicative cost reduction (e.g. 0.5)
  healOutPct?: number;
  manaShieldPct?: number;
  guaranteedCritCharges?: number;
  guaranteedDodge?: boolean;
}

export interface DerivedCombatStats {
  primary: PrimaryStatBlock;
  maxHp: number;
  attackPower: number;
  spellPower: number;
  critChance: number;
  critMult: number;
  hitChance: number;
  dodgeChance: number;
  haste: number;         // clamped [-0.50, 0.50]
  allInDr: number;       // clamped [0, 0.80]
  allInVuln: number;
  physInDr: number;      // clamped [0, 0.80]
  magInDr: number;       // clamped [0, 0.80]
  allOutMult: number;    // floored at 0.10 (i.e. max -90% penalty)
  manaCostMult: number;
  healOutMult: number;
  manaShieldPct: number;
}

export const HASTE_CAP = 0.5;
export const HASTE_MIN = -0.5;
export const ALL_IN_DR_CAP = 0.8;
export const ALL_OUT_MIN_MULT = 0.1; // -90% outgoing penalty floor -> min 10% damage
export const BASE_GCD_MS = 1500;
export const MAX_MANA = 100;
export const LEVEL_CAP = 30;
export const RANK_CP = [0, 60, 180, 380, 680, 1100, 1650, 2350, 3200, 4200] as const;

export const clamp = (v: number, min: number, max: number): number => Math.max(min, Math.min(max, v));

export function rankForCp(cp: number): number {
  let rank = 1;
  for (let i = 0; i < RANK_CP.length; i++) {
    if (cp >= RANK_CP[i]!) rank = i + 1;
  }
  return rank;
}

export function xpToNextLevel(level: number): number {
  return Math.round(120 * level ** 1.72);
}

/** Base level primary stat pool (15 -> 762 across 1..100). */
export function baseStatPool(level: number, maxRefLevel = 100): number {
  const lv = clamp(level, 1, maxRefLevel);
  return Math.round(15 + (747 * (lv - 1)) / (maxRefLevel - 1));
}

export const STAT_MODEL_WEIGHTS: Record<StatModelId, PrimaryStatBlock> = {
  TANK_MELEE:       { STR: 0.27, INT: 0.05, END: 0.30, DEX: 0.22, WIS: 0.10, LCK: 0.06 },
  DODGE_MELEE:      { STR: 0.22, INT: 0.05, END: 0.20, DEX: 0.34, WIS: 0.09, LCK: 0.10 },
  POWER_MELEE:      { STR: 0.36, INT: 0.05, END: 0.23, DEX: 0.22, WIS: 0.08, LCK: 0.06 },
  DEFENSIVE_CASTER: { STR: 0.05, INT: 0.30, END: 0.28, DEX: 0.07, WIS: 0.24, LCK: 0.06 },
  OFFENSIVE_CASTER: { STR: 0.05, INT: 0.38, END: 0.18, DEX: 0.07, WIS: 0.26, LCK: 0.06 },
  POWER_CASTER:     { STR: 0.05, INT: 0.34, END: 0.22, DEX: 0.07, WIS: 0.26, LCK: 0.06 },
  FULL_HYBRID:      { STR: 0.24, INT: 0.24, END: 0.20, DEX: 0.16, WIS: 0.10, LCK: 0.06 },
  LUCK_HYBRID:      { STR: 0.18, INT: 0.18, END: 0.18, DEX: 0.14, WIS: 0.10, LCK: 0.22 },
};

export const ENHANCEMENT_WEIGHTS: Record<EnhancementType, Partial<PrimaryStatBlock>> = {
  fighter: { STR: 0.45, END: 0.35, DEX: 0.20 },
  thief:   { DEX: 0.45, STR: 0.30, LCK: 0.25 },
  wizard:  { INT: 0.50, WIS: 0.30, LCK: 0.20 },
  lucky:   { LCK: 0.60, STR: 0.15, INT: 0.15, DEX: 0.10 },
  healer:  { END: 0.45, INT: 0.35, WIS: 0.20 },
  hybrid:  { STR: 0.30, INT: 0.30, DEX: 0.20, END: 0.20 },
};

const SLOT_BUDGET_MULT: Record<EnhancementSlot, number> = {
  weapon: 1.0,
  class: 1.0,
  helm: 0.75,
  cape: 0.75,
};

export function enhancementPrimaryStats(slot: EnhancementSlot, cfg: EnhancementConfig): PrimaryStatBlock {
  const budget = (8 + cfg.level * 2.4) * SLOT_BUDGET_MULT[slot];
  const w = ENHANCEMENT_WEIGHTS[cfg.type];
  return {
    STR: Math.round(budget * (w.STR ?? 0)),
    INT: Math.round(budget * (w.INT ?? 0)),
    END: Math.round(budget * (w.END ?? 0)),
    DEX: Math.round(budget * (w.DEX ?? 0)),
    WIS: Math.round(budget * (w.WIS ?? 0)),
    LCK: Math.round(budget * (w.LCK ?? 0)),
  };
}

export interface ComputeStatsInput {
  level: number;
  statModel: StatModelId;
  enhancements?: Partial<Record<EnhancementSlot, EnhancementConfig>>;
  passives?: AuraStatModifiers[];
  auras?: AuraStatModifiers[];
  /** Worn items; damageReduction counts toward the all-in reduction cap. */
  gear?: Array<{ hpPct?: number; damageReduction?: number }>;
}

export function computeDerivedStats(input: ComputeStatsInput): DerivedCombatStats {
  const pool = baseStatPool(input.level);
  const w = STAT_MODEL_WEIGHTS[input.statModel];
  const primary: PrimaryStatBlock = {
    STR: Math.round(pool * w.STR),
    INT: Math.round(pool * w.INT),
    END: Math.round(pool * w.END),
    DEX: Math.round(pool * w.DEX),
    WIS: Math.round(pool * w.WIS),
    LCK: Math.round(pool * w.LCK),
  };

  // Add 4-slot Enhancement stats + collect passive Forge perks (e.g. Stoneguard)
  const extraMods: AuraStatModifiers[] = [];
  if (input.enhancements) {
    for (const [slot, cfg] of Object.entries(input.enhancements) as Array<[EnhancementSlot, EnhancementConfig | undefined]>) {
      if (!cfg) continue;
      const add = enhancementPrimaryStats(slot, cfg);
      primary.STR += add.STR;
      primary.INT += add.INT;
      primary.END += add.END;
      primary.DEX += add.DEX;
      primary.WIS += add.WIS;
      primary.LCK += add.LCK;
      if (cfg.perk === 'penitence') {
        extraMods.push({ allInDr: 0.20, critChance: -0.08 });
      }
    }
  }

  const gearMods = (input.gear ?? []).map((g) => ({ hpPct: g.hpPct, allInDr: g.damageReduction }));
  const allMods: AuraStatModifiers[] = [...(input.passives ?? []), ...(input.auras ?? []), ...extraMods, ...gearMods];
  for (const m of allMods) {
    if (!m.primary) continue;
    primary.STR += m.primary.STR ?? 0;
    primary.INT += m.primary.INT ?? 0;
    primary.END += m.primary.END ?? 0;
    primary.DEX += m.primary.DEX ?? 0;
    primary.WIS += m.primary.WIS ?? 0;
    primary.LCK += m.primary.LCK ?? 0;
  }

  // Secondary stat conversion per 8 Stat Models
  const { STR, INT, END, DEX, WIS, LCK } = primary;
  let ap = 0;
  let sp = 0;
  let crit = 0.05;
  let critMult = 1.5 + LCK * (input.statModel === 'LUCK_HYBRID' ? 0.0065 : 0.005);
  let hit = 0.90;
  let dodge = 0.04;
  let haste = 0;
  let magRes = 0;

  switch (input.statModel) {
    case 'TANK_MELEE':
      ap = STR * 2.0; sp = INT * 1.0;
      crit += STR * 0.0004 + LCK * 0.0003;
      hit += DEX * 0.0002 + LCK * 0.0001;
      dodge += DEX * 0.0003 + WIS * 0.0002 + LCK * 0.0001;
      haste += DEX * 0.0003 + LCK * 0.0001;
      magRes = INT * 0.0002;
      break;
    case 'DODGE_MELEE':
      ap = STR * 1.8; sp = INT * 1.0;
      crit += STR * 0.0004 + LCK * 0.0004;
      hit += DEX * 0.0003 + LCK * 0.0001;
      dodge += DEX * 0.0005 + WIS * 0.0003 + LCK * 0.00015;
      haste += DEX * 0.0005 + LCK * 0.0001;
      magRes = INT * 0.0002;
      break;
    case 'POWER_MELEE':
      ap = STR * 2.3; sp = INT * 1.0;
      crit += STR * 0.0007 + LCK * 0.0003;
      hit += DEX * 0.00025 + LCK * 0.0001;
      dodge += DEX * 0.00025 + WIS * 0.0002 + LCK * 0.0001;
      haste += DEX * 0.0003 + LCK * 0.0001;
      magRes = INT * 0.0002;
      break;
    case 'DEFENSIVE_CASTER':
      ap = STR * 1.0; sp = INT * 2.0;
      crit += WIS * 0.0004 + LCK * 0.0003;
      hit += WIS * 0.00025 + LCK * 0.0001;
      dodge += DEX * 0.0003 + WIS * 0.0003 + LCK * 0.0001;
      haste += INT * 0.0005 + LCK * 0.0001;
      magRes = INT * 0.0004;
      break;
    case 'OFFENSIVE_CASTER':
      ap = STR * 1.0; sp = INT * 2.3;
      crit += WIS * 0.0004 + LCK * 0.00035;
      hit += WIS * 0.00025 + LCK * 0.0001;
      dodge += DEX * 0.00025 + WIS * 0.00025 + LCK * 0.0001;
      haste += INT * 0.0006 + LCK * 0.0001;
      magRes = INT * 0.0003;
      break;
    case 'POWER_CASTER':
      ap = STR * 1.0; sp = INT * 2.2;
      crit += WIS * 0.0007 + LCK * 0.00035;
      hit += WIS * 0.00035 + LCK * 0.0001;
      dodge += DEX * 0.00025 + WIS * 0.0003 + LCK * 0.0001;
      haste += INT * 0.0004 + LCK * 0.0001;
      magRes = INT * 0.00035;
      break;
    case 'FULL_HYBRID':
      ap = STR * 2.0; sp = INT * 2.0;
      crit += STR * 0.0004 + WIS * 0.0004 + LCK * 0.0003;
      hit += DEX * 0.0002 + WIS * 0.0002;
      dodge += DEX * 0.0003 + WIS * 0.00025 + LCK * 0.0001;
      haste += DEX * 0.0003 + INT * 0.0002;
      magRes = INT * 0.0003;
      break;
    case 'LUCK_HYBRID':
      ap = STR * 1.7 + LCK * 0.9; sp = INT * 1.7 + LCK * 0.9;
      crit += LCK * 0.0006 + STR * 0.00025;
      hit += DEX * 0.0002 + LCK * 0.0002;
      dodge += DEX * 0.0003 + LCK * 0.00025;
      haste += DEX * 0.00025 + LCK * 0.00025;
      magRes = INT * 0.00025;
      break;
  }

  let apPct = 0;
  let spPct = 0;
  let hpPct = 0;
  let allInDr = 0;
  let allInVuln = 0;
  let physInDr = 0;
  let magInDr = magRes;
  let allOutBonus = 0;
  let allOutPenalty = 0;
  let manaCostMult = 1;
  let healOutPct = 0;
  let manaShieldPct = 0;

  for (const m of allMods) {
    apPct += m.apPct ?? 0;
    spPct += m.spPct ?? 0;
    hpPct += m.hpPct ?? 0;
    crit += m.critChance ?? 0;
    critMult += m.critMult ?? 0;
    hit += m.hitChance ?? 0;
    dodge += m.dodgeChance ?? 0;
    haste += m.haste ?? 0;
    allInDr += m.allInDr ?? 0;
    allInVuln += m.allInVuln ?? 0;
    physInDr += m.physInDr ?? 0;
    magInDr += m.magInDr ?? 0;
    allOutBonus += m.allOutBonus ?? 0;
    allOutPenalty += m.allOutPenalty ?? 0;
    if (m.manaCostMult !== undefined) manaCostMult *= m.manaCostMult;
    healOutPct += m.healOutPct ?? 0;
    manaShieldPct = Math.max(manaShieldPct, m.manaShieldPct ?? 0);
  }

  const maxHp = Math.round((360 + input.level * 22 + END * 5) * (1 + hpPct));
  const attackPower = Math.round(ap * (1 + apPct));
  const spellPower = Math.round(sp * (1 + spPct));

  return {
    primary,
    maxHp: Math.max(100, maxHp),
    attackPower: Math.max(1, attackPower),
    spellPower: Math.max(1, spellPower),
    critChance: clamp(crit, 0, 1.0),
    critMult: Math.max(1.25, critMult),
    hitChance: clamp(hit, 0.1, 2.0),
    dodgeChance: clamp(dodge, 0, 1.0),
    haste: clamp(haste, HASTE_MIN, HASTE_CAP),
    allInDr: clamp(allInDr, 0, ALL_IN_DR_CAP),
    allInVuln: Math.max(0, allInVuln),
    physInDr: clamp(physInDr, 0, ALL_IN_DR_CAP),
    magInDr: clamp(magInDr, 0, ALL_IN_DR_CAP),
    allOutMult: Math.max(ALL_OUT_MIN_MULT, 1 + allOutBonus - allOutPenalty),
    manaCostMult: clamp(manaCostMult, 0.1, 2.0),
    healOutMult: Math.max(0.1, 1 + healOutPct),
    manaShieldPct: clamp(manaShieldPct, 0, 0.9),
  };
}

/**
 * Multiplicative cross-layer incoming damage multiplier:
 * - All-In DR capped at 80% (min 0.20)
 * - Physical / Magical DR independently capped at 80% (min 0.20)
 * - Cross-multiplied together per spec!
 */
export function computeIncomingDamageMultiplier(
  target: Pick<DerivedCombatStats, 'allInDr' | 'allInVuln' | 'physInDr' | 'magInDr'>,
  damageType: 'physical' | 'magical' | 'hybrid' | 'true',
): number {
  if (damageType === 'true') return 1.0;
  const allInEff = Math.max(1 - ALL_IN_DR_CAP, 1 - Math.min(ALL_IN_DR_CAP, target.allInDr) + target.allInVuln);
  if (damageType === 'hybrid') {
    const avgType = (target.physInDr + target.magInDr) * 0.5;
    const typeEff = Math.max(1 - ALL_IN_DR_CAP, 1 - Math.min(ALL_IN_DR_CAP, avgType));
    return allInEff * typeEff;
  }
  const typeDr = damageType === 'physical' ? target.physInDr : target.magInDr;
  const typeEff = Math.max(1 - ALL_IN_DR_CAP, 1 - Math.min(ALL_IN_DR_CAP, typeDr));
  return allInEff * typeEff;
}

export function effectiveCooldownMs(baseCdMs: number, haste: number): number {
  if (baseCdMs <= 0) return 0;
  const clampedHaste = clamp(haste, HASTE_MIN, HASTE_CAP);
  return Math.max(250, Math.round(baseCdMs * (1 - clampedHaste)));
}

export function effectiveGcdMs(haste: number): number {
  const clampedHaste = clamp(haste, HASTE_MIN, HASTE_CAP);
  return Math.max(500, Math.round(BASE_GCD_MS * (1 - clampedHaste)));
}
