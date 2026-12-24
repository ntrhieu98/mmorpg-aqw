// Builds native Spine 4.3.16 skeleton JSON with:
// - 6.0-heads-tall 3/4 heroic stance facing right (traced from target_hero_vanguard.jpg!)
// - All 20 CANONICAL_SLOTS in back-to-front draw order + articulated forearm/shin/boot_back slots
// - 2-bone arms, 2-bone legs, 3-bone cape chain, 2-bone rear hair chain + Spine 4.3 physics constraints
// - All 12 canonical 60 FPS animations with snappy wind-up, follow-through, and cape inertia
import type { PartSpec } from './hero-svg-parts.js';

type SlotAttachmentsMap = Record<string, Record<string, { name: string; x: number; y: number; width: number; height: number; rotation?: number }>>;

export function buildSpine43Json(parts: PartSpec[]): Record<string, unknown> {
  const byName = new Map(parts.map((p) => [p.name, p]));
  const attach = (partName: string, extraRot = 0) => {
    const p = byName.get(partName);
    if (!p) throw new Error(`Missing part spec: ${partName}`);
    return {
      name: partName,
      x: p.attachX,
      y: p.attachY,
      width: Math.round(p.width * 0.5),
      height: Math.round(p.height * 0.5),
      ...(extraRot !== 0 ? { rotation: extraRot } : {}),
    };
  };

  // Spine coordinates: +Y UP, +X RIGHT, CCW degrees.
  // Hero height: boots y=0 -> jaw y=150 -> head top y=184 -> hair spikes y=198 (~6 heads tall!).
  const bones = [
    { name: 'root' },
    { name: 'aura_bone', parent: 'root', x: 0, y: 2 },
    { name: 'pet_bone', parent: 'root', x: -84, y: 148 },
    { name: 'hips', parent: 'root', x: 0, y: 86 },

    // Articulated rear right leg (3/4 heroic wide stance)
    { name: 'leg_back', parent: 'hips', x: 14, y: -6, rotation: 10, length: 38 },
    { name: 'shin_back', parent: 'leg_back', x: 0, y: -36, rotation: -8, length: 34 },
    { name: 'boot_back', parent: 'shin_back', x: 0, y: -32, rotation: -2, length: 20 },

    // Articulated front left leg (closest to viewer)
    { name: 'leg_front', parent: 'hips', x: -12, y: -6, rotation: -8, length: 38 },
    { name: 'shin_front', parent: 'leg_front', x: 0, y: -36, rotation: 6, length: 34 },
    { name: 'boot_front', parent: 'shin_front', x: 0, y: -32, rotation: 2, length: 20 },

    // Tapered heroic upper body
    { name: 'torso', parent: 'hips', x: 0, y: 6, length: 50 },

    // 3-bone cape physics chain sweeping left behind hero
    { name: 'cape_root', parent: 'torso', x: -10, y: 42, length: 38 },
    { name: 'cape_mid', parent: 'cape_root', x: -24, y: -34, length: 38 },
    { name: 'cape_tip', parent: 'cape_mid', x: -20, y: -34, length: 32 },

    // Articulated rear arm holding offhand shield/tome/buckler
    { name: 'shoulder_back', parent: 'torso', x: 24, y: 41, length: 18 },
    { name: 'arm_back', parent: 'shoulder_back', x: 4, y: -5, rotation: 12, length: 25 },
    { name: 'forearm_back', parent: 'arm_back', x: 2, y: -23, rotation: -16, length: 24 },
    { name: 'offhand', parent: 'forearm_back', x: 6, y: -16, rotation: 4, length: 24 },

    // Head + 2-bone rear hair physics chain
    { name: 'neck', parent: 'torso', x: 2, y: 49, length: 10 },
    { name: 'head', parent: 'neck', x: 2, y: 7, length: 36 },
    { name: 'hair_back_bone', parent: 'head', x: -10, y: 18, length: 24 },
    { name: 'hair_back_tip', parent: 'hair_back_bone', x: -8, y: -22, length: 22 },

    // Articulated foreground arm holding primary greatsword/staff/runeblade angled down-right
    { name: 'shoulder_front', parent: 'torso', x: -24, y: 41, length: 18 },
    { name: 'arm_front', parent: 'shoulder_front', x: -2, y: -6, rotation: -14, length: 25 },
    { name: 'forearm_front', parent: 'arm_front', x: 2, y: -23, rotation: 18, length: 24 },
    { name: 'weapon_hand', parent: 'forearm_front', x: 4, y: -20, rotation: -124, length: 96 },
  ];

  // Exact back-to-front draw order (all 20 CANONICAL_SLOTS + articulated forearm/shin/boot_back)
  const slots = [
    { name: 'aura_ground', bone: 'aura_bone', attachment: 'aura_ring', blend: 'additive' },
    { name: 'pet_anchor', bone: 'pet_bone', attachment: 'pet_wisp' },
    { name: 'cape_back', bone: 'cape_root', attachment: 'cape_vanguard' },
    { name: 'hair_back', bone: 'hair_back_bone', attachment: 'hair_back_hero' },
    { name: 'weapon_offhand', bone: 'offhand', attachment: 'offhand_vanguard_shield' },
    { name: 'arm_back', bone: 'arm_back', attachment: 'arm_vanguard' },
    { name: 'forearm_back', bone: 'forearm_back', attachment: 'forearm_vanguard' },
    { name: 'shoulder_back', bone: 'shoulder_back', attachment: 'shoulder_vanguard' },
    { name: 'leg_back', bone: 'leg_back', attachment: 'leg_vanguard' },
    { name: 'shin_back', bone: 'shin_back', attachment: 'shin_vanguard' },
    { name: 'boot_back', bone: 'boot_back', attachment: 'boot_vanguard' },
    { name: 'body_torso', bone: 'torso', attachment: 'torso_vanguard' },
    { name: 'belt_hips', bone: 'hips', attachment: 'belt_vanguard' },
    { name: 'leg_front', bone: 'leg_front', attachment: 'leg_vanguard' },
    { name: 'shin_front', bone: 'shin_front', attachment: 'shin_vanguard' },
    { name: 'boot_front', bone: 'boot_front', attachment: 'boot_vanguard' },
    { name: 'head_base', bone: 'head', attachment: 'head_base' },
    { name: 'eyes', bone: 'head', attachment: 'eyes_hero' },
    { name: 'mouth', bone: 'head', attachment: 'mouth_hero' },
    { name: 'hair_front', bone: 'head', attachment: 'hair_front_hero' },
    { name: 'helm_overlay', bone: 'head', attachment: 'helm_vanguard' },
    { name: 'shoulder_front', bone: 'shoulder_front', attachment: 'shoulder_vanguard' },
    { name: 'arm_front', bone: 'arm_front', attachment: 'arm_vanguard' },
    { name: 'forearm_front', bone: 'forearm_front', attachment: 'forearm_vanguard' },
    { name: 'weapon_main', bone: 'weapon_hand', attachment: 'weapon_vanguard' },
  ];

  // Spine 4.3 spring physics on 3-bone cape + 2-bone rear hair
  const constraints = [
    {
      name: 'cape_physics',
      type: 'physics',
      order: 0,
      bone: 'cape_root',
      rotate: 0.72,
      inertia: 0.68,
      strength: 88,
      damping: 0.84,
      mass: 1.15,
      wind: 0.42,
      gravity: 0.14,
      mix: 0.9,
    },
    {
      name: 'hair_physics',
      type: 'physics',
      order: 1,
      bone: 'hair_back_bone',
      rotate: 0.52,
      inertia: 0.55,
      strength: 112,
      damping: 0.85,
      mass: 0.8,
      wind: 0.28,
      gravity: 0.1,
      mix: 0.78,
    },
  ];

  const defaultAttachments: SlotAttachmentsMap = {
    aura_ground: { aura_ring: attach('aura_ring') },
    pet_anchor: { pet_wisp: attach('pet_wisp') },
    cape_back: {
      cape_vanguard: attach('cape_vanguard'),
      cape_arcanist: attach('cape_arcanist'),
      cape_dreadlord: attach('cape_dreadlord'),
    },
    hair_back: { hair_back_hero: attach('hair_back_hero') },
    weapon_offhand: {
      offhand_vanguard_shield: attach('offhand_vanguard_shield'),
      offhand_arcanist_tome: attach('offhand_arcanist_tome'),
      offhand_dreadlord_buckler: attach('offhand_dreadlord_buckler'),
    },
    arm_back: {
      arm_vanguard: attach('arm_vanguard'),
      arm_arcanist: attach('arm_arcanist'),
      arm_dreadlord: attach('arm_dreadlord'),
    },
    forearm_back: {
      forearm_vanguard: attach('forearm_vanguard'),
      forearm_arcanist: attach('forearm_arcanist'),
      forearm_dreadlord: attach('forearm_dreadlord'),
    },
    shoulder_back: {
      shoulder_vanguard: attach('shoulder_vanguard'),
      shoulder_arcanist: attach('shoulder_arcanist'),
      shoulder_dreadlord: attach('shoulder_dreadlord'),
    },
    leg_back: {
      leg_vanguard: attach('leg_vanguard'),
      leg_arcanist: attach('leg_arcanist'),
      leg_dreadlord: attach('leg_dreadlord'),
    },
    shin_back: {
      shin_vanguard: attach('shin_vanguard'),
      shin_arcanist: attach('shin_arcanist'),
      shin_dreadlord: attach('shin_dreadlord'),
    },
    boot_back: {
      boot_vanguard: attach('boot_vanguard'),
      boot_arcanist: attach('boot_arcanist'),
      boot_dreadlord: attach('boot_dreadlord'),
    },
    body_torso: {
      torso_vanguard: attach('torso_vanguard'),
      torso_arcanist: attach('torso_arcanist'),
      torso_dreadlord: attach('torso_dreadlord'),
    },
    belt_hips: {
      belt_vanguard: attach('belt_vanguard'),
      belt_arcanist: attach('belt_arcanist'),
      belt_dreadlord: attach('belt_dreadlord'),
    },
    leg_front: {
      leg_vanguard: attach('leg_vanguard'),
      leg_arcanist: attach('leg_arcanist'),
      leg_dreadlord: attach('leg_dreadlord'),
    },
    shin_front: {
      shin_vanguard: attach('shin_vanguard'),
      shin_arcanist: attach('shin_arcanist'),
      shin_dreadlord: attach('shin_dreadlord'),
    },
    boot_front: {
      boot_vanguard: attach('boot_vanguard'),
      boot_arcanist: attach('boot_arcanist'),
      boot_dreadlord: attach('boot_dreadlord'),
    },
    head_base: { head_base: attach('head_base') },
    eyes: { eyes_hero: attach('eyes_hero') },
    mouth: { mouth_hero: attach('mouth_hero') },
    hair_front: { hair_front_hero: attach('hair_front_hero') },
    helm_overlay: {
      helm_vanguard: attach('helm_vanguard'),
      helm_arcanist: attach('helm_arcanist'),
      helm_dreadlord: attach('helm_dreadlord'),
    },
    shoulder_front: {
      shoulder_vanguard: attach('shoulder_vanguard'),
      shoulder_arcanist: attach('shoulder_arcanist'),
      shoulder_dreadlord: attach('shoulder_dreadlord'),
    },
    arm_front: {
      arm_vanguard: attach('arm_vanguard'),
      arm_arcanist: attach('arm_arcanist'),
      arm_dreadlord: attach('arm_dreadlord'),
    },
    forearm_front: {
      forearm_vanguard: attach('forearm_vanguard'),
      forearm_arcanist: attach('forearm_arcanist'),
      forearm_dreadlord: attach('forearm_dreadlord'),
    },
    weapon_main: {
      weapon_vanguard: attach('weapon_vanguard'),
      weapon_arcanist: attach('weapon_arcanist'),
      weapon_dreadlord: attach('weapon_dreadlord'),
    },
  };

  // All 12 canonical 60 FPS animations using articulated elbow/knee bends!
  const animations = {
    idle: {
      bones: {
        torso: {
          translate: [{ time: 0, y: 0 }, { time: 0.8, y: 2.8 }, { time: 1.6, y: 0 }],
          rotate: [{ time: 0, value: 0 }, { time: 0.8, value: 1.4 }, { time: 1.6, value: 0 }],
        },
        head: { rotate: [{ time: 0, value: 0 }, { time: 0.8, value: -1.8 }, { time: 1.6, value: 0 }] },
        arm_front: { rotate: [{ time: 0, value: 0 }, { time: 0.8, value: 4.5 }, { time: 1.6, value: 0 }] },
        forearm_front: { rotate: [{ time: 0, value: 0 }, { time: 0.8, value: 4 }, { time: 1.6, value: 0 }] },
        arm_back: { rotate: [{ time: 0, value: 0 }, { time: 0.8, value: -4.5 }, { time: 1.6, value: 0 }] },
        cape_root: { rotate: [{ time: 0, value: -2 }, { time: 0.8, value: -7 }, { time: 1.6, value: -2 }] },
        pet_bone: { translate: [{ time: 0, y: 0 }, { time: 0.8, y: 12 }, { time: 1.6, y: 0 }] },
      },
    },
    walk: {
      bones: {
        hips: { translate: [{ time: 0, y: 0 }, { time: 0.18, y: 4.5 }, { time: 0.36, y: 0 }, { time: 0.54, y: 4.5 }, { time: 0.72, y: 0 }] },
        torso: { rotate: [{ time: 0, value: -4 }, { time: 0.36, value: -6 }, { time: 0.72, value: -4 }] },
        leg_front: { rotate: [{ time: 0, value: 24 }, { time: 0.36, value: -18 }, { time: 0.72, value: 24 }] },
        shin_front: { rotate: [{ time: 0, value: -12 }, { time: 0.18, value: -24 }, { time: 0.36, value: -6 }, { time: 0.72, value: -12 }] },
        leg_back: { rotate: [{ time: 0, value: -20 }, { time: 0.36, value: 24 }, { time: 0.72, value: -20 }] },
        shin_back: { rotate: [{ time: 0, value: -6 }, { time: 0.36, value: -16 }, { time: 0.54, value: -26 }, { time: 0.72, value: -6 }] },
        arm_front: { rotate: [{ time: 0, value: -12 }, { time: 0.36, value: 18 }, { time: 0.72, value: -12 }] },
        forearm_front: { rotate: [{ time: 0, value: 8 }, { time: 0.36, value: 16 }, { time: 0.72, value: 8 }] },
        arm_back: { rotate: [{ time: 0, value: 16 }, { time: 0.36, value: -14 }, { time: 0.72, value: 16 }] },
        cape_root: { rotate: [{ time: 0, value: -12 }, { time: 0.36, value: -20 }, { time: 0.72, value: -12 }] },
      },
    },
    run: {
      bones: {
        hips: { translate: [{ time: 0, y: -3 }, { time: 0.13, y: 8 }, { time: 0.26, y: -3 }, { time: 0.39, y: 8 }, { time: 0.52, y: -3 }] },
        torso: { rotate: [{ time: 0, value: -12 }, { time: 0.26, value: -16 }, { time: 0.52, value: -12 }] },
        head: { rotate: [{ time: 0, value: 9 }, { time: 0.26, value: 12 }, { time: 0.52, value: 9 }] },
        leg_front: { rotate: [{ time: 0, value: 42 }, { time: 0.26, value: -34 }, { time: 0.52, value: 42 }] },
        shin_front: { rotate: [{ time: 0, value: -24 }, { time: 0.13, value: -44 }, { time: 0.26, value: -10 }, { time: 0.52, value: -24 }] },
        leg_back: { rotate: [{ time: 0, value: -34 }, { time: 0.26, value: 42 }, { time: 0.52, value: -34 }] },
        shin_back: { rotate: [{ time: 0, value: -12 }, { time: 0.26, value: -26 }, { time: 0.39, value: -44 }, { time: 0.52, value: -12 }] },
        arm_front: { rotate: [{ time: 0, value: -24 }, { time: 0.26, value: 26 }, { time: 0.52, value: -24 }] },
        forearm_front: { rotate: [{ time: 0, value: 20 }, { time: 0.26, value: 30 }, { time: 0.52, value: 20 }] },
        arm_back: { rotate: [{ time: 0, value: 28 }, { time: 0.26, value: -22 }, { time: 0.52, value: 28 }] },
        cape_root: { rotate: [{ time: 0, value: -24 }, { time: 0.26, value: -34 }, { time: 0.52, value: -24 }] },
      },
    },
    auto_attack_1: {
      bones: {
        torso: { rotate: [{ time: 0, value: 0 }, { time: 0.12, value: 14 }, { time: 0.24, value: -16 }, { time: 0.45, value: 0 }] },
        shoulder_front: { rotate: [{ time: 0, value: 0 }, { time: 0.12, value: 28 }, { time: 0.24, value: -18 }, { time: 0.45, value: 0 }] },
        arm_front: { rotate: [{ time: 0, value: 0 }, { time: 0.12, value: 112 }, { time: 0.24, value: -24 }, { time: 0.45, value: 0 }] },
        forearm_front: { rotate: [{ time: 0, value: 0 }, { time: 0.12, value: 26 }, { time: 0.24, value: -16 }, { time: 0.45, value: 0 }] },
        weapon_hand: { rotate: [{ time: 0, value: 0 }, { time: 0.12, value: 120 }, { time: 0.24, value: 18 }, { time: 0.45, value: 0 }] },
      },
    },
    auto_attack_2: {
      bones: {
        torso: { rotate: [{ time: 0, value: 0 }, { time: 0.14, value: -12 }, { time: 0.28, value: 16 }, { time: 0.48, value: 0 }] },
        arm_front: { rotate: [{ time: 0, value: 0 }, { time: 0.14, value: -34 }, { time: 0.28, value: 98 }, { time: 0.48, value: 0 }] },
        forearm_front: { rotate: [{ time: 0, value: 0 }, { time: 0.14, value: -18 }, { time: 0.28, value: 24 }, { time: 0.48, value: 0 }] },
        weapon_hand: { rotate: [{ time: 0, value: 0 }, { time: 0.14, value: 8 }, { time: 0.28, value: 105 }, { time: 0.48, value: 0 }] },
        hips: { translate: [{ time: 0, x: 0 }, { time: 0.24, x: 14 }, { time: 0.48, x: 0 }] },
      },
    },
    cast_spell: {
      bones: {
        hips: { translate: [{ time: 0, y: 0 }, { time: 0.2, y: 8 }, { time: 0.42, y: 5 }, { time: 0.58, y: 0 }] },
        torso: { rotate: [{ time: 0, value: 0 }, { time: 0.2, value: 10 }, { time: 0.42, value: -6 }, { time: 0.58, value: 0 }] },
        arm_front: { rotate: [{ time: 0, value: 0 }, { time: 0.2, value: 118 }, { time: 0.38, value: 88 }, { time: 0.58, value: 0 }] },
        weapon_hand: { rotate: [{ time: 0, value: 0 }, { time: 0.2, value: 110 }, { time: 0.38, value: 96 }, { time: 0.58, value: 0 }] },
        arm_back: { rotate: [{ time: 0, value: 0 }, { time: 0.2, value: 84 }, { time: 0.38, value: 64 }, { time: 0.58, value: 0 }] },
        cape_root: { rotate: [{ time: 0, value: -2 }, { time: 0.24, value: -28 }, { time: 0.58, value: -2 }] },
      },
    },
    heavy_slam: {
      bones: {
        hips: { translate: [{ time: 0, x: 0, y: 0 }, { time: 0.22, x: -8, y: 24 }, { time: 0.38, x: 20, y: -12 }, { time: 0.68, x: 0, y: 0 }] },
        torso: { rotate: [{ time: 0, value: 0 }, { time: 0.22, value: 22 }, { time: 0.38, value: -26 }, { time: 0.68, value: 0 }] },
        arm_front: { rotate: [{ time: 0, value: 0 }, { time: 0.22, value: 138 }, { time: 0.38, value: -38 }, { time: 0.68, value: 0 }] },
        weapon_hand: { rotate: [{ time: 0, value: 0 }, { time: 0.22, value: 132 }, { time: 0.38, value: 14 }, { time: 0.68, value: 0 }] },
        leg_front: { rotate: [{ time: 0, value: 0 }, { time: 0.22, value: 28 }, { time: 0.38, value: -16 }, { time: 0.68, value: 0 }] },
        shin_front: { rotate: [{ time: 0, value: 0 }, { time: 0.22, value: -34 }, { time: 0.38, value: 14 }, { time: 0.68, value: 0 }] },
      },
    },
    dodge_back: {
      bones: {
        hips: { translate: [{ time: 0, x: 0, y: 0 }, { time: 0.14, x: -34, y: 10 }, { time: 0.36, x: 0, y: 0 }] },
        torso: { rotate: [{ time: 0, value: 0 }, { time: 0.14, value: 18 }, { time: 0.36, value: 0 }] },
        leg_front: { rotate: [{ time: 0, value: 0 }, { time: 0.14, value: -26 }, { time: 0.36, value: 0 }] },
        cape_root: { rotate: [{ time: 0, value: -2 }, { time: 0.14, value: 24 }, { time: 0.36, value: -2 }] },
      },
    },
    hit_react: {
      bones: {
        hips: { translate: [{ time: 0, x: 0 }, { time: 0.08, x: -14 }, { time: 0.28, x: 0 }] },
        torso: { rotate: [{ time: 0, value: 0 }, { time: 0.08, value: 16 }, { time: 0.28, value: 0 }] },
        head: { rotate: [{ time: 0, value: 0 }, { time: 0.08, value: 18 }, { time: 0.28, value: 0 }] },
      },
    },
    death: {
      bones: {
        hips: {
          translate: [{ time: 0, x: 0, y: 0 }, { time: 0.35, x: -10, y: -20 }, { time: 0.85, x: -34, y: -68 }],
          rotate: [{ time: 0, value: 0 }, { time: 0.35, value: 26 }, { time: 0.85, value: 84 }],
        },
        arm_front: { rotate: [{ time: 0, value: 0 }, { time: 0.85, value: -42 }] },
        head: { rotate: [{ time: 0, value: 0 }, { time: 0.85, value: -22 }] },
      },
    },
    emote_dance: {
      bones: {
        hips: { translate: [{ time: 0, y: 0 }, { time: 0.35, y: 10 }, { time: 0.7, y: 0 }, { time: 1.05, y: 10 }, { time: 1.4, y: 0 }] },
        torso: { rotate: [{ time: 0, value: -10 }, { time: 0.35, value: 12 }, { time: 0.7, value: -10 }, { time: 1.05, value: 12 }, { time: 1.4, value: -10 }] },
        arm_front: { rotate: [{ time: 0, value: 92 }, { time: 0.35, value: 128 }, { time: 0.7, value: 92 }, { time: 1.05, value: 128 }, { time: 1.4, value: 92 }] },
        arm_back: { rotate: [{ time: 0, value: 128 }, { time: 0.35, value: 92 }, { time: 0.7, value: 128 }, { time: 1.05, value: 92 }, { time: 1.4, value: 128 }] },
      },
    },
    emote_wave: {
      bones: {
        torso: { rotate: [{ time: 0, value: 0 }, { time: 0.25, value: 6 }, { time: 0.75, value: 6 }, { time: 1.0, value: 0 }] },
        arm_front: { rotate: [{ time: 0, value: 0 }, { time: 0.2, value: 132 }, { time: 0.4, value: 108 }, { time: 0.6, value: 134 }, { time: 0.8, value: 108 }, { time: 1.0, value: 0 }] },
        head: { rotate: [{ time: 0, value: 0 }, { time: 0.3, value: -8 }, { time: 0.7, value: 6 }, { time: 1.0, value: 0 }] },
      },
    },
  };

  return {
    skeleton: {
      hash: 'aethelore-hero-v2',
      spine: '4.3.16',
      x: -120,
      y: -12,
      width: 240,
      height: 220,
      images: './parts/',
    },
    bones,
    slots,
    constraints,
    skins: [{ name: 'default', attachments: defaultAttachments }],
    events: {},
    animations,
  };
}
