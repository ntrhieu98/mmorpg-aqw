// Complete Clean-Room Vertical Slice Data Catalog:
// 5 Map Biomes | 6 Classes (4 Starter + 2 Unlockable) | Monsters & 3-Phase Raid Boss |
// Items, Potions (Slot 6), Enhancements, Quests, 3 Reputation Factions, Shops & Merge Recipes.
import type { AuraStatModifiers, StatModelId } from '../combat/stats.js';
import type { AuraKind, AuraStackMode, ManaModelId } from '../combat/engine.js';

export interface SkillDef {
  slot: 1 | 2 | 3 | 4 | 5;
  id: string;
  name: string;
  unlockRank: 1 | 2 | 3 | 5;
  manaCost: number;
  cooldownMs: number;
  range: number;
  damageType: 'physical' | 'magical' | 'hybrid' | 'true';
  kind: 'damage' | 'dot' | 'aoe' | 'buff' | 'party_heal' | 'hp_damage';
  damageMult: number;
  maxTargets?: number;
  healPct?: number;
  hpScalePct?: number;
  unavoidable?: boolean;
  executeBelowHpPct?: number;
  executeBonusMult?: number;
  comboRequiresDebuff?: string;
  comboBonusMult?: number;
  applyDebuff?: {
    id: string;
    name: string;
    kind: AuraKind;
    durationMs: number;
    stackMode: AuraStackMode;
    maxStacks?: number;
    modifiers?: AuraStatModifiers;
    dotPowerMult?: number;
  };
  applySelfBuff?: {
    id: string;
    name: string;
    kind: AuraKind;
    durationMs: number;
    stackMode: AuraStackMode;
    modifiers?: AuraStatModifiers;
    charges?: number;
  };
  anim: 'auto_attack_1' | 'auto_attack_2' | 'cast_spell' | 'heavy_slam' | 'dodge_back';
  vfx: string;
  desc: string;
}

export interface ClassDef {
  id: string;
  name: string;
  archetype: string;
  statModel: StatModelId;
  manaModel: ManaModelId;
  starter: boolean;
  unlockFaction?: { factionId: string; rank: number };
  baseAutoMs: number;
  passiveRank4: { name: string; desc: string; modifiers: AuraStatModifiers };
  passiveRank10: { name: string; desc: string; modifiers: AuraStatModifiers };
  skills: [SkillDef, SkillDef, SkillDef, SkillDef, SkillDef];
  defaultVisualSet: string;
}

export interface EconomyItemDef {
  id: string;
  name: string;
  category: 'weapon' | 'armor' | 'helm' | 'cape' | 'pet' | 'class' | 'potion' | 'token' | 'temp_quest';
  rarity: 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
  storageTag: 'NORMAL' | 'ARCHIVE_FREE';
  unique: boolean;
  maxStack: number;
  goldPrice: number;
  gemPrice: number;
  minDmg?: number;
  maxDmg?: number;
  visualId?: string;
  potionEffect?: { healHpPct?: number; restoreMp?: number; cooldownMs: number };
  desc: string;
}

export interface MonsterDef {
  id: string;
  name: string;
  level: number;
  maxHp: number;
  minDmg: number;
  maxDmg: number;
  attackMs: number;
  xp: number;
  cp: number;
  gold: number;
  respawnMs: number;
  isBoss?: boolean;
  isRaidBoss?: boolean;
  factionRep?: { factionId: string; amount: number };
  drops: Array<{ itemId: string; chance: number; qty?: number; questId?: string }>;
}

export interface QuestDef {
  id: string;
  name: string;
  giverNpcId: string;
  mapId: string;
  objectives: Array<{ kind: 'kill' | 'collect_temp' | 'collect_item'; targetId: string; count: number; label: string }>;
  rewards: {
    xp: number;
    cp: number;
    gold: number;
    gems?: number;
    factionRep?: { factionId: string; amount: number };
    itemIds?: string[];
  };
}

export interface MergeRecipeDef {
  id: string;
  outputItemId: string;
  requiredFaction?: { factionId: string; rank: number };
  goldCost: number;
  ingredients: Array<{ itemId: string; qty: number }>;
}

export interface WorldMapCellDef {
  id: string;
  title: string;
  safeZone?: boolean;
  walkmesh: Array<[number, number]>;
  pads: Record<string, { x: number; y: number; facing: 1 | -1 }>;
  exits: Array<{ id: string; label: string; x: number; y: number; targetMap?: string; targetCell: string; targetPad: string }>;
  npcs: Array<{ id: string; name: string; role: 'quest' | 'shop' | 'merge' | 'bank' | 'salon' | 'travel' | 'inn'; x: number; y: number }>;
  spawns: Array<{ monsterId: string; x: number; y: number }>;
}

export interface WorldMapDef {
  id: string;
  name: string;
  biome: 'hub' | 'forest' | 'citadel' | 'crypt' | 'rift';
  levelRange: string;
  publicCap: number;
  startCell: string;
  startPad: string;
  cells: Record<string, WorldMapCellDef>;
}

export const FACTIONS = {
  order_of_light: { id: 'order_of_light', name: 'Order of Light', alignment: 'Good' as const },
  shadow_covenant: { id: 'shadow_covenant', name: 'Shadow Covenant', alignment: 'Evil' as const },
  rift_wardens: { id: 'rift_wardens', name: 'Rift Wardens', alignment: 'Chaos' as const },
};

export const REP_RANK_THRESHOLDS = [0, 300, 900, 1800, 3200, 5200, 8000, 11800, 16800, 23500] as const;

