import { ItemVisualSchema, type ItemVisual } from '../schemas/asset.js';
import { CellSchema, type CellDef } from '../schemas/map.js';
import type { HeroAppearance } from '../schemas/appearance.js';

export interface GearSetPreset {
  id: string;
  name: string;
  subtitle: string;
  armorId: string;
  helmId: string;
  capeId: string;
  weaponId: string;
  petId: string;
  defaultColors: HeroAppearance['colors'];
}

const RAW_ITEMS: ItemVisual[] = [
  // --- ARMORS (3 distinct full heroic silhouettes) ---
  {
    id: 'armor_vanguard',
    name: 'Vanguard Broadplate',
    category: 'armor',
    setId: 'vanguard_knight',
    rarity: 'rare',
    slotAttachments: {
      body_torso: 'torso_vanguard',
      belt_hips: 'belt_vanguard',
      shoulder_front: 'shoulder_vanguard',
      shoulder_back: 'shoulder_vanguard',
      arm_front: 'arm_vanguard',
      arm_back: 'arm_vanguard',
      leg_front: 'leg_vanguard',
      leg_back: 'leg_vanguard',
      boot_front: 'boot_vanguard',
    },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
  },
  {
    id: 'armor_arcanist',
    name: 'Astral Archmage Regalia',
    category: 'armor',
    setId: 'arcanist_mage',
    rarity: 'epic',
    slotAttachments: {
      body_torso: 'torso_arcanist',
      belt_hips: 'belt_arcanist',
      shoulder_front: 'shoulder_arcanist',
      shoulder_back: 'shoulder_arcanist',
      arm_front: 'arm_arcanist',
      arm_back: 'arm_arcanist',
      leg_front: 'leg_arcanist',
      leg_back: 'leg_arcanist',
      boot_front: 'boot_arcanist',
    },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
  },
  {
    id: 'armor_dreadlord',
    name: 'Dreadkeep Dragonlord Plate',
    category: 'armor',
    setId: 'dreadlord_champion',
    rarity: 'legendary',
    slotAttachments: {
      body_torso: 'torso_dreadlord',
      belt_hips: 'belt_dreadlord',
      shoulder_front: 'shoulder_dreadlord',
      shoulder_back: 'shoulder_dreadlord',
      arm_front: 'arm_dreadlord',
      arm_back: 'arm_dreadlord',
      leg_front: 'leg_dreadlord',
      leg_back: 'leg_dreadlord',
      boot_front: 'boot_dreadlord',
    },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
  },

  // --- HELMS ---
  {
    id: 'helm_vanguard_plumed',
    name: 'Hearthspire Plumed Greathelm',
    category: 'helm',
    setId: 'vanguard_knight',
    rarity: 'rare',
    slotAttachments: { helm_overlay: 'helm_vanguard' },
    hideHairFront: true,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
  },
  {
    id: 'helm_arcanist_hat',
    name: 'Starweave Pointed Hat',
    category: 'helm',
    setId: 'arcanist_mage',
    rarity: 'epic',
    slotAttachments: { helm_overlay: 'helm_arcanist' },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
  },
  {
    id: 'helm_dreadlord_crown',
    name: 'Horned Crown of Dreadkeep',
    category: 'helm',
    setId: 'dreadlord_champion',
    rarity: 'legendary',
    slotAttachments: { helm_overlay: 'helm_dreadlord' },
    hideHairFront: true,
    hideHairBack: true,
    recolorable: { base: true, trim: true, acc: true },
  },

  // --- CAPES / WINGS ---
  {
    id: 'cape_vanguard_royal',
    name: 'Royal Vanguard Mantle',
    category: 'cape',
    setId: 'vanguard_knight',
    rarity: 'rare',
    slotAttachments: { cape_back: 'cape_vanguard' },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
  },
  {
    id: 'cape_arcanist_mantle',
    name: 'Astral Rune Shroud',
    category: 'cape',
    setId: 'arcanist_mage',
    rarity: 'epic',
    slotAttachments: { cape_back: 'cape_arcanist' },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
  },
  {
    id: 'cape_dreadlord_wings',
    name: 'Sovereign Dragon Wings',
    category: 'cape',
    setId: 'dreadlord_champion',
    rarity: 'legendary',
    slotAttachments: { cape_back: 'cape_dreadlord' },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
  },

  // --- WEAPONS ---
  {
    id: 'weapon_vanguard_greatsword',
    name: 'Sunforged Claymore',
    category: 'weapon',
    setId: 'vanguard_knight',
    rarity: 'rare',
    slotAttachments: { weapon_main: 'weapon_vanguard', weapon_offhand: 'offhand_vanguard_shield' },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
    weaponTrailColor: '#ffd466',
  },
  {
    id: 'weapon_arcanist_staff',
    name: 'Crescent Aether Staff',
    category: 'weapon',
    setId: 'arcanist_mage',
    rarity: 'epic',
    slotAttachments: { weapon_main: 'weapon_arcanist', weapon_offhand: 'offhand_arcanist_tome' },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
    weaponTrailColor: '#66eaff',
  },
  {
    id: 'weapon_dreadlord_runeblade',
    name: 'Fracture Soulreaver',
    category: 'weapon',
    setId: 'dreadlord_champion',
    rarity: 'legendary',
    slotAttachments: { weapon_main: 'weapon_dreadlord', weapon_offhand: 'offhand_dreadlord_buckler' },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
    weaponTrailColor: '#c95cff',
  },

  // --- PETS ---
  {
    id: 'pet_aether_wisp',
    name: 'Luminous Aether Sprite',
    category: 'pet',
    setId: 'vanguard_knight',
    rarity: 'epic',
    slotAttachments: { pet_anchor: 'pet_wisp' },
    hideHairFront: false,
    hideHairBack: false,
    recolorable: { base: true, trim: true, acc: true },
  },
];

