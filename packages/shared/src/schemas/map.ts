import { z } from 'zod';
import { HexColorSchema } from './appearance.js';

export const PadNameSchema = z.enum(['Enter', 'Spawn', 'Left', 'Right', 'Top', 'Bottom', 'Up', 'Down']);
export type PadName = z.infer<typeof PadNameSchema>;

export const ParallaxLayerSchema = z.object({
  id: z.string(),
  assetAlias: z.string(),
  src: z.string(),
  parallaxX: z.number().min(0).max(1.5),
  parallaxY: z.number().min(0).max(0.5).default(0),
  zOrder: z.number().int(),
  blendMode: z.enum(['normal', 'add', 'screen', 'multiply']).default('normal'),
  alpha: z.number().min(0).max(1).default(1),
});

export const CellLightSchema = z.object({
  id: z.string(),
  x: z.number(),
  y: z.number(),
  radius: z.number().positive(),
  color: HexColorSchema,
  intensity: z.number().min(0).max(1),
  flicker: z.boolean().default(false),
});

export const ExitTriggerSchema = z.object({
  id: z.string(),
  label: z.string(),
  bounds: z.object({ x: z.number(), y: z.number(), w: z.number(), h: z.number() }),
  targetMap: z.string().optional(),
  targetCell: z.string(),
  targetPad: PadNameSchema,
});

export const CellSchema = z.object({
  id: z.string(),
  mapId: z.string(),
  title: z.string(),
  safeZone: z.boolean().default(false),
  ambientPreset: z.enum(['hub', 'forest', 'citadel', 'crypt', 'rift']),
  stageWidth: z.number().int().positive(),
  stageHeight: z.number().int().positive(),
  parallaxLayers: z.array(ParallaxLayerSchema).min(4),
  walkmesh: z.array(z.tuple([z.number(), z.number()])).min(3),
  pads: z.partialRecord(PadNameSchema, z.object({ x: z.number(), y: z.number(), facing: z.union([z.literal(1), z.literal(-1)]) })),
  exits: z.array(ExitTriggerSchema).default([]),
  lights: z.array(CellLightSchema).default([]),
});

export type CellDef = z.infer<typeof CellSchema>;

// Pure deterministic point-in-polygon + nearest-point clamping for shared walkmesh validation.
export function pointInPolygon(px: number, py: number, poly: ReadonlyArray<[number, number]>): boolean {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const pi = poly[i]!;
    const pj = poly[j]!;
    const xi = pi[0];
    const yi = pi[1];
    const xj = pj[0];
    const yj = pj[1];
    const intersect = yi > py !== yj > py && px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-9) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

/** Pixels per second; the client moves heroes at the speed the server uses. */
export const PLAYER_RUN_SPEED = 290;

export function clampPointToWalkmesh(
  px: number,
  py: number,
  poly: ReadonlyArray<[number, number]>,
): { x: number; y: number } {
  if (poly.length < 3 || pointInPolygon(px, py, poly)) {
    return { x: px, y: py };
  }
  let bestX = px;
  let bestY = py;
  let bestD2 = Number.POSITIVE_INFINITY;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [ax, ay] = poly[j]!;
    const [bx, by] = poly[i]!;
    const abx = bx - ax;
    const aby = by - ay;
    const len2 = abx * abx + aby * aby;
    const t = len2 > 0 ? Math.max(0, Math.min(1, ((px - ax) * abx + (py - ay) * aby) / len2)) : 0;
    const cx = ax + abx * t;
    const cy = ay + aby * t;
    const d2 = (px - cx) * (px - cx) + (py - cy) * (py - cy);
    if (d2 < bestD2) {
      bestD2 = d2;
      bestX = cx;
      bestY = cy;
    }
  }
  return { x: bestX, y: bestY };
}