export function repRankForPoints(rep: number): number {
  let rank = 1;
  for (let i = 0; i < REP_RANK_THRESHOLDS.length; i++) {
    if (rep >= REP_RANK_THRESHOLDS[i]!) rank = i + 1;
  }
  return rank;
}

export const CLASSES: Record<string, ClassDef> = {
  vanguard: {
    id: 'vanguard',
    name: 'Vanguard',
    archetype: 'Warrior / Tank',
    statModel: 'TANK_MELEE',
    manaModel: 'WARRIOR_TANK',
    starter: true,
    baseAutoMs: 2000,
    defaultVisualSet: 'vanguard_knight',
    passiveRank4: { name: 'Iron Resolve', desc: '+15% Max HP & +15% Attack Power', modifiers: { hpPct: 0.15, apPct: 0.15 } },
    passiveRank10: { name: 'Bastion Mastery', desc: '+15% Crit Multiplier & +10% All-In DR', modifiers: { critMult: 0.15, allInDr: 0.10 } },
    skills: [
      { slot: 1, id: 'vg_auto', name: 'Vanguard Cleave', unlockRank: 1, manaCost: 0, cooldownMs: 0, range: 165, damageType: 'physical', kind: 'damage', damageMult: 1.0, anim: 'auto_attack_1', vfx: 'slash', desc: 'Steady melee strike. Generates MP on hit and when struck.' },
      { slot: 2, id: 'vg_break', name: 'Armor Break', unlockRank: 1, manaCost: 15, cooldownMs: 3500, range: 165, damageType: 'physical', kind: 'damage', damageMult: 1.65, anim: 'auto_attack_2', vfx: 'heavy_slash', applyDebuff: { id: 'armor_shred', name: 'Armor Shred', kind: 'DEBUFF', durationMs: 6000, stackMode: 'refresh', modifiers: { allInVuln: 0.20 } }, desc: '1.65x slash applying Armor Shred (+20% damage taken 6s).' },
      { slot: 3, id: 'vg_taunt', name: 'Shield Slam', unlockRank: 2, manaCost: 20, cooldownMs: 7000, range: 165, damageType: 'physical', kind: 'damage', damageMult: 1.35, anim: 'heavy_slam', vfx: 'shock', applyDebuff: { id: 'taunt_focus', name: 'Taunted', kind: 'TAUNT', durationMs: 5500, stackMode: 'overwrite' }, desc: 'Taunts enemy onto you for 5.5s (essential for Raid Boss nukes!).' },
      { slot: 4, id: 'vg_focus', name: 'Battle Focus', unlockRank: 3, manaCost: 25, cooldownMs: 12000, range: 0, damageType: 'physical', kind: 'buff', damageMult: 0, anim: 'cast_spell', vfx: 'gold_aura', applySelfBuff: { id: 'battle_focus', name: 'Battle Focus', kind: 'BUFF', durationMs: 7000, stackMode: 'refresh', charges: 3, modifiers: { haste: 0.25 } }, desc: 'Next 3 attacks are guaranteed Crits; +25% Haste for 7s.' },
      { slot: 5, id: 'vg_bulwark', name: 'Bulwark Cleave', unlockRank: 5, manaCost: 30, cooldownMs: 12000, range: 175, damageType: 'physical', kind: 'damage', damageMult: 2.75, anim: 'heavy_slam', vfx: 'crimson_cleave', applySelfBuff: { id: 'bulwark_guard', name: 'Bulwark Guard', kind: 'BUFF', durationMs: 6500, stackMode: 'refresh', modifiers: { allInDr: 0.40 } }, desc: '2.75x heroic cleave & +40% All-In DR for 6.5s.' },
    ],
  },
  arcanist: {
    id: 'arcanist',
    name: 'Arcanist',
    archetype: 'Mage / AoE Caster',
    statModel: 'OFFENSIVE_CASTER',
    manaModel: 'MAGE_CASTER',
    starter: true,
    baseAutoMs: 2000,
    defaultVisualSet: 'arcanist_mage',
    passiveRank4: { name: 'Astral Focus', desc: '+15% Haste & +15% Spell Power', modifiers: { haste: 0.15, spPct: 0.15 } },
    passiveRank10: { name: 'Supernova Mind', desc: '+20% Crit Multiplier & +10% Crit Chance', modifiers: { critMult: 0.20, critChance: 0.10 } },
    skills: [
      { slot: 1, id: 'ar_auto', name: 'Arcane Bolt', unlockRank: 1, manaCost: 0, cooldownMs: 0, range: 420, damageType: 'magical', kind: 'damage', damageMult: 0.90, anim: 'cast_spell', vfx: 'arcane_bolt', desc: 'Ranged arcane bolt. Restores 12 MP (22 on Crit).' },
      { slot: 2, id: 'ar_pyro', name: 'Pyroclasm', unlockRank: 1, manaCost: 20, cooldownMs: 3500, range: 420, damageType: 'magical', kind: 'dot', damageMult: 1.75, comboRequiresDebuff: 'frostbite', comboBonusMult: 2.0, anim: 'cast_spell', vfx: 'fireball', applyDebuff: { id: 'scorch_dot', name: 'Scorched', kind: 'DOT', durationMs: 6500, stackMode: 'independent', dotPowerMult: 0.45 }, desc: '1.75x flame + Scorched DoT. 2x Shatter burst vs Frostbite!' },
      { slot: 3, id: 'ar_frost', name: 'Frostbite', unlockRank: 2, manaCost: 18, cooldownMs: 5000, range: 420, damageType: 'magical', kind: 'damage', damageMult: 1.40, anim: 'cast_spell', vfx: 'ice_shard', applyDebuff: { id: 'frostbite', name: 'Frostbite', kind: 'DEBUFF', durationMs: 8000, stackMode: 'refresh', modifiers: { haste: -0.30, allOutPenalty: 0.20 } }, desc: 'Applies Frostbite (-30% Haste, -20% enemy damage). Primes Pyroclasm!' },
      { slot: 4, id: 'ar_nova', name: 'Nova Detonation', unlockRank: 3, manaCost: 28, cooldownMs: 8500, range: 420, damageType: 'magical', kind: 'aoe', maxTargets: 4, damageMult: 1.70, anim: 'cast_spell', vfx: 'explosion', desc: 'Room AoE blast hitting up to 4 monsters.' },
      { slot: 5, id: 'ar_shield', name: 'Aether Barrier', unlockRank: 5, manaCost: 22, cooldownMs: 14000, range: 0, damageType: 'magical', kind: 'buff', damageMult: 0, anim: 'cast_spell', vfx: 'arcane_shield', applySelfBuff: { id: 'aether_barrier', name: 'Aether Barrier', kind: 'BUFF', durationMs: 8000, stackMode: 'refresh', modifiers: { manaShieldPct: 0.65, allInDr: 0.15 } }, desc: 'Redirects 65% damage to Mana + 15% DR for 8s.' },
    ],
  },
  shadowblade: {
    id: 'shadowblade',
    name: 'Shadowblade',
    archetype: 'Rogue / Dodge DPS',
    statModel: 'DODGE_MELEE',
    manaModel: 'ROGUE_DODGE',
    starter: true,
    baseAutoMs: 1550,
    defaultVisualSet: 'dreadlord_champion',
    passiveRank4: { name: 'Phantom Reflex', desc: '+15% Dodge & +15% Crit Chance', modifiers: { dodgeChance: 0.15, critChance: 0.15 } },
    passiveRank10: { name: 'Lethal Tempo', desc: '+15% All-Out Damage & +10% Haste', modifiers: { allOutBonus: 0.15, haste: 0.10 } },
    skills: [
      { slot: 1, id: 'sb_auto', name: 'Twin Strike', unlockRank: 1, manaCost: 0, cooldownMs: 0, range: 155, damageType: 'physical', kind: 'damage', damageMult: 0.92, anim: 'auto_attack_1', vfx: 'slash', desc: 'Rapid strike (1.55s). Dodging restores 14 MP & 5% HP!' },
      { slot: 2, id: 'sb_venom', name: 'Nightshade', unlockRank: 1, manaCost: 15, cooldownMs: 3500, range: 155, damageType: 'physical', kind: 'dot', damageMult: 1.25, anim: 'auto_attack_2', vfx: 'venom', applyDebuff: { id: 'nightshade_venom', name: 'Nightshade', kind: 'DOT', durationMs: 8000, stackMode: 'stack_refresh', maxStacks: 3, dotPowerMult: 0.35 }, desc: 'Stacking Venom DoT (up to 3 stacks). Primes Eviscerate!' },
      { slot: 3, id: 'sb_veil', name: 'Shadow Veil', unlockRank: 2, manaCost: 18, cooldownMs: 10000, range: 0, damageType: 'physical', kind: 'buff', damageMult: 0, anim: 'dodge_back', vfx: 'shadow_step', applySelfBuff: { id: 'shadow_veil', name: 'Shadow Veil', kind: 'BUFF', durationMs: 7000, stackMode: 'refresh', modifiers: { dodgeChance: 0.55, haste: 0.25 } }, desc: '+55% Dodge & +25% Haste for 7s (evades Raid nukes!).' },
      { slot: 4, id: 'sb_exec', name: 'Heartseeker', unlockRank: 3, manaCost: 20, cooldownMs: 6000, range: 165, damageType: 'physical', kind: 'damage', damageMult: 1.85, executeBelowHpPct: 0.45, executeBonusMult: 1.50, anim: 'auto_attack_2', vfx: 'crimson_cleave', desc: '1.85x lunge; +50% execute damage below 45% HP.' },
      { slot: 5, id: 'sb_evis', name: 'Eviscerate', unlockRank: 5, manaCost: 28, cooldownMs: 9500, range: 165, damageType: 'physical', kind: 'damage', damageMult: 2.30, comboRequiresDebuff: 'nightshade_venom', comboBonusMult: 1.75, anim: 'heavy_slam', vfx: 'venom', desc: 'Lethal finisher: +75% burst if target has Nightshade!' },
    ],
  },
  luminar: {
    id: 'luminar',
    name: 'Luminar',
    archetype: 'Healer / Support',
    statModel: 'DEFENSIVE_CASTER',
    manaModel: 'HEALER_SUPPORT',
    starter: true,
    baseAutoMs: 2000,
    defaultVisualSet: 'arcanist_mage',
    passiveRank4: { name: 'Grace of Dawn', desc: '+20% Healing & +15% Max HP', modifiers: { healOutPct: 0.20, hpPct: 0.15 } },
    passiveRank10: { name: 'Sanctified Aegis', desc: '+15% All-In DR & +12% Haste', modifiers: { allInDr: 0.15, haste: 0.12 } },
    skills: [
      { slot: 1, id: 'lu_auto', name: 'Radiant Ray', unlockRank: 1, manaCost: 0, cooldownMs: 0, range: 400, damageType: 'magical', kind: 'damage', damageMult: 0.90, anim: 'cast_spell', vfx: 'holy_bolt', desc: 'Light bolt restoring 8 MP.' },
      { slot: 2, id: 'lu_heal', name: 'Mending Light', unlockRank: 1, manaCost: 20, cooldownMs: 4500, range: 0, damageType: 'magical', kind: 'party_heal', damageMult: 0, healPct: 0.34, anim: 'cast_spell', vfx: 'holy_heal', applySelfBuff: { id: 'radiance_hot', name: 'Radiance', kind: 'HOT', durationMs: 6500, stackMode: 'refresh' }, desc: 'Heals self & up to 5 allies in cell + Radiance HoT.' },
      { slot: 3, id: 'lu_pulse', name: 'Pulse of Life', unlockRank: 2, manaCost: 20, cooldownMs: 4500, range: 400, damageType: 'magical', kind: 'hp_damage', damageMult: 1.45, hpScalePct: 0.16, anim: 'cast_spell', vfx: 'holy_pulse', desc: 'Holy strike scaling with 16% of your current HP!' },
      { slot: 4, id: 'lu_link', name: 'Radiant Link', unlockRank: 3, manaCost: 15, cooldownMs: 9000, range: 400, damageType: 'magical', kind: 'damage', damageMult: 1.25, anim: 'cast_spell', vfx: 'holy_bolt', applyDebuff: { id: 'pacified', name: 'Pacified', kind: 'DEBUFF', durationMs: 8000, stackMode: 'refresh', modifiers: { allOutPenalty: 0.25 } }, desc: 'Reduces enemy outgoing damage by 25% for 8s.' },
      { slot: 5, id: 'lu_nova', name: 'Sanctuary Nova', unlockRank: 5, manaCost: 25, cooldownMs: 13000, range: 400, damageType: 'magical', kind: 'aoe', maxTargets: 4, damageMult: 1.75, anim: 'cast_spell', vfx: 'holy_nova', applySelfBuff: { id: 'clear_mind', name: 'Clear Mind', kind: 'BUFF', durationMs: 7000, stackMode: 'refresh', modifiers: { manaCostMult: 0.5, haste: 0.20 } }, desc: 'AoE holy smite + halves MP cost & +20% Haste.' },
    ],
  },
  templar: {
    id: 'templar',
    name: 'Templar',
    archetype: 'Paladin / Hybrid Tank (Unlockable)',
    statModel: 'FULL_HYBRID',
    manaModel: 'WARRIOR_TANK',
    starter: false,
    unlockFaction: { factionId: 'order_of_light', rank: 6 },
    baseAutoMs: 2000,
    defaultVisualSet: 'vanguard_knight',
    passiveRank4: { name: 'Vow of Sunspire', desc: '+20% All-In DR & +20% Healing', modifiers: { allInDr: 0.20, healOutPct: 0.20 } },
    passiveRank10: { name: 'Dawn Champion', desc: '+20% All-Out Damage & +15% Max HP', modifiers: { allOutBonus: 0.20, hpPct: 0.15 } },
    skills: [
      { slot: 1, id: 'tp_auto', name: 'Dawn Strike', unlockRank: 1, manaCost: 0, cooldownMs: 0, range: 170, damageType: 'hybrid', kind: 'damage', damageMult: 1.05, anim: 'auto_attack_1', vfx: 'slash', desc: 'Hybrid radiant melee cleave.' },
      { slot: 2, id: 'tp_cons', name: 'Consecrate', unlockRank: 1, manaCost: 18, cooldownMs: 4500, range: 260, damageType: 'magical', kind: 'aoe', maxTargets: 4, damageMult: 1.55, anim: 'cast_spell', vfx: 'holy_nova', desc: 'AoE consecrated blast damaging up to 4 foes.' },
      { slot: 3, id: 'tp_oath', name: 'Oath of Iron', unlockRank: 2, manaCost: 22, cooldownMs: 8000, range: 220, damageType: 'hybrid', kind: 'damage', damageMult: 1.3, anim: 'heavy_slam', vfx: 'gold_aura', applyDebuff: { id: 'oath_taunt', name: 'Taunted', kind: 'TAUNT', durationMs: 6000, stackMode: 'overwrite' }, applySelfBuff: { id: 'oath_iron', name: 'Oath of Iron', kind: 'BUFF', durationMs: 6500, stackMode: 'refresh', modifiers: { allInDr: 0.45 } }, desc: 'Taunts target 6s and grants +45% All-In DR!' },
      { slot: 4, id: 'tp_judge', name: "Light's Judgment", unlockRank: 3, manaCost: 20, cooldownMs: 8500, range: 240, damageType: 'hybrid', kind: 'damage', damageMult: 1.75, anim: 'heavy_slam', vfx: 'shock', applyDebuff: { id: 'judge_stun', name: 'Stunned', kind: 'STUN', durationMs: 2500, stackMode: 'overwrite' }, desc: 'Stuns target 2.5s and deals heavy hybrid damage.' },
      { slot: 5, id: 'tp_reckon', name: 'Solar Reckoning', unlockRank: 5, manaCost: 30, cooldownMs: 12000, range: 240, damageType: 'hybrid', kind: 'damage', damageMult: 3.0, unavoidable: true, anim: 'heavy_slam', vfx: 'holy_nova', desc: 'Unavoidable 3.0x radiant finisher.' },
    ],
  },
  soulbinder: {
    id: 'soulbinder',
    name: 'Soulbinder',
    archetype: 'Necromancer / DoT Master (Unlockable)',
    statModel: 'POWER_CASTER',
    manaModel: 'MAGE_CASTER',
    starter: false,
    unlockFaction: { factionId: 'shadow_covenant', rank: 6 },
    baseAutoMs: 2000,
    defaultVisualSet: 'dreadlord_champion',
    passiveRank4: { name: 'Grave Conduit', desc: '+18% Spell Power & +12% Crit Chance', modifiers: { spPct: 0.18, critChance: 0.12 } },
    passiveRank10: { name: 'Dread Sovereign', desc: '+20% All-Out Damage & +15% Haste', modifiers: { allOutBonus: 0.20, haste: 0.15 } },
    skills: [
      { slot: 1, id: 'so_auto', name: 'Soul Lash', unlockRank: 1, manaCost: 0, cooldownMs: 0, range: 410, damageType: 'magical', kind: 'damage', damageMult: 0.95, anim: 'cast_spell', vfx: 'arcane_bolt', desc: 'Dark spectral lash.' },
      { slot: 2, id: 'so_curse', name: 'Withering Curse', unlockRank: 1, manaCost: 16, cooldownMs: 3500, range: 410, damageType: 'magical', kind: 'dot', damageMult: 1.35, anim: 'cast_spell', vfx: 'venom', applyDebuff: { id: 'wither_dot', name: 'Withering', kind: 'DOT', durationMs: 8500, stackMode: 'stack_refresh', maxStacks: 4, dotPowerMult: 0.40, modifiers: { allOutPenalty: 0.08 } }, desc: 'Stacking dark DoT (4 stacks) weakening enemy damage.' },
      { slot: 3, id: 'so_pact', name: 'Blood Pact', unlockRank: 2, manaCost: 0, cooldownMs: 10000, range: 0, damageType: 'magical', kind: 'buff', damageMult: 0, anim: 'cast_spell', vfx: 'shadow_step', applySelfBuff: { id: 'blood_pact', name: 'Blood Pact', kind: 'BUFF', durationMs: 8000, stackMode: 'refresh', modifiers: { allOutBonus: 0.35, haste: 0.20 } }, desc: 'Grants +35% All-Out Damage & +20% Haste for 8s.' },
      { slot: 4, id: 'so_drain', name: 'Drain Essence', unlockRank: 3, manaCost: 22, cooldownMs: 6500, range: 410, damageType: 'magical', kind: 'damage', damageMult: 1.90, anim: 'cast_spell', vfx: 'arcane_shield', desc: 'Heavy dark burst that heals you for 60% of damage dealt.' },
      { slot: 5, id: 'so_reaper', name: "Reaper's Command", unlockRank: 5, manaCost: 30, cooldownMs: 11000, range: 410, damageType: 'magical', kind: 'aoe', maxTargets: 4, damageMult: 2.35, comboRequiresDebuff: 'wither_dot', comboBonusMult: 1.5, anim: 'cast_spell', vfx: 'explosion', desc: 'AoE spectral scythe dealing +50% burst on Withered foes!' },
    ],
  },
};

