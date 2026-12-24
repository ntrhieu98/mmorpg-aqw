// Deterministic Combat Engine: 4 Mana Models, Aura Engine (DoT non-crit invariant, Stackable,
// Stun, Silence, Taunt/Focus), Skill Resolution, Forge Perks, Class-Swap Combat Lock & Raid Boss Phases.
import {
  clamp,
  computeIncomingDamageMultiplier,
  MAX_MANA,
  type AuraStatModifiers,
  type DerivedCombatStats,
  type ForgePerkId,
} from './stats.js';

export type ManaModelId = 'WARRIOR_TANK' | 'MAGE_CASTER' | 'ROGUE_DODGE' | 'HEALER_SUPPORT';

export type AuraKind = 'BUFF' | 'DEBUFF' | 'HOT' | 'DOT' | 'STUN' | 'SILENCE' | 'TAUNT' | 'FOCUS';
export type AuraStackMode = 'refresh' | 'stack_refresh' | 'overwrite' | 'independent';

export interface ActiveAura {
  key: string;       // unique key in entity.auras map
  id: string;
  name: string;
  kind: AuraKind;
  sourceId: string;
  stacks: number;
  maxStacks: number;
  expiresAt: number;
  modifiers?: AuraStatModifiers;
  tickPower?: number; // snapshotted DoT or HoT base amount per 2s tick
  nextTickAt?: number;
  canCrit?: boolean;  // ignored for DOT (DoTs can NEVER crit!)
  charges?: number;
}

export interface ApplyAuraInput {
  id: string;
  name: string;
  kind: AuraKind;
  sourceId: string;
  durationMs: number;
  stackMode: AuraStackMode;
  maxStacks?: number;
  modifiers?: AuraStatModifiers;
  tickPower?: number;
  canCrit?: boolean;
  charges?: number;
}

export interface DamageResolutionInput {
  attackerStats: DerivedCombatStats;
  targetStats: DerivedCombatStats;
  weaponMinDmg: number;
  weaponMaxDmg: number;
  damageType: 'physical' | 'magical' | 'hybrid' | 'true';
  skillMult: number;
  flatBonus?: number;
  isDotTick?: boolean;
  unavoidable?: boolean;
  forcedCrit?: boolean;
  targetGuaranteedDodge?: boolean;
  rng?: () => number;
}

export interface DamageResolutionResult {
  dodged: boolean;
  crit: boolean;
  rawDamage: number;
  finalDamage: number;
  shieldAbsorbed: number;
  manaSpentByShield: number;
}

export function applyAura(
  auras: Map<string, ActiveAura>,
  spec: ApplyAuraInput,
  now: number,
): ActiveAura {
  const key = spec.stackMode === 'independent' ? `${spec.id}::${spec.sourceId}` : spec.id;
  const existing = auras.get(key);
  const maxStacks = Math.max(1, spec.maxStacks ?? 1);

  if (existing && spec.stackMode === 'refresh') {
    existing.expiresAt = now + spec.durationMs;
    if (spec.charges !== undefined) existing.charges = spec.charges;
    return existing;
  }

  if (existing && spec.stackMode === 'stack_refresh') {
    existing.stacks = Math.min(maxStacks, existing.stacks + 1);
    existing.expiresAt = now + spec.durationMs;
    if (spec.tickPower !== undefined) existing.tickPower = spec.tickPower;
    if (spec.modifiers) existing.modifiers = spec.modifiers;
    return existing;
  }

  const created: ActiveAura = {
    key,
    id: spec.id,
    name: spec.name,
    kind: spec.kind,
    sourceId: spec.sourceId,
    stacks: 1,
    maxStacks,
    expiresAt: now + spec.durationMs,
    modifiers: spec.modifiers,
    tickPower: spec.tickPower,
    nextTickAt: spec.kind === 'DOT' || spec.kind === 'HOT' ? now + 2000 : undefined,
    canCrit: spec.kind === 'DOT' ? false : Boolean(spec.canCrit),
    charges: spec.charges,
  };
  auras.set(key, created);
  return created;
}

export function pruneExpiredAuras(auras: Map<string, ActiveAura>, now: number): string[] {
  const removed: string[] = [];
  for (const [key, a] of auras.entries()) {
    if (a.expiresAt <= now) {
      auras.delete(key);
      removed.push(key);
    }
  }
  return removed;
}

export function collectAuraModifiers(auras: Map<string, ActiveAura>, now: number): AuraStatModifiers[] {
  const out: AuraStatModifiers[] = [];
  for (const a of auras.values()) {
    if (a.expiresAt <= now || !a.modifiers) continue;
    for (let i = 0; i < a.stacks; i++) {
      out.push(a.modifiers);
    }
  }
  return out;
}

export function hasAuraKind(auras: Map<string, ActiveAura>, kind: AuraKind, now: number): ActiveAura | null {
  for (const a of auras.values()) {
    if (a.expiresAt > now && a.kind === kind) return a;
  }
  return null;
}