export const PREVIEW_ITEMS: Record<string, ItemVisual> = Object.fromEntries(
  RAW_ITEMS.map((item) => [item.id, ItemVisualSchema.parse(item)]),
);

export const GEAR_SET_PRESETS: GearSetPreset[] = [
  {
    id: 'vanguard_knight',
    name: 'Vanguard Knight',
    subtitle: 'Broadplate · Plumed Greathelm · Sunforged Claymore',
    armorId: 'armor_vanguard',
    helmId: 'helm_vanguard_plumed',
    capeId: 'cape_vanguard_royal',
    weaponId: 'weapon_vanguard_greatsword',
    petId: 'pet_aether_wisp',
    defaultColors: { base: '#b82e34', trim: '#f2c357', acc: '#4ce8ff', hair: '#3b2419', skin: '#f3cfa7', eye: '#2a78e8' },
  },
  {
    id: 'arcanist_mage',
    name: 'Astral Archmage',
    subtitle: 'Astral Regalia · Pointed Hat · Crescent Staff',
    armorId: 'armor_arcanist',
    helmId: 'helm_arcanist_hat',
    capeId: 'cape_arcanist_mantle',
    weaponId: 'weapon_arcanist_staff',
    petId: 'pet_aether_wisp',
    defaultColors: { base: '#2845b8', trim: '#f0cc6b', acc: '#6beeff', hair: '#1d2450', skin: '#f5d6ba', eye: '#6beeff' },
  },
  {
    id: 'dreadlord_champion',
    name: 'Dreadlord Champion',
    subtitle: 'Dragonlord Plate · Horned Crown · Dragon Wings · Soulreaver',
    armorId: 'armor_dreadlord',
    helmId: 'helm_dreadlord_crown',
    capeId: 'cape_dreadlord_wings',
    weaponId: 'weapon_dreadlord_runeblade',
    petId: 'pet_aether_wisp',
    defaultColors: { base: '#2c2342', trim: '#c79b44', acc: '#42f5e6', hair: '#dce5f2', skin: '#e8d0c1', eye: '#42f5e6' },
  },
];

export const CITADEL_HUB_SQUARE_CELL: CellDef = CellSchema.parse({
  id: 'Square',
  mapId: 'citadel-hub',
  title: 'Hearthspire Plaza — Town Square',
  safeZone: true,
  ambientPreset: 'hub',
  stageWidth: 1600,
  stageHeight: 720,
  parallaxLayers: [
    { id: 'l0_sky', assetAlias: 'citadel_l0_sky', src: '/assets/maps/citadel-hub/square_l0_sky.webp', parallaxX: 0.06, parallaxY: 0, zOrder: 0, blendMode: 'normal', alpha: 1 },
    { id: 'l1_far', assetAlias: 'citadel_l1_far', src: '/assets/maps/citadel-hub/square_l1_far.webp', parallaxX: 0.22, parallaxY: 0, zOrder: 1, blendMode: 'normal', alpha: 1 },
    { id: 'l2_mid', assetAlias: 'citadel_l2_mid', src: '/assets/maps/citadel-hub/square_l2_mid.webp', parallaxX: 0.58, parallaxY: 0, zOrder: 2, blendMode: 'normal', alpha: 1 },
    { id: 'l3_ground', assetAlias: 'citadel_l3_ground', src: '/assets/maps/citadel-hub/square_l3_ground.webp', parallaxX: 1.0, parallaxY: 0, zOrder: 3, blendMode: 'normal', alpha: 1 },
    { id: 'l4_fg', assetAlias: 'citadel_l4_fg', src: '/assets/maps/citadel-hub/square_l4_fg.webp', parallaxX: 1.16, parallaxY: 0, zOrder: 10, blendMode: 'normal', alpha: 0.92 },
  ],
  walkmesh: [
    [60, 505],
    [1540, 505],
    [1560, 695],
    [40, 695],
  ],
  pads: {
    Enter: { x: 800, y: 610, facing: 1 },
    Spawn: { x: 800, y: 610, facing: 1 },
    Left: { x: 140, y: 600, facing: 1 },
    Right: { x: 1460, y: 600, facing: -1 },
  },
  exits: [
    {
      id: 'east_gate',
      label: 'Oakwood Trail ▶',
      bounds: { x: 1470, y: 540, w: 120, h: 120 },
      targetMap: 'oakwood-trail',
      targetCell: 'Enter',
      targetPad: 'Left',
    },
  ],
  lights: [
    { id: 'inn_lantern', x: 350, y: 425, radius: 190, color: '#ffbb55', intensity: 0.42, flicker: true },
    { id: 'fountain_glow', x: 800, y: 400, radius: 220, color: '#7ce8ff', intensity: 0.25, flicker: false },
    { id: 'forge_hearth', x: 1245, y: 430, radius: 240, color: '#ff7b29', intensity: 0.52, flicker: true },
  ],
});