export const ECONOMY_ITEMS: Record<string, EconomyItemDef> = {
  // Starter & Shop Gear
  weapon_vanguard_greatsword: { id: 'weapon_vanguard_greatsword', name: 'Sunforged Claymore', category: 'weapon', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 250, gemPrice: 0, minDmg: 26, maxDmg: 42, visualId: 'weapon_vanguard_greatsword', desc: 'Heroic Hearthspire greatsword.' },
  weapon_arcanist_staff: { id: 'weapon_arcanist_staff', name: 'Crescent Aether Staff', category: 'weapon', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 400, gemPrice: 0, minDmg: 30, maxDmg: 48, visualId: 'weapon_arcanist_staff', desc: 'Channeling staff of Astral mages.' },
  weapon_dreadlord_runeblade: { id: 'weapon_dreadlord_runeblade', name: 'Fracture Soulreaver', category: 'weapon', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 400, minDmg: 48, maxDmg: 74, visualId: 'weapon_dreadlord_runeblade', desc: 'Legendary runeblade forged from Rift Shards (0 Bank slots!).' },
  armor_vanguard: { id: 'armor_vanguard', name: 'Vanguard Broadplate', category: 'armor', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 300, gemPrice: 0, visualId: 'armor_vanguard', desc: 'Classic Hearthspire plate armor.' },
  armor_arcanist: { id: 'armor_arcanist', name: 'Astral Archmage Regalia', category: 'armor', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 450, gemPrice: 0, visualId: 'armor_arcanist', desc: 'Rune-woven archmage vestments.' },
  armor_dreadlord: { id: 'armor_dreadlord', name: 'Dreadkeep Dragonlord Plate', category: 'armor', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 500, visualId: 'armor_dreadlord', desc: 'Sovereign dragon-scale plate (0 Bank slots!).' },
  helm_vanguard_plumed: { id: 'helm_vanguard_plumed', name: 'Hearthspire Plumed Greathelm', category: 'helm', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 180, gemPrice: 0, visualId: 'helm_vanguard_plumed', desc: 'Visored knight greathelm.' },
  helm_arcanist_hat: { id: 'helm_arcanist_hat', name: 'Starweave Pointed Hat', category: 'helm', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 220, gemPrice: 0, visualId: 'helm_arcanist_hat', desc: 'Archmage star-stitched hat.' },
  helm_dreadlord_crown: { id: 'helm_dreadlord_crown', name: 'Horned Crown of Dreadkeep', category: 'helm', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 300, visualId: 'helm_dreadlord_crown', desc: 'Crowned horns of Dreadkeep.' },
  cape_vanguard_royal: { id: 'cape_vanguard_royal', name: 'Royal Vanguard Mantle', category: 'cape', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 160, gemPrice: 0, visualId: 'cape_vanguard_royal', desc: 'Sweeping heraldic cloak.' },
  cape_arcanist_mantle: { id: 'cape_arcanist_mantle', name: 'Astral Rune Shroud', category: 'cape', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 220, gemPrice: 0, visualId: 'cape_arcanist_mantle', desc: 'Starlit mage cape.' },
  cape_dreadlord_wings: { id: 'cape_dreadlord_wings', name: 'Sovereign Dragon Wings', category: 'cape', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 450, visualId: 'cape_dreadlord_wings', desc: 'Sweeping dragon wings (0 Bank slots!).' },
  pet_aether_wisp: { id: 'pet_aether_wisp', name: 'Luminous Aether Sprite', category: 'pet', rarity: 'epic', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 150, visualId: 'pet_aether_wisp', desc: 'Faithful glowing sprite companion.' },

  // Unlockable Classes as Merge Rewards
  class_templar: { id: 'class_templar', name: 'Templar Class Token', category: 'class', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, desc: 'Unlocks the Templar (Paladin) hybrid tank class.' },
  class_soulbinder: { id: 'class_soulbinder', name: 'Soulbinder Class Token', category: 'class', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, desc: 'Unlocks the Soulbinder (Necromancer) DoT class.' },

  // Slot 6 Consumables
  potion_crimson_tonic: { id: 'potion_crimson_tonic', name: 'Crimson Vitality Tonic', category: 'potion', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 50, goldPrice: 45, gemPrice: 0, potionEffect: { healHpPct: 0.40, restoreMp: 30, cooldownMs: 12000 }, desc: 'Slot 6: Instantly restores 40% HP and 30 MP.' },

  // Farmable Tokens & Temp Quest Items
  token_oak_essence: { id: 'token_oak_essence', name: 'Oakwood Essence', category: 'token', rarity: 'uncommon', storageTag: 'NORMAL', unique: false, maxStack: 300, goldPrice: 0, gemPrice: 0, desc: 'Dropped by Oakwood monsters for Merge crafting.' },
  token_dawn_crest: { id: 'token_dawn_crest', name: 'Sunspire Dawn Crest', category: 'token', rarity: 'rare', storageTag: 'NORMAL', unique: false, maxStack: 300, goldPrice: 0, gemPrice: 0, desc: 'Order of Light commendation token.' },
  token_shadow_sigil: { id: 'token_shadow_sigil', name: 'Dreadkeep Shadow Sigil', category: 'token', rarity: 'rare', storageTag: 'NORMAL', unique: false, maxStack: 300, goldPrice: 0, gemPrice: 0, desc: 'Shadow Covenant dark seal.' },
  token_rift_shard: { id: 'token_rift_shard', name: 'Fracture Rift Shard', category: 'token', rarity: 'epic', storageTag: 'ARCHIVE_FREE', unique: false, maxStack: 500, goldPrice: 0, gemPrice: 0, desc: 'Crystallized Chaos dropped by Malakor.' },
  temp_goblin_badge: { id: 'temp_goblin_badge', name: 'Briar Goblin Fang', category: 'temp_quest', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 20, goldPrice: 0, gemPrice: 0, desc: 'Temporary quest proof.' },
};