/** Resolves monster target priority: active TAUNT/FOCUS overrides threat table! */
export function resolveMonsterTarget(
  monsterAuras: Map<string, ActiveAura>,
  threatTable: Map<string, number>,
  livingPlayerIds: ReadonlySet<string>,
  now: number,
): string | null {
  const taunt = hasAuraKind(monsterAuras, 'TAUNT', now) ?? hasAuraKind(monsterAuras, 'FOCUS', now);
  if (taunt && livingPlayerIds.has(taunt.sourceId)) {
    return taunt.sourceId;
  }
  let bestId: string | null = null;
  let bestThreat = -1;
  for (const [pid, threat] of threatTable.entries()) {
    if (!livingPlayerIds.has(pid)) continue;
    if (threat > bestThreat) {
      bestThreat = threat;
      bestId = pid;
    }
  }
  return bestId;
}

/** Pure deterministic hit resolver enforcing all caps & the DoT non-crit invariant. */
export function resolveHit(
  input: DamageResolutionInput,
  targetCurrentMana = 0,
): DamageResolutionResult {
  const rng = input.rng ?? Math.random;
  const isDot = Boolean(input.isDotTick);

  // 1. Dodge / Hit check (DoTs & unavoidable skills bypass dodge)
  if (!isDot && !input.unavoidable) {
    if (input.targetGuaranteedDodge) {
      return { dodged: true, crit: false, rawDamage: 0, finalDamage: 0, shieldAbsorbed: 0, manaSpentByShield: 0 };
    }
    const dodgeProb = clamp(input.targetStats.dodgeChance - (input.attackerStats.hitChance - 0.90), 0, 0.95);
    if (rng() < dodgeProb) {
      return { dodged: true, crit: false, rawDamage: 0, finalDamage: 0, shieldAbsorbed: 0, manaSpentByShield: 0 };
    }
  }

  // 2. Base weapon + AP/SP power
  const wepRoll = input.weaponMinDmg + rng() * Math.max(0, input.weaponMaxDmg - input.weaponMinDmg);
  const power =
    input.damageType === 'physical'
      ? input.attackerStats.attackPower
      : input.damageType === 'magical'
        ? input.attackerStats.spellPower
        : (input.attackerStats.attackPower + input.attackerStats.spellPower) * 0.55;

  const base = (wepRoll + power * 0.22) * input.skillMult + (input.flatBonus ?? 0);
  const incomingMult = computeIncomingDamageMultiplier(input.targetStats, input.damageType);
  const variance = 0.92 + rng() * 0.16;

  // 3. Crit roll — HARD INVARIANT: DoT ticks can NEVER crit!
  const crit = isDot ? false : Boolean(input.forcedCrit || rng() < clamp(input.attackerStats.critChance, 0, 1.0));
  const critFactor = crit ? input.attackerStats.critMult : 1.0;

  const rawDamage = Math.max(1, Math.round(base * input.attackerStats.allOutMult * incomingMult * variance * critFactor));

  // 4. Optional Mana Shield absorption
  let finalDamage = rawDamage;
  let shieldAbsorbed = 0;
  let manaSpentByShield = 0;
  if (input.targetStats.manaShieldPct > 0 && targetCurrentMana > 0) {
    const maxAbsorb = Math.round(rawDamage * input.targetStats.manaShieldPct);
    const manaBudgetAbsorb = Math.floor(targetCurrentMana * 4);
    shieldAbsorbed = Math.min(maxAbsorb, manaBudgetAbsorb);
    manaSpentByShield = Math.ceil(shieldAbsorbed / 4);
    finalDamage = Math.max(1, rawDamage - shieldAbsorbed);
  }

  return { dodged: false, crit, rawDamage, finalDamage, shieldAbsorbed, manaSpentByShield };
}

/** Resolves DoT tick deterministically — explicitly guarantees crit=false & respects All-In/Type DR. */
export function resolveDotTick(
  snapshotTickPower: number,
  stacks: number,
  targetStats: DerivedCombatStats,
  damageType: 'physical' | 'magical' | 'hybrid' | 'true' = 'magical',
): { damage: number; crit: false } {
  const mult = computeIncomingDamageMultiplier(targetStats, damageType);
  return {
    damage: Math.max(1, Math.round(snapshotTickPower * Math.max(1, stacks) * mult)),
    crit: false,
  };
}

