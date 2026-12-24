import { z } from 'zod';

export const CANONICAL_SLOTS = [
  'aura_ground',
  'pet_anchor',
  'cape_back',
  'hair_back',
  'weapon_offhand',
  'arm_back',
  'shoulder_back',
  'leg_back',
  'body_torso',
  'belt_hips',
  'leg_front',
  'boot_front',
  'head_base',
  'eyes',
  'mouth',
  'hair_front',
  'helm_overlay',
  'shoulder_front',
  'arm_front',
  'weapon_main',
] as const;

export type CanonicalSlot = (typeof CANONICAL_SLOTS)[number];

export const CANONICAL_ANIMATIONS = [
  'idle',
  'walk',
  'run',
  'auto_attack_1',
  'auto_attack_2',
  'cast_spell',
  'heavy_slam',
  'dodge_back',
  'hit_react',
  'death',
  'emote_dance',
  'emote_wave',
] as const;

export type CanonicalAnimation = (typeof CANONICAL_ANIMATIONS)[number];

export const HexColorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Expected 6-digit hex color (#RRGGBB)');

export const HeroColorsSchema = z.object({
  base: HexColorSchema,
  trim: HexColorSchema,
  acc: HexColorSchema,
  hair: HexColorSchema,
  skin: HexColorSchema,
  eye: HexColorSchema,
});

export type HeroColors = z.infer<typeof HeroColorsSchema>;

export const HeroAppearanceSchema = z.object({
  bodyType: z.enum(['A', 'B']).default('A'),
  armorId: z.string(),
  helmId: z.string().nullable(),
  capeId: z.string().nullable(),
  weaponId: z.string(),
  petId: z.string().nullable(),
  showHelm: z.boolean().default(true),
  showCape: z.boolean().default(true),
  showPet: z.boolean().default(true),
  colors: HeroColorsSchema,
});

export type HeroAppearance = z.infer<typeof HeroAppearanceSchema>;

export function hexToRgbNormalized(hex: string): [number, number, number] {
  const clean = hex.replace('#', '');
  const n = Number.parseInt(clean, 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function hexToUint32(hex: string): number {
  return Number.parseInt(hex.replace('#', ''), 16) >>> 0;
}

export function uint32ToHex(val: number): string {
  return `#${(val & 0xffffff).toString(16).padStart(6, '0')}`;
}

export interface ColorPreset {
  id: string;
  name: string;
  colors: HeroColors;
}

export const COLOR_PRESETS: ColorPreset[] = [
  {
    id: 'valorhold_crimson',
    name: 'Hearthspire Vanguard',
    colors: { base: '#b82e34', trim: '#f2c357', acc: '#4ce8ff', hair: '#3b2419', skin: '#f3cfa7', eye: '#2a78e8' },
  },
  {
    id: 'sunspire_paladin',
    name: 'Sunspire Order',
    colors: { base: '#e5e9f2', trim: '#f5be41', acc: '#4a9eff', hair: '#d9a441', skin: '#f6d6b4', eye: '#2e88ff' },
  },
  {
    id: 'dreadkeep_void',
    name: 'Dreadkeep Legion',
    colors: { base: '#28233d', trim: '#a6b4cc', acc: '#3cf2dc', hair: '#dce5f2', skin: '#e6cfc0', eye: '#42f5e6' },
  },
  {
    id: 'fracture_chaos',
    name: 'Fracture Rift',
    colors: { base: '#4a1c6b', trim: '#ff4275', acc: '#d45cff', hair: '#1d142b', skin: '#edd0bd', eye: '#ff3b78' },
  },
  {
    id: 'oakwood_ranger',
    name: 'Oakwood Warden',
    colors: { base: '#2c7849', trim: '#d6a449', acc: '#7dff6b', hair: '#59341e', skin: '#e8bc92', eye: '#42c95a' },
  },
  {
    id: 'arcanist_frost',
    name: 'Astral Frost',
    colors: { base: '#2845b8', trim: '#e0ecff', acc: '#6beeff', hair: '#1e2752', skin: '#f5d6ba', eye: '#6beeff' },
  },
];