export const MERGE_RECIPES: Record<string, MergeRecipeDef> = {
  merge_soulreaver: {
    id: 'merge_soulreaver',
    outputItemId: 'weapon_dreadlord_runeblade',
    goldCost: 1500,
    ingredients: [{ itemId: 'token_rift_shard', qty: 10 }, { itemId: 'token_shadow_sigil', qty: 5 }],
  },
  merge_dragon_wings: {
    id: 'merge_dragon_wings',
    outputItemId: 'cape_dreadlord_wings',
    goldCost: 1200,
    ingredients: [{ itemId: 'token_rift_shard', qty: 8 }, { itemId: 'token_oak_essence', qty: 6 }],
  },
  merge_templar: {
    id: 'merge_templar',
    outputItemId: 'class_templar',
    requiredFaction: { factionId: 'order_of_light', rank: 6 },
    goldCost: 2000,
    ingredients: [{ itemId: 'token_dawn_crest', qty: 10 }],
  },
  merge_soulbinder: {
    id: 'merge_soulbinder',
    outputItemId: 'class_soulbinder',
    requiredFaction: { factionId: 'shadow_covenant', rank: 6 },
    goldCost: 2000,
    ingredients: [{ itemId: 'token_shadow_sigil', qty: 10 }],
  },
};

