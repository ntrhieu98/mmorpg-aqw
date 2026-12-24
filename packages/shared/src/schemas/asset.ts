import { z } from 'zod';
import { CANONICAL_SLOTS, HexColorSchema } from './appearance.js';

export const SlotNameSchema = z.enum(CANONICAL_SLOTS);

export const ItemVisualSchema = z.object({
  id: z.string(),
  name: z.string(),
  category: z.enum(['armor', 'helm', 'cape', 'weapon', 'pet']),
  setId: z.string(),
  rarity: z.enum(['common', 'uncommon', 'rare', 'epic', 'legendary']),
  slotAttachments: z.partialRecord(SlotNameSchema, z.string()),
  hideHairFront: z.boolean().default(false),
  hideHairBack: z.boolean().default(false),
  recolorable: z.object({
    base: z.boolean().default(true),
    trim: z.boolean().default(true),
    acc: z.boolean().default(true),
  }),
  weaponTrailColor: HexColorSchema.optional(),
});

export type ItemVisual = z.infer<typeof ItemVisualSchema>;

export const AssetEntrySchema = z.object({
  alias: z.string(),
  kind: z.enum(['spine', 'atlas', 'texture', 'mask', 'parallax', 'entity', 'rive']),
  src: z.string(),
  maskSrc: z.string().optional(),
  atlasSrc: z.string().optional(),
  width: z.number().int().positive().optional(),
  height: z.number().int().positive().optional(),
  premultipliedAlpha: z.boolean().default(true),
  extrudePx: z.number().int().min(0).default(0),
  sha256: z.string().regex(/^[0-9a-f]{64}$/),
  bytes: z.number().int().nonnegative(),
});

export type AssetEntry = z.infer<typeof AssetEntrySchema>;

export const AssetBundleSchema = z.object({
  version: z.string(),
  assets: z.array(AssetEntrySchema),
});

export const AssetManifestSchema = z.object({
  schemaVersion: z.string(),
  spineVersion: z.string(),
  generatedAt: z.string(),
  buildHash: z.string(),
  bundles: z.record(z.string(), AssetBundleSchema),
});

export type AssetManifest = z.infer<typeof AssetManifestSchema>;
