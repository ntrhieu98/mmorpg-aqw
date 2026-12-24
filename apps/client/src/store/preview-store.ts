import { create } from 'zustand';
import {
  GEAR_SET_PRESETS,
  type CanonicalAnimation,
  type HeroAppearance,
  type HeroColors,
} from '@aethelore/shared';
import type { DamageKind } from '../engine/vfx-engine.js';

export interface TelemetrySnapshot {
  fps: number;
  frameTimeMs: number;
  backend: string;
  heroCount: number;
  recolorBakeMs: number;
  canvasSize: [number, number];
  heroPos: [number, number];
}

export interface PreviewCommands {
  playAnim: (anim: CanonicalAnimation, loop: boolean) => void;
  triggerSlash: () => void;
  triggerSpell: () => void;
  triggerCritShowcase: () => void;
  spawnNumber: (kind: DamageKind) => void;
  spawnAllNumbers: () => void;
  resetPosition: () => void;
}

interface PreviewStore {
  appearance: HeroAppearance;
  activeSetId: string;
  activeAnim: CanonicalAnimation;
  zoom: 1 | 1.5 | 2;
  crowdCount: 1 | 20;
  showWalkmesh: boolean;
  shakeEnabled: boolean;
  inspectorOpen: boolean;
  telemetry: TelemetrySnapshot;
  commands: PreviewCommands | null;

  setAppearancePatch: (patch: Partial<HeroAppearance>) => void;
  setColor: (channel: keyof HeroColors, hex: string) => void;
  setAllColors: (colors: HeroColors) => void;
  applyGearSet: (setId: string) => void;
  setActiveAnim: (anim: CanonicalAnimation) => void;
  setZoom: (zoom: 1 | 1.5 | 2) => void;
  setCrowdCount: (count: 1 | 20) => void;
  setShowWalkmesh: (show: boolean) => void;
  setShakeEnabled: (enabled: boolean) => void;
  setInspectorOpen: (open: boolean) => void;
  setTelemetry: (t: TelemetrySnapshot) => void;
  setCommands: (c: PreviewCommands | null) => void;
}

const defaultSet = GEAR_SET_PRESETS[0]!;

export const usePreviewStore = create<PreviewStore>((set) => ({
  appearance: {
    bodyType: 'A',
    armorId: defaultSet.armorId,
    helmId: defaultSet.helmId,
    capeId: defaultSet.capeId,
    weaponId: defaultSet.weaponId,
    petId: defaultSet.petId,
    showHelm: true,
    showCape: true,
    showPet: true,
    colors: { ...defaultSet.defaultColors },
  },
  activeSetId: defaultSet.id,
  activeAnim: 'idle',
  zoom: 1,
  crowdCount: 1,
  showWalkmesh: false,
  shakeEnabled: true,
  inspectorOpen: true,
  telemetry: {
    fps: 60,
    frameTimeMs: 16.6,
    backend: 'init',
    heroCount: 1,
    recolorBakeMs: 0,
    canvasSize: [1280, 720],
    heroPos: [800, 610],
  },
  commands: null,

  setAppearancePatch: (patch) =>
    set((s) => ({ appearance: { ...s.appearance, ...patch } })),

  setColor: (channel, hex) =>
    set((s) => ({
      appearance: {
        ...s.appearance,
        colors: { ...s.appearance.colors, [channel]: hex },
      },
    })),

  setAllColors: (colors) =>
    set((s) => ({
      appearance: { ...s.appearance, colors: { ...colors } },
    })),

  applyGearSet: (setId) =>
    set((s) => {
      const preset = GEAR_SET_PRESETS.find((g) => g.id === setId);
      if (!preset) return s;
      return {
        activeSetId: preset.id,
        appearance: {
          ...s.appearance,
          armorId: preset.armorId,
          helmId: preset.helmId,
          capeId: preset.capeId,
          weaponId: preset.weaponId,
          petId: preset.petId,
          colors: { ...preset.defaultColors },
        },
      };
    }),

  setActiveAnim: (activeAnim) => set({ activeAnim }),
  setZoom: (zoom) => set({ zoom }),
  setCrowdCount: (crowdCount) => set({ crowdCount }),
  setShowWalkmesh: (showWalkmesh) => set({ showWalkmesh }),
  setShakeEnabled: (shakeEnabled) => set({ shakeEnabled }),
  setInspectorOpen: (inspectorOpen) => set({ inspectorOpen }),
  setTelemetry: (telemetry) => set({ telemetry }),
  setCommands: (commands) => set({ commands }),
}));