export const MONSTERS: Record<string, MonsterDef> = {
  verdant_slime: { id: 'verdant_slime', name: 'Verdant Slime', level: 2, maxHp: 320, minDmg: 14, maxDmg: 22, attackMs: 2200, xp: 65, cp: 45, gold: 28, respawnMs: 4000, drops: [{ itemId: 'token_oak_essence', chance: 0.65 }] },
  briar_goblin: { id: 'briar_goblin', name: 'Briar Goblin', level: 4, maxHp: 460, minDmg: 20, maxDmg: 30, attackMs: 2000, xp: 95, cp: 65, gold: 42, respawnMs: 4500, drops: [{ itemId: 'temp_goblin_badge', chance: 0.85, questId: 'q_oakwood_trial' }, { itemId: 'token_oak_essence', chance: 0.55 }] },
  gnarlroot_warden: { id: 'gnarlroot_warden', name: 'Gnarlroot Warden', level: 8, maxHp: 2200, minDmg: 38, maxDmg: 54, attackMs: 2100, xp: 340, cp: 190, gold: 185, respawnMs: 10000, isBoss: true, drops: [{ itemId: 'token_oak_essence', chance: 1.0, qty: 3 }, { itemId: 'cape_vanguard_royal', chance: 0.35 }] },
  sunspire_sentinel: { id: 'sunspire_sentinel', name: 'Rogue Automaton', level: 12, maxHp: 980, minDmg: 42, maxDmg: 58, attackMs: 2000, xp: 220, cp: 120, gold: 95, respawnMs: 5000, factionRep: { factionId: 'order_of_light', amount: 85 }, drops: [{ itemId: 'token_dawn_crest', chance: 0.7 }] },
  dread_skeleton: { id: 'dread_skeleton', name: 'Dreadkeep Revenant', level: 16, maxHp: 1350, minDmg: 52, maxDmg: 72, attackMs: 1950, xp: 310, cp: 160, gold: 130, respawnMs: 5000, factionRep: { factionId: 'shadow_covenant', amount: 95 }, drops: [{ itemId: 'token_shadow_sigil', chance: 0.7 }] },
  malakor_rift_boss: {
    id: 'malakor_rift_boss',
    name: 'Malakor, Architect of the Fracture',
    level: 30,
    maxHp: 18500,
    minDmg: 85,
    maxDmg: 125,
    attackMs: 2100,
    xp: 2200,
    cp: 650,
    gold: 1100,
    respawnMs: 16000,
    isBoss: true,
    isRaidBoss: true,
    factionRep: { factionId: 'rift_wardens', amount: 450 },
    drops: [
      { itemId: 'token_rift_shard', chance: 1.0, qty: 4 },
      { itemId: 'armor_dreadlord', chance: 0.25 },
      { itemId: 'helm_dreadlord_crown', chance: 0.30 },
    ],
  },
};

