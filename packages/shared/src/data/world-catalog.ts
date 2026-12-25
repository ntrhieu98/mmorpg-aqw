// Complete Clean-Room Vertical Slice Data Catalog:
// this file holds the types; the data lives in classes.ts, items.ts and world.ts.
import type { AuraStatModifiers, StatModelId } from '../combat/stats.js';
import type { AuraKind, AuraStackMode, ManaModelId } from '../combat/engine.js';
import type { CellDef } from '../schemas/map.js';

import { CLASSES } from './classes.js';
import { ECONOMY_ITEMS, MERGE_RECIPES } from './items.js';
import { FACTIONS, MONSTERS, QUESTS, WORLD_MAPS } from './world.js';

// Players send these ids. Without this, an id such as "constructor" finds a built-in of every object instead of nothing.
for (const table of [CLASSES, ECONOMY_ITEMS, MERGE_RECIPES, FACTIONS, MONSTERS, QUESTS, WORLD_MAPS]) Object.setPrototypeOf(table, null);

export { CLASSES, ECONOMY_ITEMS, FACTIONS, MERGE_RECIPES, MONSTERS, QUESTS, WORLD_MAPS };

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
  /** Share of the damage dealt that heals the caster (0.6 = 60%). */
  lifestealPct?: number;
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
  /** Level needed to buy or equip the item; no limit when missing. */
  minLevel?: number;
  minDmg?: number;
  maxDmg?: number;
  /** Armor, helm and cape only: share of max HP added while worn, e.g. 0.04. */
  hpPct?: number;
  /** Armor, helm and cape only: share of incoming damage removed while worn, e.g. 0.03. */
  damageReduction?: number;
  visualId?: string;
  /** Class unlocked when this item is crafted (category 'class'). */
  unlockClassId?: string;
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
  /** Phase banners and telegraph labels; required when isRaidBoss is set. */
  raidText?: { phase2: string; phase3: string; groundAoe: string; nukeCleave: string };
  /** Second phase of a solo boss, at half health; raid bosses use raidText. */
  phaseTwo?: { banner: string; telegraphLabel: string };
  /** On-screen sprite height in stage pixels. */
  spriteHeight: number;
  factionRep?: { factionId: string; amount: number };
  drops: Array<{ itemId: string; chance: number; qty?: number; questId?: string }>;
}

export interface QuestDef {
  id: string;
  name: string;
  giverNpcId: string;
  mapId: string;
  minLevel: number;
  /** Quest that must have been completed before this one. */
  requiresQuestId?: string;
  /** Can be completed once per day (UTC). */
  daily?: boolean;
  /** Accepted and turned in only while talking to the giver, never from the quest list. */
  viaNpc?: boolean;
  /** NPC who takes the finished quest, when it is not the giver. Used with viaNpc. */
  turnInNpcId?: string;
  /** Optional quest outside the main story. */
  side?: boolean;
  /** What the NPC says, one entry per dialogue page. Used with viaNpc. */
  lines?: { offer: string[]; active: string[]; done: string[] };
  /** For 'talk', targetId is an NPC id and count is 1. */
  objectives: Array<{ kind: 'kill' | 'collect_temp' | 'collect_item' | 'talk'; targetId: string; count: number; label: string }>;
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
  npcs: Array<{ id: string; name: string; role: 'quest' | 'shop' | 'merge' | 'bank' | 'salon' | 'travel' | 'inn'; x: number; y: number; greeting?: string }>;
  spawns: Array<{ monsterId: string; x: number; y: number }>;
}

export interface WorldMapDef {
  id: string;
  name: string;
  biome: 'hub' | 'forest' | 'citadel' | 'crypt' | 'rift' | 'harbor' | 'desert' | 'snow' | 'volcano';
  levelRange: string;
  /** Level needed to enter the map. */
  minLevel: number;
  publicCap: number;
  startCell: string;
  startPad: string;
  lights: CellDef['lights'];
  cells: Record<string, WorldMapCellDef>;
}

export const REP_RANK_THRESHOLDS = [0, 300, 900, 1800, 3200, 5200, 8000, 11800, 16800, 23500] as const;

export function repRankForPoints(rep: number): number {
  let rank = 1;
  for (let i = 0; i < REP_RANK_THRESHOLDS.length; i++) {
    if (rep >= REP_RANK_THRESHOLDS[i]!) rank = i + 1;
  }
  return rank;
}