/** 4 Class Mana Models (returns delta MP and optional delta HP for Rogue Dodge!). */
export function computeManaModelGain(
  model: ManaModelId,
  event: 'hit' | 'crit' | 'damaged' | 'dodge' | 'heal_cast' | 'ally_linked_hit',
  damageTaken = 0,
  maxHp = 1000,
): { manaDelta: number; hpDelta: number } {
  switch (model) {
    case 'WARRIOR_TANK':
      if (event === 'crit') return { manaDelta: 16, hpDelta: 0 };
      if (event === 'hit') return { manaDelta: 10, hpDelta: 0 };
      if (event === 'damaged') {
        const fromHit = clamp(Math.floor((damageTaken / Math.max(1, maxHp)) * 45), 4, 18);
        return { manaDelta: fromHit, hpDelta: 0 };
      }
      return { manaDelta: 0, hpDelta: 0 };

    case 'MAGE_CASTER':
      if (event === 'crit') return { manaDelta: 22, hpDelta: 0 };
      if (event === 'hit') return { manaDelta: 12, hpDelta: 0 };
      return { manaDelta: 0, hpDelta: 0 };

    case 'ROGUE_DODGE':
      if (event === 'crit') return { manaDelta: 14, hpDelta: 0 };
      if (event === 'hit') return { manaDelta: 9, hpDelta: 0 };
      if (event === 'dodge') return { manaDelta: 14, hpDelta: Math.round(maxHp * 0.05) };
      return { manaDelta: 0, hpDelta: 0 };

    case 'HEALER_SUPPORT':
      if (event === 'hit' || event === 'crit') return { manaDelta: 8, hpDelta: 0 };
      if (event === 'heal_cast') return { manaDelta: 12, hpDelta: 0 };
      if (event === 'ally_linked_hit') return { manaDelta: 6, hpDelta: 0 };
      return { manaDelta: 0, hpDelta: 0 };
  }
}

export function clampMana(mana: number): number {
  return clamp(Math.round(mana), 0, MAX_MANA);
}

/** Rejects class switches while player is in combat (race-condition safe guard). */
export function canSwitchClass(inCombatUntil: number, now: number): { ok: boolean; reason?: string } {
  if (now < inCombatUntil) {
    return { ok: false, reason: 'Cannot switch class while in combat.' };
  }
  return { ok: true };
}

/** Evaluates Forge Perk procs cleanly with internal cooldown tracking. */
export function evaluateForgePerkProc(
  perk: ForgePerkId | null | undefined,
  trigger: 'auto_hit' | 'crit' | 'damaged' | 'skill3' | 'skill5',
  state: { currentHp: number; maxHp: number; currentMana: number; damageDealt?: number },
  icdMap: Map<ForgePerkId, number>,
  now: number,
  rng: () => number = Math.random,
): { bonusDamage?: number; healHp?: number; manaGain?: number; grantAura?: ApplyAuraInput } | null {
  if (!perk) return null;
  const readyAt = icdMap.get(perk) ?? 0;
  if (now < readyAt) return null;

  switch (perk) {
    case 'emberbrand':
      if (trigger === 'auto_hit' && rng() < 0.25) {
        icdMap.set(perk, now + 3000);
        return { bonusDamage: Math.max(15, Math.round((state.damageDealt ?? 40) * 1.15)) };
      }
      return null;
    case 'aegis_ward':
      if (trigger === 'damaged' && state.currentHp / Math.max(1, state.maxHp) < 0.5) {
        icdMap.set(perk, now + 12000);
        return {
          grantAura: {
            id: 'forge_aegis_ward',
            name: 'Aegis Ward',
            kind: 'BUFF',
            sourceId: 'forge',
            durationMs: 4000,
            stackMode: 'refresh',
            modifiers: { allInDr: 0.25 },
          },
        };
      }
      return null;
    case 'chrono_spark':
      if (trigger === 'skill5') {
        icdMap.set(perk, now + 10000);
        return {
          grantAura: {
            id: 'forge_chrono_spark',
            name: 'Chrono Spark',
            kind: 'BUFF',
            sourceId: 'forge',
            durationMs: 6000,
            stackMode: 'refresh',
            modifiers: { haste: 0.15, manaCostMult: 0.85 },
          },
        };
      }
      return null;
    case 'vampiric_edge':
      if (trigger === 'crit' && (state.damageDealt ?? 0) > 0) {
        icdMap.set(perk, now + 2000);
        const heal = Math.min(Math.round(state.maxHp * 0.10), Math.max(1, Math.round((state.damageDealt ?? 0) * 0.12)));
        return { healHp: heal };
      }
      return null;
    case 'elysium_flow':
      if (trigger === 'skill3') {
        icdMap.set(perk, now + 6000);
        const missingRatio = clamp(1 - state.currentMana / MAX_MANA, 0, 1);
        return { manaGain: Math.max(5, Math.round(25 * missingRatio)) };
      }
      return null;
    default:
      return null;
  }
}

/** 3-Phase Raid Boss phase resolver (Malakor: 100%->65% P1, 65%->30% P2, <30% P3). */
export function resolveBossPhase(hp: number, maxHp: number): 1 | 2 | 3 {
  const ratio = hp / Math.max(1, maxHp);
  if (ratio <= 0.30) return 3;
  if (ratio <= 0.65) return 2;
  return 1;
}