export const QUESTS: Record<string, QuestDef> = {
  q_oakwood_trial: {
    id: 'q_oakwood_trial',
    name: 'Oakwood Trail Patrol',
    giverNpcId: 'npc_rowan',
    mapId: 'oakwood-trail',
    objectives: [
      { kind: 'kill', targetId: 'verdant_slime', count: 3, label: 'Defeat Verdant Slimes' },
      { kind: 'collect_temp', targetId: 'temp_goblin_badge', count: 2, label: 'Briar Goblin Fangs' },
    ],
    rewards: { xp: 350, cp: 160, gold: 240, gems: 25, factionRep: { factionId: 'order_of_light', amount: 200 }, itemIds: ['token_oak_essence'] },
  },
  q_sunspire_oath: {
    id: 'q_sunspire_oath',
    name: 'Oath of Sunspire',
    giverNpcId: 'npc_rowan',
    mapId: 'sunspire-keep',
    objectives: [{ kind: 'kill', targetId: 'sunspire_sentinel', count: 4, label: 'Disable Rogue Automatons' }],
    rewards: { xp: 750, cp: 260, gold: 480, factionRep: { factionId: 'order_of_light', amount: 500 }, itemIds: ['token_dawn_crest'] },
  },
  q_dreadkeep_tithe: {
    id: 'q_dreadkeep_tithe',
    name: 'Tithe of Dreadkeep',
    giverNpcId: 'npc_rowan',
    mapId: 'dreadkeep',
    objectives: [{ kind: 'kill', targetId: 'dread_skeleton', count: 4, label: 'Subdue Dreadkeep Revenants' }],
    rewards: { xp: 980, cp: 320, gold: 620, factionRep: { factionId: 'shadow_covenant', amount: 550 }, itemIds: ['token_shadow_sigil'] },
  },
  q_fracture_raid: {
    id: 'q_fracture_raid',
    name: 'Shatter the Fracture (Raid)',
    giverNpcId: 'npc_rowan',
    mapId: 'fracture-rift',
    objectives: [{ kind: 'kill', targetId: 'malakor_rift_boss', count: 1, label: 'Defeat Malakor (3-Phase Raid Boss)' }],
    rewards: { xp: 3200, cp: 800, gold: 1800, gems: 100, factionRep: { factionId: 'rift_wardens', amount: 900 }, itemIds: ['token_rift_shard'] },
  },
};

