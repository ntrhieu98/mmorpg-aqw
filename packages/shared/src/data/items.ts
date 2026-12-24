// Item and merge-recipe catalog.
import type { EconomyItemDef, MergeRecipeDef } from './world-catalog.js';

export const ECONOMY_ITEMS: Record<string, EconomyItemDef> = {
  // Starter & Shop Gear
  weapon_vanguard_greatsword: { id: 'weapon_vanguard_greatsword', name: 'Sunforged Claymore', category: 'weapon', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 250, gemPrice: 0, minDmg: 26, maxDmg: 42, visualId: 'weapon_vanguard_greatsword', desc: 'Heroic Hearthspire greatsword.' },
  weapon_arcanist_staff: { id: 'weapon_arcanist_staff', name: 'Crescent Aether Staff', category: 'weapon', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 400, gemPrice: 0, minDmg: 30, maxDmg: 48, visualId: 'weapon_arcanist_staff', desc: 'Channeling staff of Astral mages.' },
  weapon_dreadlord_runeblade: { id: 'weapon_dreadlord_runeblade', name: 'Fracture Soulreaver', category: 'weapon', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 400, minLevel: 15, minDmg: 41, maxDmg: 63, visualId: 'weapon_dreadlord_runeblade', desc: 'Legendary runeblade forged from Rift Shards (0 Bank slots!).' },
  armor_vanguard: { id: 'armor_vanguard', name: 'Vanguard Broadplate', category: 'armor', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 300, gemPrice: 0, hpPct: 0.02, damageReduction: 0.01, visualId: 'armor_vanguard', desc: 'Classic Hearthspire plate armor.' },
  armor_arcanist: { id: 'armor_arcanist', name: 'Astral Archmage Regalia', category: 'armor', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 450, gemPrice: 0, hpPct: 0.025, damageReduction: 0.015, visualId: 'armor_arcanist', desc: 'Rune-woven archmage vestments.' },
  armor_dreadlord: { id: 'armor_dreadlord', name: 'Dreadkeep Dragonlord Plate', category: 'armor', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 500, minLevel: 15, hpPct: 0.052, damageReduction: 0.034, visualId: 'armor_dreadlord', desc: 'Sovereign dragon-scale plate (0 Bank slots!).' },
  helm_vanguard_plumed: { id: 'helm_vanguard_plumed', name: 'Hearthspire Plumed Greathelm', category: 'helm', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 180, gemPrice: 0, hpPct: 0.01, damageReduction: 0.005, visualId: 'helm_vanguard_plumed', desc: 'Visored knight greathelm.' },
  helm_arcanist_hat: { id: 'helm_arcanist_hat', name: 'Starweave Pointed Hat', category: 'helm', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 220, gemPrice: 0, hpPct: 0.012, damageReduction: 0.008, visualId: 'helm_arcanist_hat', desc: 'Archmage star-stitched hat.' },
  helm_dreadlord_crown: { id: 'helm_dreadlord_crown', name: 'Horned Crown of Dreadkeep', category: 'helm', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 300, minLevel: 15, hpPct: 0.026, damageReduction: 0.017, visualId: 'helm_dreadlord_crown', desc: 'Crowned horns of Dreadkeep.' },
  cape_vanguard_royal: { id: 'cape_vanguard_royal', name: 'Royal Vanguard Mantle', category: 'cape', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 160, gemPrice: 0, hpPct: 0.01, damageReduction: 0.005, visualId: 'cape_vanguard_royal', desc: 'Sweeping heraldic cloak.' },
  cape_arcanist_mantle: { id: 'cape_arcanist_mantle', name: 'Astral Rune Shroud', category: 'cape', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 220, gemPrice: 0, hpPct: 0.012, damageReduction: 0.008, visualId: 'cape_arcanist_mantle', desc: 'Starlit mage cape.' },
  cape_dreadlord_wings: { id: 'cape_dreadlord_wings', name: 'Sovereign Dragon Wings', category: 'cape', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 450, minLevel: 15, hpPct: 0.026, damageReduction: 0.017, visualId: 'cape_dreadlord_wings', desc: 'Sweeping dragon wings (0 Bank slots!).' },
  // Starter gift. Not sold until the world draws pets; it was 150 gems
  pet_aether_wisp: { id: 'pet_aether_wisp', name: 'Luminous Aether Sprite', category: 'pet', rarity: 'epic', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, visualId: 'pet_aether_wisp', desc: 'Faithful glowing sprite companion.' },

  // Gravebound Revenant Set (about level 11)
  weapon_gravebound: { id: 'weapon_gravebound', name: 'Gravebound Greatsword', category: 'weapon', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 5, minDmg: 32, maxDmg: 50, visualId: 'weapon_gravebound', desc: 'Long notched greatsword dropped by the Drowned Captain.' },
  armor_gravebound: { id: 'armor_gravebound', name: 'Gravebound Spiked Plate', category: 'armor', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 300, gemPrice: 0, minLevel: 5, hpPct: 0.035, damageReduction: 0.022, visualId: 'armor_gravebound', desc: 'Battered plate armor with spiked pauldrons.' },
  helm_gravebound: { id: 'helm_gravebound', name: 'Gravebound Drowned Hood', category: 'helm', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 180, gemPrice: 0, minLevel: 5, hpPct: 0.017, damageReduction: 0.011, visualId: 'helm_gravebound', desc: 'Tall peaked hood set with a pale green gem.' },
  cape_gravebound: { id: 'cape_gravebound', name: 'Gravebound Tattered Cloak', category: 'cape', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 5, hpPct: 0.017, damageReduction: 0.011, visualId: 'cape_gravebound', desc: 'Ragged cloak merge-crafted with Brine Pearls.' },

  // Sunward Sentinel Set (about level 17)
  weapon_sunward: { id: 'weapon_sunward', name: 'Sunward Sunstaff', category: 'weapon', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 11, minDmg: 36, maxDmg: 56, visualId: 'weapon_sunward', desc: 'Sun-crowned polearm merge-crafted with Sun Glyphs.' },
  armor_sunward: { id: 'armor_sunward', name: 'Sunward Gilded Plate', category: 'armor', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 600, gemPrice: 0, minLevel: 11, hpPct: 0.045, damageReduction: 0.03, visualId: 'armor_sunward', desc: 'Full plate armor with gilded scrollwork and a round chest core.' },
  helm_sunward: { id: 'helm_sunward', name: 'Sunward Halo Helm', category: 'helm', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 11, hpPct: 0.022, damageReduction: 0.015, visualId: 'helm_sunward', desc: 'Visored helm backed by a golden sun halo, dropped by the Sandbound King.' },
  cape_sunward: { id: 'cape_sunward', name: 'Sunward Sentinel Cape', category: 'cape', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 400, gemPrice: 0, minLevel: 11, hpPct: 0.022, damageReduction: 0.015, visualId: 'cape_sunward', desc: 'Flowing cape worn by the sentinel order.' },

  // Starweaver Oracle Set (about level 22)
  weapon_starweaver: { id: 'weapon_starweaver', name: 'Starweaver Orbit Sphere', category: 'weapon', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 17, minDmg: 41, maxDmg: 63, visualId: 'weapon_starweaver', desc: 'Floating ringed star sphere merge-crafted with Frost Cores.' },
  armor_starweaver: { id: 'armor_starweaver', name: 'Starweaver Oracle Gown', category: 'armor', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 500, minLevel: 17, hpPct: 0.056, damageReduction: 0.037, visualId: 'armor_starweaver', desc: 'Off-shoulder gown with long flared sleeves.' },
  helm_starweaver: { id: 'helm_starweaver', name: 'Starweaver Star Circlet', category: 'helm', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 900, gemPrice: 0, minLevel: 17, hpPct: 0.028, damageReduction: 0.018, visualId: 'helm_starweaver', desc: 'Circlet and ring of stars worn by the oracle.' },
  cape_starweaver: { id: 'cape_starweaver', name: 'Starweaver Night Mantle', category: 'cape', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 17, hpPct: 0.028, damageReduction: 0.018, visualId: 'cape_starweaver', desc: 'Star-flecked mantle dropped by Hoarbark, Warden of the Glacier.' },

  // Forgeheart Smith Set (about level 30)
  weapon_forgeheart: { id: 'weapon_forgeheart', name: 'Forgeheart Sledgehammer', category: 'weapon', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 22, minDmg: 46, maxDmg: 72, visualId: 'weapon_forgeheart', desc: 'Heavy forge hammer merge-crafted with Ember Hearts.' },
  armor_forgeheart: { id: 'armor_forgeheart', name: 'Forgeheart Leather Apron', category: 'armor', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 22, hpPct: 0.06, damageReduction: 0.04, visualId: 'armor_forgeheart', desc: 'Belted smith apron and work gear dropped by Pyraxis.' },
  helm_forgeheart: { id: 'helm_forgeheart', name: 'Forgeheart Forge Band', category: 'helm', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 22, hpPct: 0.03, damageReduction: 0.02, visualId: 'helm_forgeheart', desc: 'Leather headband dropped by Pyraxis.' },
  cape_forgeheart: { id: 'cape_forgeheart', name: 'Forgeheart Soot Cloak', category: 'cape', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 450, minLevel: 22, hpPct: 0.03, damageReduction: 0.02, visualId: 'cape_forgeheart', desc: 'Heavy dark cloak worn at the forge.' },

  // Unlockable Classes as Merge Rewards
  class_templar: { id: 'class_templar', name: 'Templar Class Token', category: 'class', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, unlockClassId: 'templar', desc: 'Unlocks the Templar (Paladin) hybrid tank class.' },
  class_soulbinder: { id: 'class_soulbinder', name: 'Soulbinder Class Token', category: 'class', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, unlockClassId: 'soulbinder', desc: 'Unlocks the Soulbinder (Necromancer) DoT class.' },
  class_trailwarden: { id: 'class_trailwarden', name: 'Trailwarden Class Token', category: 'class', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, unlockClassId: 'trailwarden', desc: 'Merge-crafted token that unlocks the Trailwarden class.' },
  class_runesmith: { id: 'class_runesmith', name: 'Runesmith Class Token', category: 'class', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, unlockClassId: 'runesmith', desc: 'Merge-crafted token that unlocks the Runesmith class.' },
  class_bloodreaver: { id: 'class_bloodreaver', name: 'Bloodreaver Class Token', category: 'class', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, unlockClassId: 'bloodreaver', desc: 'Merge-crafted token that unlocks the Bloodreaver class.' },
  class_starcaller: { id: 'class_starcaller', name: 'Starcaller Class Token', category: 'class', rarity: 'legendary', storageTag: 'ARCHIVE_FREE', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, unlockClassId: 'starcaller', desc: 'Merge-crafted token that unlocks the Starcaller class.' },

  // Slot 6 Consumables
  potion_crimson_tonic: { id: 'potion_crimson_tonic', name: 'Crimson Vitality Tonic', category: 'potion', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 50, goldPrice: 45, gemPrice: 0, potionEffect: { healHpPct: 0.40, restoreMp: 30, cooldownMs: 12000 }, desc: 'Slot 6: Instantly restores 40% HP and 30 MP.' },

  // Farmable Tokens & Temp Quest Items
  token_oak_essence: { id: 'token_oak_essence', name: 'Oakwood Essence', category: 'token', rarity: 'uncommon', storageTag: 'NORMAL', unique: false, maxStack: 300, goldPrice: 0, gemPrice: 0, desc: 'Dropped by Oakwood monsters for Merge crafting.' },
  token_dawn_crest: { id: 'token_dawn_crest', name: 'Sunspire Dawn Crest', category: 'token', rarity: 'rare', storageTag: 'NORMAL', unique: false, maxStack: 300, goldPrice: 0, gemPrice: 0, desc: 'Order of Light commendation token.' },
  token_shadow_sigil: { id: 'token_shadow_sigil', name: 'Dreadkeep Shadow Sigil', category: 'token', rarity: 'rare', storageTag: 'NORMAL', unique: false, maxStack: 300, goldPrice: 0, gemPrice: 0, desc: 'Shadow Covenant dark seal.' },
  token_rift_shard: { id: 'token_rift_shard', name: 'Fracture Rift Shard', category: 'token', rarity: 'epic', storageTag: 'ARCHIVE_FREE', unique: false, maxStack: 500, goldPrice: 0, gemPrice: 0, desc: 'Crystallized Chaos dropped by Malakor.' },
  temp_goblin_badge: { id: 'temp_goblin_badge', name: 'Briar Goblin Fang', category: 'temp_quest', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 20, goldPrice: 0, gemPrice: 0, desc: 'Temporary quest proof.' },
  token_brine_pearl: { id: 'token_brine_pearl', name: 'Brine Pearl', category: 'token', rarity: 'uncommon', storageTag: 'NORMAL', unique: false, maxStack: 300, goldPrice: 0, gemPrice: 0, desc: 'Sea pearl dropped by Saltwind Harbor monsters for Merge crafting.' },
  token_sun_glyph: { id: 'token_sun_glyph', name: 'Sun Glyph', category: 'token', rarity: 'rare', storageTag: 'NORMAL', unique: false, maxStack: 300, goldPrice: 0, gemPrice: 0, desc: 'Carved seal dropped by Sunscar Dunes monsters for Merge crafting.' },
  token_frost_core: { id: 'token_frost_core', name: 'Frost Core', category: 'token', rarity: 'rare', storageTag: 'NORMAL', unique: false, maxStack: 300, goldPrice: 0, gemPrice: 0, desc: 'Frozen kernel dropped by Frostveil Pass monsters for Merge crafting.' },
  token_ember_heart: { id: 'token_ember_heart', name: 'Ember Heart', category: 'token', rarity: 'epic', storageTag: 'ARCHIVE_FREE', unique: false, maxStack: 500, goldPrice: 0, gemPrice: 0, desc: 'Smoldering stone dropped by Emberfall Caldera monsters for Merge crafting.' },
  temp_corsair_ledger: { id: 'temp_corsair_ledger', name: 'Corsair Ledger', category: 'temp_quest', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 20, goldPrice: 0, gemPrice: 0, desc: 'Temporary quest proof taken from harbor corsairs.' },
  temp_tomb_tablet: { id: 'temp_tomb_tablet', name: 'Tomb Tablet', category: 'temp_quest', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 20, goldPrice: 0, gemPrice: 0, desc: 'Temporary quest proof taken from tomb guardians.' },
  temp_rime_lantern: { id: 'temp_rime_lantern', name: 'Rime Lantern', category: 'temp_quest', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 20, goldPrice: 0, gemPrice: 0, desc: 'Temporary quest proof taken from rime revenants.' },
  temp_cinder_brand: { id: 'temp_cinder_brand', name: 'Cinder Brand', category: 'temp_quest', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 20, goldPrice: 0, gemPrice: 0, desc: 'Temporary quest proof taken from Cinderbound Knights.' },
  weapon_oakwarden: { id: 'weapon_oakwarden', name: 'Oakwarden Cleaver', category: 'weapon', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 8, minDmg: 34, maxDmg: 53, visualId: 'weapon_oakwarden', desc: 'Heartwood blade freed from the Gnarlroot Warden.' },
  armor_oakwarden: { id: 'armor_oakwarden', name: 'Oakwarden Jerkin', category: 'armor', rarity: 'epic', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 6, hpPct: 0.038, damageReduction: 0.024, visualId: 'armor_oakwarden', desc: 'Ranger armor laced with living bark.' },
  helm_oakwarden: { id: 'helm_oakwarden', name: 'Oakwarden Band', category: 'helm', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 3, hpPct: 0.012, damageReduction: 0.008, visualId: 'helm_oakwarden', desc: "A retired scout's headband." },
  cape_oakwarden: { id: 'cape_oakwarden', name: 'Oakwarden Cloak', category: 'cape', rarity: 'rare', storageTag: 'NORMAL', unique: true, maxStack: 1, goldPrice: 0, gemPrice: 0, minLevel: 4, hpPct: 0.014, damageReduction: 0.009, visualId: 'cape_oakwarden', desc: 'Keeps off rain, thorns and most opinions.' },
  temp_rotroot_sample: { id: 'temp_rotroot_sample', name: 'Rotroot Sample', category: 'temp_quest', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 20, goldPrice: 0, gemPrice: 0, desc: 'Black muck cut from sick beasts.' },
  temp_shard_sliver: { id: 'temp_shard_sliver', name: 'Shard Sliver', category: 'temp_quest', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 20, goldPrice: 0, gemPrice: 0, desc: 'A humming splinter from a blightbark stalker.' },
  temp_peddler_parcel: { id: 'temp_peddler_parcel', name: "Peddler's Parcel", category: 'temp_quest', rarity: 'common', storageTag: 'NORMAL', unique: false, maxStack: 20, goldPrice: 0, gemPrice: 0, desc: "One of Tobin Reed's parcels, slightly chewed." },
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
  merge_trailwarden: {
    id: 'merge_trailwarden',
    outputItemId: 'class_trailwarden',
    requiredFaction: { factionId: 'tidewright_compact', rank: 4 },
    goldCost: 1500,
    ingredients: [{ itemId: 'token_brine_pearl', qty: 8 }, { itemId: 'token_sun_glyph', qty: 6 }],
  },
  merge_runesmith: {
    id: 'merge_runesmith',
    outputItemId: 'class_runesmith',
    requiredFaction: { factionId: 'ember_circle', rank: 5 },
    goldCost: 2000,
    ingredients: [{ itemId: 'token_ember_heart', qty: 8 }, { itemId: 'token_frost_core', qty: 8 }],
  },
  merge_bloodreaver: {
    id: 'merge_bloodreaver',
    outputItemId: 'class_bloodreaver',
    requiredFaction: { factionId: 'shadow_covenant', rank: 5 },
    goldCost: 2000,
    ingredients: [{ itemId: 'token_shadow_sigil', qty: 8 }, { itemId: 'token_ember_heart', qty: 6 }],
  },
  merge_starcaller: {
    id: 'merge_starcaller',
    outputItemId: 'class_starcaller',
    requiredFaction: { factionId: 'rift_wardens', rank: 4 },
    goldCost: 1800,
    ingredients: [{ itemId: 'token_rift_shard', qty: 6 }, { itemId: 'token_frost_core', qty: 8 }],
  },
  merge_cape_gravebound: {
    id: 'merge_cape_gravebound',
    outputItemId: 'cape_gravebound',
    goldCost: 1200,
    ingredients: [{ itemId: 'token_brine_pearl', qty: 6 }],
  },
  merge_weapon_sunward: {
    id: 'merge_weapon_sunward',
    outputItemId: 'weapon_sunward',
    goldCost: 1400,
    ingredients: [{ itemId: 'token_sun_glyph', qty: 8 }],
  },
  merge_weapon_starweaver: {
    id: 'merge_weapon_starweaver',
    outputItemId: 'weapon_starweaver',
    goldCost: 1600,
    ingredients: [{ itemId: 'token_frost_core', qty: 9 }],
  },
  merge_weapon_forgeheart: {
    id: 'merge_weapon_forgeheart',
    outputItemId: 'weapon_forgeheart',
    goldCost: 2000,
    ingredients: [{ itemId: 'token_ember_heart', qty: 10 }],
  },
};
