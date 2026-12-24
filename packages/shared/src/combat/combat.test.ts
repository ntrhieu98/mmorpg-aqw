import { describe, expect, it } from 'vitest';
import {
  ALL_IN_DR_CAP,
  ALL_OUT_MIN_MULT,
  HASTE_CAP,
  computeDerivedStats,
  computeIncomingDamageMultiplier,
  effectiveCooldownMs,
  effectiveGcdMs,
  rankForCp,
  type ForgePerkId,
  type StatModelId,
} from './stats.js';
import {
  applyAura,
  canSwitchClass,
  collectAuraModifiers,
  computeManaModelGain,
  evaluateForgePerkProc,
  pruneExpiredAuras,
  resolveBossPhase,
  resolveDotTick,
  resolveHit,
  resolveMonsterTarget,
  type ActiveAura,
} from './engine.js';
import { CLASSES, WORLD_MAPS } from '../data/world-catalog.js';

describe('Shared Combat Math & Hard Server Caps', () => {
  it('enforces Haste hard cap at 50% regardless of stacked buffs & enhancements', () => {
    const stats = computeDerivedStats({
      level: 50,
      statModel: 'OFFENSIVE_CASTER',
      enhancements: {
        weapon: { type: 'wizard', level: 50 },
        class: { type: 'wizard', level: 50 },
      },
      auras: [{ haste: 0.45 }, { haste: 0.60 }],
    });
    expect(stats.haste).toBe(HASTE_CAP);
    expect(effectiveCooldownMs(10000, stats.haste)).toBe(5000);
    expect(effectiveGcdMs(stats.haste)).toBe(750);
  });

  it('enforces All-In DR cap at 80% and layers multiplicatively with Phys/Mag DR', () => {
    const tank = computeDerivedStats({
      level: 30,
      statModel: 'TANK_MELEE',
      auras: [{ allInDr: 0.95, physInDr: 0.50 }],
    });
    expect(tank.allInDr).toBe(ALL_IN_DR_CAP); // capped at 0.80 -> 0.20 multiplier
    // Multiplicative cross-layer: (1 - 0.80) * (1 - 0.50) = 0.20 * 0.50 = 0.10
    const physMult = computeIncomingDamageMultiplier(tank, 'physical');
    expect(physMult).toBeCloseTo(0.10, 5);
    // True damage bypasses DR
    expect(computeIncomingDamageMultiplier(tank, 'true')).toBe(1.0);
  });

  it('floors All-Out outgoing damage penalty at -90% (minimum 10% damage output)', () => {
    const weakened = computeDerivedStats({
      level: 20,
      statModel: 'POWER_MELEE',
      auras: [{ allOutPenalty: 0.75 }, { allOutPenalty: 0.80 }],
    });
    expect(weakened.allOutMult).toBe(ALL_OUT_MIN_MULT);
  });

  it('guarantees DoT ticks NEVER crit even with 100% crit chance & forcedCrit=true', () => {
    const caster = computeDerivedStats({
      level: 30,
      statModel: 'POWER_CASTER',
      auras: [{ critChance: 1.5, critMult: 3.0 }],
    });
    const target = computeDerivedStats({ level: 30, statModel: 'TANK_MELEE' });

    const hitRes = resolveHit({
      attackerStats: caster,
      targetStats: target,
      weaponMinDmg: 50,
      weaponMaxDmg: 50,
      damageType: 'magical',
      skillMult: 1.0,
      isDotTick: true,
      forcedCrit: true,
      rng: () => 0.0,
    });
    expect(hitRes.crit).toBe(false);
    expect(hitRes.dodged).toBe(false);

    const tickRes = resolveDotTick(120, 3, target, 'magical');
    expect(tickRes.crit).toBe(false);
    expect(tickRes.damage).toBeGreaterThan(0);
  });

  it('computes all 8 Stat Models cleanly with equip/unequip symmetry (zero stat leaks)', () => {
    const models: StatModelId[] = [
      'TANK_MELEE', 'DODGE_MELEE', 'POWER_MELEE', 'DEFENSIVE_CASTER',
      'OFFENSIVE_CASTER', 'POWER_CASTER', 'FULL_HYBRID', 'LUCK_HYBRID',
    ];
    for (const model of models) {
      const base = computeDerivedStats({ level: 25, statModel: model });
      const withGear = computeDerivedStats({
        level: 25,
        statModel: model,
        enhancements: {
          weapon: { type: 'lucky', level: 25, perk: 'penitence' },
          cape: { type: 'fighter', level: 25 },
        },
      });
      expect(withGear.maxHp).toBeGreaterThan(base.maxHp);
      expect(withGear.allInDr).toBeCloseTo(0.20, 5);
      // Recomputing without gear returns exact baseline
      const restored = computeDerivedStats({ level: 25, statModel: model });
      expect(restored).toEqual(base);
    }
  });

  it('validates all 4 Class Mana Models accurately', () => {
    expect(computeManaModelGain('WARRIOR_TANK', 'damaged', 300, 1000).manaDelta).toBe(13);
    expect(computeManaModelGain('MAGE_CASTER', 'crit').manaDelta).toBe(22);
    const rogueDodge = computeManaModelGain('ROGUE_DODGE', 'dodge', 0, 1000);
    expect(rogueDodge.manaDelta).toBe(14);
    expect(rogueDodge.hpDelta).toBe(50);
    expect(computeManaModelGain('HEALER_SUPPORT', 'heal_cast').manaDelta).toBe(12);
    expect(computeManaModelGain('HEALER_SUPPORT', 'ally_linked_hit').manaDelta).toBe(6);
  });

  it('handles Stackable Auras maxStacks, expiry pruning, and Taunt aggro override', () => {
    const auras = new Map<string, ActiveAura>();
    for (let i = 0; i < 6; i++) {
      applyAura(auras, {
        id: 'nightshade_venom',
        name: 'Nightshade',
        kind: 'DOT',
        sourceId: 'p1',
        durationMs: 5000,
        stackMode: 'stack_refresh',
        maxStacks: 3,
        modifiers: { allOutPenalty: 0.05 },
      }, 1000 + i * 100);
    }
    expect(auras.get('nightshade_venom')?.stacks).toBe(3);
    expect(collectAuraModifiers(auras, 2000)).toHaveLength(3);

    // Taunt overrides higher-threat player p2
    applyAura(auras, {
      id: 'taunt_focus',
      name: 'Taunted',
      kind: 'TAUNT',
      sourceId: 'tank1',
      durationMs: 5000,
      stackMode: 'overwrite',
    }, 2000);
    const target = resolveMonsterTarget(
      auras,
      new Map([['p2', 9999], ['tank1', 50]]),
      new Set(['p2', 'tank1']),
      2500,
    );
    expect(target).toBe('tank1');

    // Prune after expiration
    const pruned = pruneExpiredAuras(auras, 9000);
    expect(pruned.length).toBe(2);
    expect(auras.size).toBe(0);
  });

  it('blocks class swap race condition while in combat and unlocks Rank 1..10 passives', () => {
    expect(canSwitchClass(5000, 4999).ok).toBe(false);
    expect(canSwitchClass(5000, 5000).ok).toBe(true);
    expect(rankForCp(0)).toBe(1);
    expect(rankForCp(380)).toBe(4);
    expect(rankForCp(4200)).toBe(10);
  });

  it('triggers Forge perks deterministically and respects ICD', () => {
    const icd = new Map<ForgePerkId, number>();
    const proc1 = evaluateForgePerkProc('emberbrand', 'auto_hit', { currentHp: 500, maxHp: 1000, currentMana: 50, damageDealt: 100 }, icd, 1000, () => 0.1);
    expect(proc1?.bonusDamage).toBe(115);
    const procDuringIcd = evaluateForgePerkProc('emberbrand', 'auto_hit', { currentHp: 500, maxHp: 1000, currentMana: 50, damageDealt: 100 }, icd, 2000, () => 0.1);
    expect(procDuringIcd).toBeNull();

    const aegis = evaluateForgePerkProc('aegis_ward', 'damaged', { currentHp: 400, maxHp: 1000, currentMana: 50 }, icd, 1000);
    expect(aegis?.grantAura?.modifiers?.allInDr).toBe(0.25);

    const elysium = evaluateForgePerkProc('elysium_flow', 'skill3', { currentHp: 1000, maxHp: 1000, currentMana: 0 }, icd, 1000);
    expect(elysium?.manaGain).toBe(25);
  });

  it('resolves 3-Phase Raid Boss thresholds and validates 9 Maps + 10 Classes catalog', () => {
    expect(resolveBossPhase(18500, 18500)).toBe(1);
    expect(resolveBossPhase(11000, 18500)).toBe(2);
    expect(resolveBossPhase(5000, 18500)).toBe(3);
    expect(Object.keys(WORLD_MAPS)).toHaveLength(9);
    expect(Object.keys(CLASSES)).toHaveLength(10);
  });
});

describe('gear stats', () => {
  const plain = computeDerivedStats({ level: 8, statModel: 'TANK_MELEE' });

  it('adds the max HP share and damage reduction of worn gear, under the reduction cap', () => {
    const worn = computeDerivedStats({ level: 8, statModel: 'TANK_MELEE', gear: [{ hpPct: 0.04 }, { hpPct: 0.06, damageReduction: 0.03 }, {}] });
    expect(Math.abs(worn.maxHp - plain.maxHp * 1.1)).toBeLessThan(1);
    expect(worn.allInDr).toBeCloseTo(0.03);
    expect(computeDerivedStats({ level: 8, statModel: 'TANK_MELEE', gear: [{ damageReduction: 5 }] }).allInDr).toBe(ALL_IN_DR_CAP);
  });
});