const STD_WALK: Array<[number, number]> = [[50, 505], [1550, 505], [1560, 695], [40, 695]];
const STD_PADS = {
  Enter: { x: 220, y: 605, facing: 1 as const },
  Spawn: { x: 800, y: 610, facing: 1 as const },
  Left: { x: 140, y: 605, facing: 1 as const },
  Right: { x: 1450, y: 605, facing: -1 as const },
};

export const WORLD_MAPS: Record<string, WorldMapDef> = {
  'citadel-hub': {
    id: 'citadel-hub',
    name: 'Hearthspire Plaza',
    biome: 'hub',
    levelRange: 'Safe Hub',
    publicCap: 20,
    startCell: 'Square',
    startPad: 'Spawn',
    cells: {
      Square: {
        id: 'Square',
        title: 'Hearthspire Town Square',
        safeZone: true,
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [{ id: 'to_gate', label: 'Sanctum Gate ▶', x: 1510, y: 605, targetCell: 'SanctumGate', targetPad: 'Left' }],
        npcs: [
          { id: 'npc_rowan', name: 'Captain Rowan', role: 'quest', x: 310, y: 545 },
          { id: 'npc_sera', name: 'Sera (Color Salon)', role: 'salon', x: 560, y: 540 },
          { id: 'npc_orin', name: 'Vaultkeeper Orin', role: 'bank', x: 1030, y: 540 },
          { id: 'npc_garrick', name: 'Garrick (Forge & Merge)', role: 'merge', x: 1290, y: 545 },
        ],
        spawns: [],
      },
      SanctumGate: {
        id: 'SanctumGate',
        title: 'Hearthspire Sanctum Gate',
        safeZone: true,
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [
          { id: 'to_square', label: '◀ Town Square', x: 90, y: 605, targetCell: 'Square', targetPad: 'Right' },
          { id: 'to_oakwood', label: 'Oakwood Trail ▶', x: 1510, y: 605, targetMap: 'oakwood-trail', targetCell: 'Enter', targetPad: 'Left' },
        ],
        npcs: [{ id: 'npc_pip', name: 'Pip (Inn & World Portal)', role: 'travel', x: 800, y: 545 }],
        spawns: [],
      },
    },
  },
  'oakwood-trail': {
    id: 'oakwood-trail',
    name: 'Oakwood Trail',
    biome: 'forest',
    levelRange: 'Lv 1–10',
    publicCap: 6,
    startCell: 'Enter',
    startPad: 'Left',
    cells: {
      Enter: {
        id: 'Enter',
        title: 'Sunlit Forest Trail',
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [
          { id: 'to_hub', label: '◀ Hearthspire', x: 90, y: 605, targetMap: 'citadel-hub', targetCell: 'SanctumGate', targetPad: 'Right' },
          { id: 'to_glade', label: 'Whispering Glade ▶', x: 1510, y: 605, targetCell: 'Glade', targetPad: 'Left' },
        ],
        npcs: [],
        spawns: [{ monsterId: 'verdant_slime', x: 820, y: 575 }, { monsterId: 'briar_goblin', x: 1080, y: 635 }, { monsterId: 'verdant_slime', x: 1260, y: 585 }],
      },
      Glade: {
        id: 'Glade',
        title: 'Whispering Glade',
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [
          { id: 'to_enter', label: '◀ Forest Trail', x: 90, y: 605, targetCell: 'Enter', targetPad: 'Right' },
          { id: 'to_boss', label: 'Gnarlroot Hollow ▶', x: 1510, y: 605, targetCell: 'Boss', targetPad: 'Left' },
        ],
        npcs: [],
        spawns: [{ monsterId: 'briar_goblin', x: 840, y: 580 }, { monsterId: 'briar_goblin', x: 1120, y: 640 }],
      },
      Boss: {
        id: 'Boss',
        title: 'Gnarlroot Hollow (Mini-Boss)',
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [{ id: 'to_glade', label: '◀ Glade', x: 90, y: 605, targetCell: 'Glade', targetPad: 'Right' }],
        npcs: [],
        spawns: [{ monsterId: 'gnarlroot_warden', x: 1160, y: 600 }],
      },
    },
  },
  'sunspire-keep': {
    id: 'sunspire-keep',
    name: 'Sunspire Keep',
    biome: 'citadel',
    levelRange: 'Lv 10–20 · Order',
    publicCap: 6,
    startCell: 'Gate',
    startPad: 'Left',
    cells: {
      Gate: {
        id: 'Gate',
        title: 'Sunspire Marble Gate',
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [{ id: 'to_court', label: 'Courtyard ▶', x: 1510, y: 605, targetCell: 'Courtyard', targetPad: 'Left' }],
        npcs: [],
        spawns: [{ monsterId: 'sunspire_sentinel', x: 920, y: 590 }, { monsterId: 'sunspire_sentinel', x: 1220, y: 640 }],
      },
      Courtyard: {
        id: 'Courtyard',
        title: 'Order of Light Courtyard',
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [{ id: 'to_gate', label: '◀ Gate', x: 90, y: 605, targetCell: 'Gate', targetPad: 'Right' }],
        npcs: [],
        spawns: [{ monsterId: 'sunspire_sentinel', x: 880, y: 580 }, { monsterId: 'sunspire_sentinel', x: 1180, y: 630 }],
      },
    },
  },
  dreadkeep: {
    id: 'dreadkeep',
    name: 'Dreadkeep Bastion',
    biome: 'crypt',
    levelRange: 'Lv 15–25 · Shadow',
    publicCap: 6,
    startCell: 'Bridge',
    startPad: 'Left',
    cells: {
      Bridge: {
        id: 'Bridge',
        title: 'Obsidian Causeway',
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [{ id: 'to_ossuary', label: 'Ossuary ▶', x: 1510, y: 605, targetCell: 'Ossuary', targetPad: 'Left' }],
        npcs: [],
        spawns: [{ monsterId: 'dread_skeleton', x: 920, y: 590 }, { monsterId: 'dread_skeleton', x: 1220, y: 640 }],
      },
      Ossuary: {
        id: 'Ossuary',
        title: 'Shadow Covenant Ossuary',
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [{ id: 'to_bridge', label: '◀ Bridge', x: 90, y: 605, targetCell: 'Bridge', targetPad: 'Right' }],
        npcs: [],
        spawns: [{ monsterId: 'dread_skeleton', x: 900, y: 585 }, { monsterId: 'dread_skeleton', x: 1190, y: 635 }],
      },
    },
  },
  'fracture-rift': {
    id: 'fracture-rift',
    name: 'The Fracture Rift',
    biome: 'rift',
    levelRange: 'Lv 25–30 · Raid Boss',
    publicCap: 7,
    startCell: 'Threshold',
    startPad: 'Left',
    cells: {
      Threshold: {
        id: 'Threshold',
        title: 'Rift Threshold',
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [{ id: 'to_sanctum', label: 'Malakor Sanctum (RAID) ▶', x: 1510, y: 605, targetCell: 'Sanctum', targetPad: 'Left' }],
        npcs: [],
        spawns: [{ monsterId: 'dread_skeleton', x: 980, y: 600 }],
      },
      Sanctum: {
        id: 'Sanctum',
        title: 'Fracture Sanctum — 3-Phase Raid Boss',
        walkmesh: STD_WALK,
        pads: STD_PADS,
        exits: [{ id: 'to_threshold', label: '◀ Threshold', x: 90, y: 605, targetCell: 'Threshold', targetPad: 'Right' }],
        npcs: [],
        spawns: [{ monsterId: 'malakor_rift_boss', x: 1040, y: 605 }],
      },
    },
  },
};
