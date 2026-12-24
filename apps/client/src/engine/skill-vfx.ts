// Per-skill combat effects, keyed by the `vfx` field of shared CLASSES. Every entry is composed from the
// small building blocks below and differs in shape and motion; classes sharing a key get their own branch.
// Type-only imports keep this module loadable without Pixi (coverage check).
import type { TexName, VfxEngine } from './vfx-engine.js';

export interface Pt {
  x: number;
  y: number;
}

export interface SkillVfxEvent {
  vfx: string;
  kind: string;
  sourceId: string;
  targetId: string;
  anim?: string;
  crit?: boolean;
  /** Class of the casting player, if the caster is a player. */
  classId?: string;
  /** Caster feet position. */
  from?: Pt;
  /** Receiver feet position. */
  to?: Pt;
  /** Caster rig facing, used when the direction cannot be derived from the positions. */
  facing?: 1 | -1;
  /** Current receiver position, so heals and buffs stick to a walking character. */
  follow?: () => Pt | undefined;
}

interface Ctx {
  v: VfxEngine;
  cls: string;
  /** Caster chest and feet. */
  s: Pt;
  sf: Pt;
  /** Target chest and feet. */
  t: Pt;
  tf: Pt;
  dir: 1 | -1;
  self: boolean;
  dodged: boolean;
  /** The heavier version of a key (heavy_slam animation). */
  heavy: boolean;
  /** Size factor, larger on critical hits. */
  k: number;
  /** Feet of the receiver right now. */
  at: () => Pt;
}

interface SkillFx {
  /** Caster-side part, played once per cast however many targets it has. */
  cast?: (c: Ctx) => void;
  /** Per-target part. Returns the seconds until impact (damage number and hit reaction wait for it). */
  hit: (c: Ctx) => number;
}

const CHEST = 80;
const TAU = Math.PI * 2;

const outCubic = (p: number): number => 1 - (1 - p) ** 3;
const inCubic = (p: number): number => p * p * p;
const inOut = (p: number): number => (p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2);
const outBack = (p: number): number => 1 + 2.7 * (p - 1) ** 3 + 1.7 * (p - 1) ** 2;
/** Fade in over `a`, hold, fade out over the last `r`. */
const env = (p: number, a = 0.12, r = 0.35): number => Math.max(0, Math.min(1, p / a, (1 - p) / r));
const rnd = (a: number, b: number): number => a + Math.random() * (b - a);
const mix = (a: Pt, b: Pt, p: number): Pt => ({ x: a.x + (b.x - a.x) * p, y: a.y + (b.y - a.y) * p });
const up = (p: Pt, dy: number, dx = 0): Pt => ({ x: p.x + dx, y: p.y - dy });

// ---------------------------------------------------------------- building blocks

interface Look {
  add?: boolean;
  ground?: boolean;
  delay?: number;
  alpha?: number;
}

/** One sprite; `draw` sets position (p), size in pixels, rotation and opacity. */
function fx(
  c: Ctx,
  tex: TexName,
  color: number,
  ttl: number,
  draw: (p: number) => { at: Pt; w: number; h?: number; rot?: number; a?: number },
  look: Look = {},
): void {
  const spr = c.v.sprite(tex, color, look.add, look.ground ? c.v.groundLayer : undefined);
  c.v.play(
    spr,
    ttl,
    (p) => {
      const d = draw(p);
      spr.position.set(d.at.x, d.at.y);
      spr.scale.set(d.w / 128, (d.h ?? d.w) / 128);
      spr.rotation = d.rot ?? 0;
      spr.alpha = (d.a ?? env(p)) * (look.alpha ?? 1);
    },
    look.delay ?? 0,
  );
}

const glow = (c: Ctx, at: Pt, color: number, size: number, ttl: number, delay = 0): void =>
  fx(c, 'glow', color, ttl, (p) => ({ at, w: size * (0.5 + outCubic(p) * 0.6) }), { add: true, delay });

/** Expanding (or, with from > to, collapsing) ring; squash < 1 lays it on the ground. */
function ring(c: Ctx, at: Pt, color: number, from: number, to: number, ttl: number, delay = 0, squash = 0.36): void {
  fx(
    c,
    'ring',
    color,
    ttl,
    (p) => {
      const w = from + (to - from) * outCubic(p);
      return { at, w, h: w * squash };
    },
    { delay, ground: squash < 0.6 },
  );
}

interface Spray {
  speed?: number;
  gravity?: number;
  /** Initial upward bias. */
  lift?: number;
  size?: number;
  ttl?: number;
  delay?: number;
  add?: boolean;
  /** Point the sprite along its velocity instead of spinning. */
  aim?: boolean;
}

function spray(c: Ctx, at: Pt, tex: TexName, color: number, count: number, o: Spray = {}): void {
  const { speed = 200, gravity = 420, lift = 60, size = 18, ttl = 0.45 } = o;
  for (let i = 0; i < count; i++) {
    const a = (TAU * i) / count + rnd(-0.3, 0.3);
    const v = speed * rnd(0.5, 1.15);
    const vx = Math.cos(a) * v;
    const vy = Math.sin(a) * v - lift;
    const life = ttl * rnd(0.75, 1.2);
    const spin = rnd(-6, 6);
    const w = size * rnd(0.7, 1.25);
    fx(
      c,
      tex,
      color,
      life,
      (p) => {
        const t = p * life;
        return {
          at: { x: at.x + vx * t, y: at.y + vy * t + 0.5 * gravity * t * t },
          w: w * (1 - p * 0.45),
          rot: o.aim ? Math.atan2(vy + gravity * t, vx) + Math.PI / 2 : spin * t,
          a: env(p, 0.05, 0.5),
        };
      },
      { delay: o.delay, add: o.add },
    );
  }
}

interface Flight {
  dur?: number;
  delay?: number;
  /** Arc height; positive bows upward. */
  arc?: number;
  size?: number;
  /** Width / height ratio of the sprite. */
  aspect?: number;
  /** Extra rotation over the flight; without it the sprite points along its path. */
  spin?: number;
  /** Rotation offset so the shape's nose leads. */
  nose?: number;
  trail?: number;
  trailTex?: TexName;
  trailSize?: number;
  /** Side-to-side weave in pixels. */
  weave?: number;
  add?: boolean;
}

/** Projectile from a to b with an optional trail left behind it. */
function fly(c: Ctx, a: Pt, b: Pt, tex: TexName, color: number, o: Flight = {}): number {
  const { dur = 0.18, delay = 0, arc = 0, size = 34, aspect = 1, weave = 0 } = o;
  const pos = (p: number): Pt => {
    const m = mix(a, b, p);
    const w = Math.sin(p * Math.PI * 3) * weave;
    return { x: m.x, y: m.y - Math.sin(p * Math.PI) * arc + w };
  };
  fx(
    c,
    tex,
    color,
    dur,
    (p) => {
      const e = p * p * 0.4 + p * 0.6; // slight acceleration into the target
      const here = pos(e);
      const next = pos(e + 0.02);
      const rot = o.spin ? o.spin * p : Math.atan2(next.y - here.y, next.x - here.x) + (o.nose ?? 0);
      return { at: here, w: size * aspect, h: size, rot, a: 1 };
    },
    { delay, add: o.add },
  );
  if (o.trail !== undefined) {
    const n = 9;
    const ts = o.trailSize ?? size * 0.8;
    for (let i = 0; i < n; i++) {
      const at = pos((i + 0.5) / n);
      fx(c, o.trailTex ?? 'glow', o.trail, 0.22, (p) => ({ at, w: ts * (1 - p * 0.6), a: 0.75 * (1 - p) }), {
        add: !o.trailTex,
        delay: delay + (i / n) * dur,
      });
    }
  }
  return delay + dur;
}

/** Straight band between two points that strikes and then thins out. */
function beam(c: Ctx, a: Pt, b: Pt, color: number, width: number, ttl: number, delay = 0, add = true): void {
  const rot = Math.atan2(b.y - a.y, b.x - a.x);
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  fx(
    c,
    'streak',
    color,
    ttl,
    (p) => {
      const reach = outCubic(Math.min(1, p / 0.3));
      return { at: mix(a, b, reach / 2), w: len * reach * 1.1, h: width * (1 - inCubic(p) * 0.8), rot, a: env(p, 0.05, 0.5) };
    },
    { delay, add },
  );
}

/** Curved blade sweep around `at`; angles are for a right-facing caster and mirrored by dir. */
function swing(
  c: Ctx,
  at: Pt,
  color: number,
  size: number,
  from: number,
  to: number,
  o: { delay?: number; dur?: number; flat?: number; tex?: TexName } = {},
): void {
  const { delay = 0, dur = 0.26, flat = 1 } = o;
  // Three copies lagging behind each other read as a motion smear.
  for (let i = 0; i < 3; i++) {
    fx(
      c,
      o.tex ?? 'arc',
      i === 0 ? 0xffffff : color,
      dur,
      (p) => {
        const e = inOut(Math.min(1, p * 1.35));
        const ang = from + (to - from) * Math.max(0, e - i * 0.11);
        const w = size * (0.9 + outCubic(p) * 0.2);
        return { at, w: w * c.dir, h: w * flat, rot: ang * c.dir, a: env(p, 0.08, 0.4) * (1 - i * 0.28) };
      },
      { delay: delay + i * 0.008 },
    );
  }
}

/** Copies of `tex` circling the receiver while rising (spiral auras). */
function orbit(
  c: Ctx,
  tex: TexName,
  color: number,
  count: number,
  o: { radius: number; from: number; to: number; turns: number; size: number; ttl: number; delay?: number },
): void {
  for (let i = 0; i < count; i++) {
    const phase = (TAU * i) / count;
    fx(
      c,
      tex,
      color,
      o.ttl,
      (p) => {
        const a = phase + p * o.turns * TAU;
        const f = c.at();
        const depth = 0.8 + 0.2 * Math.sin(a);
        return {
          at: { x: f.x + Math.cos(a) * o.radius, y: f.y - (o.from + (o.to - o.from) * inOut(p)) + Math.sin(a) * o.radius * 0.3 },
          w: o.size * depth,
          a: env(p, 0.2, 0.3) * depth,
        };
      },
      { delay: o.delay },
    );
  }
}

/** A sprite dropped onto `to` from `height` above; returns the landing time. */
function drop(c: Ctx, to: Pt, tex: TexName, color: number, size: number, height: number, delay = 0, dur = 0.18, lean = 0): number {
  const a = { x: to.x - lean, y: to.y - height };
  const rot = Math.atan2(-lean, height);
  fx(c, tex, color, dur, (p) => ({ at: mix(a, to, inCubic(p)), w: size, rot, a: Math.min(1, p * 4) }), { delay });
  fx(c, tex, color, 0.22, (p) => ({ at: to, w: size * (1 + p * 0.15), rot, a: 1 - p }), { delay: delay + dur });
  return delay + dur;
}

/** Small white flash and star at the point of impact; bigger on crits. */
function strike(c: Ctx, at: Pt, color: number, delay: number): void {
  if (c.dodged) return;
  glow(c, at, color, 110 * c.k, 0.2, delay);
  if (c.k > 1) fx(c, 'star', 0xfff2b0, 0.3, (p) => ({ at, w: 70 + 110 * outBack(p), rot: p * 0.6 }), { delay });
}

const RUNES: TexName[] = ['rune1', 'rune2', 'rune3'];

// ---------------------------------------------------------------- the table

export const SKILL_VFX: Record<string, SkillFx> = {
  // Basic melee strikes and Trailwarden's mark.
  slash: {
    hit: (c) => {
      const near = up(c.sf, CHEST, c.dir * 30);
      if (c.cls === 'trailwarden') {
        // Quarry Mark: arrow, then a reticle snapping shut on the quarry.
        const land = fly(c, c.s, c.t, 'arrow', 0xe8f59a, { nose: -Math.PI / 2, size: 64, dur: 0.15, trail: 0x9fc24a, trailSize: 30 });
        if (!c.dodged) {
          fx(c, 'reticle', 0xff8a3d, 0.62, (p) => ({ at: c.t, w: (170 - 90 * outBack(Math.min(1, p * 2.4))) * c.k, rot: (1 - outCubic(Math.min(1, p * 2))) * 1.6, a: env(p, 0.1, 0.25) }), { delay: land });
          fx(c, 'chevron', 0xff8a3d, 0.62, (p) => ({ at: up(c.t, 52 - 10 * Math.abs(Math.sin(p * 9))), w: 30, rot: Math.PI }), { delay: land });
          strike(c, c.t, 0xc8e06a, land);
        }
        return land;
      }
      if (c.cls === 'shadowblade') {
        // Twin Strike: two thin blades crossing in an X.
        const x = c.dir * 58;
        beam(c, up(c.t, 62, -x), up(c.t, -52, x), 0x9d5cff, 24, 0.26, 0, false);
        beam(c, up(c.t, 62, x), up(c.t, -52, -x), 0x4fd8c9, 24, 0.26, 0.08, false);
        strike(c, c.t, 0x9d5cff, 0.11);
        return 0.09;
      }
      if (c.cls === 'templar') {
        // Dawn Strike: rising cut that ends in a dawn sun.
        swing(c, near, 0xffc93d, 165 * c.k, 1.7, -1.5, { dur: 0.3 });
        if (!c.dodged) {
          fx(c, 'sun', 0xffdf6b, 0.4, (p) => ({ at: up(c.t, 20 + p * 40), w: 80 * c.k * outBack(Math.min(1, p * 2.5)), rot: p * 1.2 }), { delay: 0.12 });
          strike(c, c.t, 0xffdf6b, 0.12);
        }
        return 0.12;
      }
      if (c.cls === 'bloodreaver') {
        // Hook Cleave: reaches past the target and yanks back toward the reaver.
        const hook = up(c.t, 0, c.dir * 6);
        fx(c, 'hook', 0xe8304a, 0.34, (p) => {
          const pull = inCubic(Math.max(0, p - 0.45) / 0.55);
          return { at: { x: hook.x - c.dir * pull * 60, y: hook.y }, w: 120 * c.k * c.dir, h: 120 * c.k, rot: c.dir * (-1.2 + 2.1 * outCubic(Math.min(1, p * 2))) };
        });
        beam(c, c.s, c.t, 0x8f0f22, 12, 0.3, 0.08, false);
        if (!c.dodged) spray(c, c.t, 'drop', 0xd4162f, 6, { delay: 0.14, aim: true, size: 20 });
        return 0.13;
      }
      // Vanguard Cleave: one broad steel arc from overhead to the ground.
      swing(c, near, 0x9cc4ff, 180 * c.k, -2.1, 1.1);
      if (!c.dodged) {
        spray(c, c.t, 'shard', 0xfff1c4, 6, { delay: 0.1, aim: true, size: 24, gravity: 100, lift: 0 });
        strike(c, c.t, 0xffd466, 0.1);
      }
      return 0.1;
    },
  },

  // Vanguard Armor Break; Runesmith Hammer Swing / Tempering Blow.
  heavy_slash: {
    hit: (c) => {
      if (c.cls === 'runesmith') {
        const big = c.heavy ? 1.35 : 1;
        const pivot = up(c.tf, 30, -c.dir * 75);
        fx(c, 'hammer', 0xffc27a, 0.36, (p) => {
          // wind up, then accelerate down
          const a = p < 0.3 ? -0.5 - 0.7 * outCubic(p / 0.3) : -1.2 + 2.8 * inCubic(Math.min(1, (p - 0.3) / 0.3));
          const r = 85;
          return { at: { x: pivot.x + c.dir * Math.sin(a) * r, y: pivot.y - Math.cos(a) * r }, w: 105 * big * c.k * c.dir, h: 105 * big * c.k, rot: c.dir * a, a: env(p, 0.1, 0.25) };
        });
        const land = 0.21;
        if (!c.dodged) {
          ring(c, c.tf, 0xffa23d, 30, 210 * big * c.k, 0.34, land);
          spray(c, up(c.tf, 14), 'star', 0xffb347, c.heavy ? 10 : 6, { delay: land, speed: 230, lift: 190, size: 22 });
          if (c.heavy) spray(c, up(c.tf, 30), 'smoke', 0xff6a1f, 5, { delay: land, speed: 70, lift: 90, gravity: -40, size: 60, ttl: 0.55, add: true });
          strike(c, up(c.tf, 40), 0xffa23d, land);
        }
        return land;
      }
      // Armor Break: thick diagonal cut through the chest, plates flying off.
      swing(c, up(c.t, 6, -c.dir * 45), 0x7f8fb8, 190 * c.k, -2.3, 0.7, { dur: 0.3, flat: 0.7 });
      if (!c.dodged) {
        const land = 0.12;
        beam(c, up(c.t, 60, -c.dir * 55), up(c.t, -45, c.dir * 55), 0xffffff, 18, 0.3, land, false);
        fx(c, 'shield', 0x9aa6c4, 0.42, (p) => ({ at: up(c.t, p * 20, -18 - 46 * outCubic(p)), w: 62 * c.k, h: 62 * c.k, rot: -p * 1.8, a: env(p, 0.05, 0.6) }), { delay: land });
        spray(c, c.t, 'shard', 0xbcc7e0, 8, { delay: land, size: 24, speed: 220, gravity: 620 });
        strike(c, c.t, 0xbfd0ff, land);
      }
      return 0.12;
    },
  },

  // Vanguard Shield Slam, Templar Light's Judgment, Trailwarden Deadeye Bolt, Runesmith Plate Splitter.
  shock: {
    hit: (c) => {
      if (c.cls === 'trailwarden') {
        // Deadeye: aim line, then a long bolt that punches through.
        beam(c, c.s, c.t, 0xff5a3d, 6, 0.14);
        const past = { x: c.t.x + c.dir * (c.dodged ? 180 : 90), y: c.t.y };
        fly(c, c.s, past, 'streak', 0xf4ffc2, { delay: 0.08, dur: 0.13, size: 40, aspect: 4.5, trail: 0x9fc24a, trailSize: 30 });
        if (!c.dodged) {
          for (let i = 0; i < 3; i++) {
            const at = mix(c.s, c.t, 0.35 + i * 0.28);
            fx(c, 'ring', 0xdfff7a, 0.26, (p) => ({ at, w: 18 + 26 * p, h: 40 + 70 * p }), { delay: 0.1 + i * 0.025 });
          }
          spray(c, c.t, 'shard', 0xeaff9a, 7, { delay: 0.18, aim: true, speed: 330, gravity: 0, lift: 0, size: 26, ttl: 0.25 });
          strike(c, c.t, 0xdfff7a, 0.18);
        }
        return 0.18;
      }
      if (c.cls === 'templar') {
        // Light's Judgment: a gavel of light drops; stun stars circle the head.
        const land = drop(c, up(c.t, 30), 'hammer', 0xffe27a, 130 * c.k, 190);
        if (!c.dodged) {
          beam(c, up(c.tf, 330), c.tf, 0xffd24d, 56, 0.34, land);
          ring(c, c.tf, 0xffe27a, 40, 190 * c.k, 0.35, land);
          for (let i = 0; i < 4; i++) {
            fx(c, 'star', 0xfff0a0, 0.65, (p) => {
              const a = (TAU * i) / 4 + p * 7;
              return { at: up(c.tf, 128 - Math.sin(a) * 9, Math.cos(a) * 36), w: 26 };
            }, { delay: land });
          }
          strike(c, c.t, 0xffe27a, land);
        }
        return land;
      }
      if (c.cls === 'runesmith') {
        // Plate Splitter: a crack races along the ground and bursts under the target.
        const n = 8;
        for (let i = 1; i <= n; i++) {
          const at = up(mix(c.sf, c.tf, i / n), 4 + (i % 2) * 14);
          fx(c, 'thorn', 0xffa04a, 0.34, (p) => ({ at, w: 34, h: 26 + 36 * outBack(Math.min(1, p * 2.5)), rot: (i % 2 ? 0.5 : -0.5) }), { delay: i * 0.017 });
        }
        const land = n * 0.017;
        if (!c.dodged) {
          spray(c, up(c.tf, 25), 'shard', 0xc9a27a, 8, { delay: land, lift: 260, gravity: 700, size: 28 });
          ring(c, c.tf, 0xffa04a, 30, 160 * c.k, 0.3, land);
          strike(c, c.t, 0xffa04a, land);
        }
        return land;
      }
      // Shield Slam: the shield itself charges across, then rings of taunt.
      const land = fly(c, c.s, up(c.t, 0, -c.dir * 20), 'shield', 0xd9e6ff, { dur: 0.16, size: 92 * c.k, spin: c.dir * 0.001, trail: 0x6fa8ff, trailSize: 55 });
      if (!c.dodged) {
        for (let i = 0; i < 3; i++) ring(c, c.t, 0x8fc0ff, 40, (150 + i * 55) * c.k, 0.32, land + i * 0.07, 0.9);
        fx(c, 'shield', 0xd9e6ff, 0.3, (p) => ({ at: up(c.t, 0, -c.dir * 20), w: (92 + 50 * outCubic(p)) * c.k, a: 1 - p }), { delay: land });
        fx(c, 'rune2', 0xff6a3d, 0.5, (p) => ({ at: up(c.tf, 95 + 10 * outCubic(p), c.dir * 55), w: 40 * outBack(Math.min(1, p * 3)), rot: Math.PI }), { delay: land });
        spray(c, c.t, 'star', 0xffd466, 5, { delay: land, size: 24, lift: 100 });
      }
      return land;
    },
  },

  // Vanguard Battle Focus (buff) and Templar Oath of Iron (damage + taunt).
  gold_aura: {
    hit: (c) => {
      if (c.self) {
        ring(c, c.sf, 0xffc93d, 190, 60, 0.35);
        for (let i = 0; i < 3; i++) {
          fx(c, 'chevron', 0xffd466, 0.55, (p) => ({ at: up(c.at(), 30 + 130 * outCubic(p)), w: 74 - i * 10, a: env(p, 0.15, 0.4) }), { delay: 0.1 + i * 0.13 });
        }
        for (const side of [-1, 1]) {
          fx(c, 'blade', 0xffe9a0, 0.6, (p) => ({ at: up(c.at(), 70 + 40 * outCubic(p), side * 52), w: 70, rot: Math.PI + side * 0.25, a: env(p, 0.2, 0.3) }), { delay: 0.18 });
        }
        glow(c, up(c.sf, CHEST), 0xffb52e, 170, 0.45, 0.25);
        return 0;
      }
      // Oath of Iron: a band of iron links clamps around the target.
      swing(c, up(c.sf, CHEST, c.dir * 30), 0xffc93d, 130, -1.6, 0.9, { dur: 0.22 });
      const land = 0.14;
      if (!c.dodged) {
        const n = 8;
        for (let i = 0; i < n; i++) {
          fx(c, 'link', i % 2 ? 0xc9a24a : 0xffdf8a, 0.62, (p) => {
            const a = (TAU * i) / n + p * 2.2;
            const r = 120 - 70 * outBack(Math.min(1, p * 2.6));
            return { at: up(c.t, -Math.sin(a) * r * 0.42, Math.cos(a) * r), w: 38 * c.k, h: 30 * c.k, rot: a + Math.PI / 2, a: env(p, 0.1, 0.25) };
          }, { delay: land - 0.08 });
        }
        drop(c, up(c.t, 0, c.dir * 55), 'shield', 0xffd466, 56, 60, land, 0.14);
        strike(c, c.t, 0xffc93d, land);
      }
      return land;
    },
  },

  // Vanguard Bulwark Cleave, Shadowblade Heartseeker, Bloodreaver Sanguine Drain.
  crimson_cleave: {
    hit: (c) => {
      if (c.cls === 'shadowblade') {
        // Heartseeker: a dagger lunge straight to the heart.
        const land = fly(c, c.s, c.t, 'blade', 0xff6a8a, { nose: -Math.PI / 2, size: 92, dur: 0.14, trail: 0x7b2ad6, trailSize: 40 });
        beam(c, c.s, { x: c.t.x + c.dir * 70, y: c.t.y }, 0xff2f55, 12, 0.3, 0.04, false);
        if (!c.dodged) {
          fx(c, 'star', 0xff2f55, 0.34, (p) => ({ at: c.t, w: (40 + 130 * outBack(Math.min(1, p * 2))) * c.k, h: 60 * c.k, rot: 0 }), { delay: land });
          spray(c, c.t, 'drop', 0xd4162f, 5, { delay: land, aim: true });
          strike(c, c.t, 0xff2f55, land);
        }
        return land;
      }
      if (c.cls === 'bloodreaver') {
        // Sanguine Drain: a gouge, then the blood streams back into the reaver.
        swing(c, up(c.t, 0, -c.dir * 40), 0xc80f2c, 150 * c.k, 1.5, -1.2, { dur: 0.24, flat: 0.8 });
        const land = 0.11;
        if (!c.dodged) {
          for (let i = 0; i < 8; i++) {
            fly(c, c.t, c.s, 'drop', 0xff2f48, { delay: land + i * 0.04, dur: 0.24, arc: rnd(-55, 85), size: 30, nose: -Math.PI / 2, trail: 0xa00c22, trailSize: 22 });
          }
          glow(c, c.s, 0xff2f48, 130, 0.3, land + 0.42);
          strike(c, c.t, 0xff2f48, land);
        }
        return land;
      }
      // Bulwark Cleave: a tall crescent wave ploughs from the Vanguard into the enemy, then a bulwark rises.
      const start = up(c.sf, CHEST, c.dir * 20);
      swing(c, start, 0xe0293f, 210, -2.0, 1.2, { dur: 0.24 });
      const land = 0.2;
      fx(c, 'arc', 0xff3d52, 0.2, (p) => ({ at: mix(start, up(c.t, 0, -c.dir * 30), inCubic(p)), w: (110 + 90 * p) * c.dir * c.k, h: (170 + 80 * p) * c.k, a: Math.min(1, p * 5) }), { delay: 0.04 });
      fx(c, 'arc', 0xffc24d, 0.2, (p) => ({ at: mix(start, up(c.t, 0, -c.dir * 62), inCubic(p)), w: (90 + 70 * p) * c.dir, h: 130 + 60 * p, a: 0.85 * Math.min(1, p * 5) }), { delay: 0.05 });
      if (!c.dodged) {
        spray(c, c.tf, 'thorn', 0xc9465a, 7, { delay: 0.24, lift: 200, aim: true, size: 30 });
        strike(c, c.t, 0xff3d52, 0.24);
      }
      for (let i = -1; i <= 1; i++) {
        fx(c, 'shield', 0xffcf5a, 0.55, (p) => ({ at: up(c.sf, 55 * outBack(Math.min(1, p * 2.5)), i * 42 + c.dir * 12), w: i ? 44 : 58, a: env(p, 0.15, 0.35) * 0.9 }), { delay: land });
      }
      return 0.24;
    },
  },

  // Arcanist Arcane Bolt, Soulbinder Soul Lash, Trailwarden Flint Shot, Starcaller Glimmer Dart.
  arcane_bolt: {
    hit: (c) => {
      if (c.cls === 'soulbinder') {
        // Soul Lash: a chain of soul beads cracking like a whip.
        const n = 14;
        for (let i = 1; i <= n; i++) {
          const u = i / n;
          fx(c, i === n ? 'drop' : 'dot', i % 2 ? 0x6dffc4 : 0xb04dff, 0.34, (p) => {
            const reach = outCubic(Math.min(1, p / 0.45));
            const wave = Math.sin(u * 7 - p * 16) * 46 * (1 - reach * 0.85) * u;
            const at = mix(c.s, c.t, u * reach);
            return { at: { x: at.x, y: at.y + wave }, w: i === n ? 46 : 26 - u * 12, rot: c.dir * 1.6 };
          });
        }
        if (!c.dodged) {
          spray(c, c.t, 'smoke', 0x8a3ddb, 5, { delay: 0.15, speed: 90, gravity: -120, lift: 20, size: 46, add: true });
          strike(c, c.t, 0xb04dff, 0.15);
        }
        return 0.15;
      }
      if (c.cls === 'trailwarden') {
        // Flint Shot: a tumbling stone on a high arc, dust on impact.
        const land = fly(c, c.s, c.t, 'hex', 0xb9a48a, { dur: 0.19, arc: 62, size: 46, spin: c.dir * 12, trail: 0xd8c29a, trailTex: 'smoke', trailSize: 24 });
        if (!c.dodged) {
          spray(c, c.t, 'shard', 0xd8c29a, 5, { delay: land, size: 20 });
          spray(c, c.t, 'smoke', 0x9c8466, 4, { delay: land, speed: 80, gravity: 0, size: 56 });
          strike(c, c.t, 0xffd29a, land);
        }
        return land;
      }
      if (c.cls === 'starcaller') {
        // Glimmer Dart: a quick spinning star shedding smaller stars.
        const land = fly(c, c.s, c.t, 'star', 0xe4dcff, { dur: 0.16, size: 50, spin: 14, trail: 0xa9c8ff, trailTex: 'star', trailSize: 24 });
        if (!c.dodged) {
          fx(c, 'star', 0xc9b8ff, 0.32, (p) => ({ at: c.t, w: (50 + 90 * outBack(p)) * c.k, rot: Math.PI / 4 }), { delay: land });
          strike(c, c.t, 0xc9b8ff, land);
        }
        return land;
      }
      // Arcane Bolt: a crystal with two runes of light corkscrewing around it.
      const land = fly(c, c.s, c.t, 'hex', 0x66eaff, { dur: 0.19, size: 36 * c.k, spin: c.dir * 8, trail: 0x3a7bff, trailSize: 40 });
      for (const phase of [0, Math.PI]) {
        fx(c, 'rune1', 0xbff6ff, 0.19, (p) => {
          const at = mix(c.s, c.t, p);
          return { at: { x: at.x, y: at.y + Math.sin(p * 14 + phase) * 30 }, w: 26, rot: p * 9, a: 1 };
        });
      }
      if (!c.dodged) {
        ring(c, c.t, 0x66eaff, 30, 130 * c.k, 0.3, land, 1);
        spray(c, c.t, 'shard', 0x8ff0ff, 6, { delay: land, aim: true, gravity: 0, lift: 0, size: 24 });
        strike(c, c.t, 0x66eaff, land);
      }
      return land;
    },
  },

  // Arcanist Pyroclasm: a lobbed fireball and a column of flame tongues.
  fireball: {
    hit: (c) => {
      glow(c, c.s, 0xff7a33, 90, 0.16);
      const land = fly(c, c.s, c.t, 'drop', 0xff8a33, { dur: 0.2, arc: 54, size: 62 * c.k, nose: -Math.PI / 2, trail: 0xff4a1a, trailSize: 58 });
      fly(c, c.s, c.t, 'dot', 0xfff0a0, { dur: 0.2, arc: 54, size: 22, add: true });
      if (!c.dodged) {
        for (let i = 0; i < 7; i++) {
          const dx = (i - 3) * 19;
          const h = (130 - Math.abs(i - 3) * 24) * c.k;
          fx(c, 'drop', i % 2 ? 0xffc23d : 0xff5a1f, 0.46, (p) => ({
            at: up(c.tf, 20 + h * 0.75 * outCubic(p), dx + Math.sin(p * 9 + i) * 8),
            w: 40 * (1 - p * 0.5),
            h: h * 0.7 * (1 - p * 0.4),
            a: env(p, 0.1, 0.5),
          }), { delay: land + Math.abs(i - 3) * 0.02 });
        }
        ring(c, c.tf, 0xff7a33, 40, 180 * c.k, 0.34, land);
        spray(c, c.t, 'smoke', 0x3a2430, 5, { delay: land + 0.14, speed: 60, gravity: -150, size: 60, ttl: 0.5 });
        strike(c, c.t, 0xff7a33, land);
      }
      return land;
    },
  },

  // Arcanist Frostbite: three icicles converge, crystals grow from the floor and shatter.
  ice_shard: {
    hit: (c) => {
      let land = 0;
      for (let i = 0; i < 3; i++) {
        const from = up(c.s, (i - 1) * -10 + 30, -c.dir * 10);
        land = fly(c, from, up(c.t, (i - 1) * 16), 'shard', 0xbdf0ff, { delay: i * 0.025, dur: 0.15, arc: (1 - i) * 65, size: 56, aspect: 0.6, nose: Math.PI / 2, trail: 0x4fb8ff, trailSize: 26 });
      }
      if (!c.dodged) {
        for (let i = 0; i < 5; i++) {
          const dx = (i - 2) * 30;
          const h = (112 - Math.abs(i - 2) * 26) * c.k;
          fx(c, 'shard', i % 2 ? 0xe4faff : 0x8fdcff, 0.5, (p) => {
            const g = outBack(Math.min(1, p * 3));
            return { at: up(c.tf, (h * g) / 2 - 6, dx), w: 46, h: h * g, rot: (i - 2) * 0.16, a: env(p, 0.05, 0.2) };
          }, { delay: land });
        }
        spray(c, up(c.tf, 50), 'hex', 0xcdf4ff, 9, { delay: land + 0.4, size: 18, speed: 190 });
        ring(c, c.tf, 0x9fe8ff, 60, 170, 0.5, land);
        strike(c, c.t, 0x9fe8ff, land);
      }
      return land;
    },
  },

  // Arcanist Nova Detonation, Soulbinder Reaper's Command, Trailwarden Warden's Volley (all multi-target capable).
  explosion: {
    cast: (c) => {
      const color = c.cls === 'soulbinder' ? 0x6dffc4 : c.cls === 'trailwarden' ? 0xc8e06a : 0xff52a8;
      ring(c, c.sf, color, 180, 40, 0.24);
      glow(c, c.s, color, 120, 0.26);
      if (c.cls === 'trailwarden') spray(c, up(c.sf, 110), 'arrow', 0xe8f59a, 6, { speed: 60, lift: 520, gravity: 0, aim: true, size: 40, ttl: 0.25 });
    },
    hit: (c) => {
      if (c.cls === 'soulbinder') {
        // A spectral scythe reaps across the target; souls drift up.
        const pivot = up(c.tf, 90);
        fx(c, 'scythe', 0x8fffd0, 0.44, (p) => {
          const a = -1.9 + 3.5 * inOut(Math.min(1, p * 1.4));
          return { at: { x: pivot.x + c.dir * Math.sin(a) * 45, y: pivot.y - Math.cos(a) * 45 }, w: 190 * c.k * c.dir, h: 190 * c.k, rot: c.dir * a, a: env(p, 0.15, 0.3) };
        });
        const land = 0.17;
        if (!c.dodged) {
          swing(c, up(c.tf, 70), 0x8a3ddb, 210, -1.8, 1.6, { delay: 0.05, dur: 0.3, flat: 0.45 });
          for (let i = 0; i < 4; i++) {
            fx(c, 'drop', 0xb9ffe2, 0.55, (p) => ({ at: up(c.tf, 50 + 140 * outCubic(p), (i - 1.5) * 26 + Math.sin(p * 8 + i) * 12), w: 24, h: 40, a: env(p, 0.2, 0.5) * 0.85 }), { delay: land + i * 0.05 });
          }
          strike(c, c.t, 0x6dffc4, land);
        }
        return land;
      }
      if (c.cls === 'trailwarden') {
        // A volley of arrows rains in from the caster's side and sticks in the ground.
        for (let i = 0; i < 9; i++) {
          const end = up(c.tf, rnd(0, 70), (i - 4) * 18 + rnd(-6, 6));
          const delay = 0.04 + i * 0.022;
          const from = up(end, 280, -c.dir * 130);
          fly(c, from, end, 'arrow', 0xdcef8a, { delay, dur: 0.14, size: 68, nose: -Math.PI / 2 });
          if (!c.dodged) {
            fx(c, 'arrow', 0xdcef8a, 0.34, (p) => ({ at: end, w: 68, rot: Math.atan2(280, c.dir * 130) - Math.PI / 2, a: 1 - inCubic(p) }), { delay: delay + 0.14 });
            spray(c, end, 'smoke', 0xb09a70, 2, { delay: delay + 0.14, speed: 50, gravity: 0, size: 36, ttl: 0.35 });
          }
        }
        if (!c.dodged) strike(c, c.t, 0xc8e06a, 0.18);
        return 0.18;
      }
      // Nova Detonation: a core implodes, then a shell of crystal rays blows out.
      fx(c, 'hex', 0xffb0dc, 0.18, (p) => ({ at: c.t, w: 130 - 100 * inCubic(p), rot: p * 5 }));
      ring(c, c.t, 0xff52a8, 210, 30, 0.18, 0, 1);
      const land = 0.17;
      if (!c.dodged) {
        ring(c, c.t, 0xff52a8, 20, 230 * c.k, 0.36, land, 1);
        ring(c, c.tf, 0x9d7bff, 40, 260, 0.42, land);
        for (let i = 0; i < 10; i++) {
          const a = (TAU * i) / 10;
          fx(c, 'shard', i % 2 ? 0xff9ace : 0xb59bff, 0.34, (p) => {
            const r = 25 + 105 * outCubic(p) * c.k;
            return { at: { x: c.t.x + Math.cos(a) * r, y: c.t.y + Math.sin(a) * r }, w: 24, h: 74 * (1 - p * 0.5), rot: a + Math.PI / 2, a: env(p, 0.05, 0.5) };
          }, { delay: land });
        }
        strike(c, c.t, 0xff52a8, land);
      }
      return land;
    },
  },

  // Arcanist Aether Barrier (buff) and Soulbinder Drain Essence (damage + self heal).
  arcane_shield: {
    hit: (c) => {
      if (c.self) {
        // Hex plates fly in and lock into a dome.
        const cells: [number, number][] = [[0, 150], [-38, 128], [38, 128], [-54, 88], [0, 100], [54, 88], [-48, 44], [0, 52], [48, 44]];
        cells.forEach(([dx, h], i) => {
          fx(c, 'hex', i % 2 ? 0x8f7bff : 0x66eaff, 0.8, (p) => {
            const f = c.at();
            const q = outBack(Math.min(1, p * 3));
            const out = 1 + (1 - q) * 0.6;
            return { at: { x: f.x + dx * out, y: f.y - 90 - (h - 90) * out }, w: 46, rot: (1 - q) * 3, a: env(p, 0.15, 0.3) * 0.62 };
          }, { delay: i * 0.028 });
        });
        fx(c, 'ring', 0xbff6ff, 0.5, (p) => ({ at: up(c.at(), 92), w: 160 + 10 * p, h: 210, a: env(p, 0.2, 0.5) }), { delay: 0.3 });
        return 0;
      }
      // Drain Essence: the target is clutched and its essence is siphoned back.
      beam(c, c.t, c.s, 0x6a1fb0, 22, 0.55, 0.05, false);
      for (let i = 0; i < 10; i++) {
        if (c.dodged) break;
        fly(c, c.t, c.s, i % 2 ? 'dot' : 'drop', i % 2 ? 0x6dffc4 : 0xc36bff, { delay: 0.08 + i * 0.038, dur: 0.26, arc: (i % 2 ? 1 : -1) * rnd(20, 48), size: 26, nose: -Math.PI / 2 });
      }
      if (!c.dodged) {
        ring(c, c.t, 0xc36bff, 180 * c.k, 40, 0.3);
        glow(c, c.s, 0x6dffc4, 140, 0.35, 0.34);
        strike(c, c.t, 0xc36bff, 0.1);
      }
      return 0.1;
    },
  },

  // Shadowblade Nightshade / Eviscerate, Soulbinder Withering Curse, Trailwarden Bramble Snare.
  venom: {
    hit: (c) => {
      if (c.cls === 'soulbinder') {
        // Withering Curse: a sigil presses down from above, rot drips and the ring closes in.
        const head = up(c.tf, 140);
        fx(c, 'rune3', 0xb04dff, 0.7, (p) => ({ at: up(head, -46 * inOut(p)), w: 66 * outBack(Math.min(1, p * 3)) * c.k, rot: Math.PI / 2, a: env(p, 0.1, 0.25) }));
        fx(c, 'ring', 0x7a2fb8, 0.7, (p) => ({ at: up(c.tf, 150 - 140 * inOut(p)), w: 140 - 40 * p, h: 44 - 12 * p, a: env(p, 0.15, 0.25) }));
        if (!c.dodged) {
          for (let i = 0; i < 6; i++) {
            fx(c, 'drop', i % 2 ? 0x7a2fb8 : 0x4a8f5a, 0.4, (p) => ({ at: up(c.tf, 140 - 120 * inCubic(p), (i - 2.5) * 20), w: 18, h: 30 + 16 * p }), { delay: 0.1 + i * 0.06 });
          }
          strike(c, c.t, 0xb04dff, 0.14);
        }
        return 0.14;
      }
      if (c.cls === 'trailwarden') {
        // Bramble Snare: a seed flies to the feet, thorned vines erupt and close.
        const land = fly(c, c.s, c.tf, 'dot', 0x9fc24a, { dur: 0.16, arc: 70, size: 24, trail: 0x6b8f2a, trailTex: 'thorn' });
        if (!c.dodged) {
          for (let i = 0; i < 8; i++) {
            const dx = (i - 3.5) * 22;
            const h = 70 + (i % 3) * 24;
            fx(c, 'thorn', i % 2 ? 0x86b53a : 0x5f8a2c, 0.62, (p) => {
              const g = outBack(Math.min(1, p * 3.2));
              const close = inOut(Math.min(1, Math.max(0, p - 0.2) * 2.5));
              return { at: up(c.tf, (h * g) / 2 - 8, dx * (1 - close * 0.4)), w: 44 * (dx < 0 ? 1 : -1), h: h * g, rot: -dx * 0.011 * close, a: env(p, 0.05, 0.2) };
            }, { delay: land + Math.abs(i - 3.5) * 0.015 });
          }
          ring(c, c.tf, 0x86b53a, 210, 110, 0.4, land);
          spray(c, up(c.tf, 40), 'drop', 0xb6e05a, 5, { delay: land, size: 16 });
          strike(c, up(c.tf, 30), 0x9fc24a, land);
        }
        return land;
      }
      if (c.heavy) {
        // Eviscerate: a blade rips upward through the body, two gashes open and venom bursts out.
        const land = 0.13;
        swing(c, up(c.t, 0, -c.dir * 40), 0x9d5cff, 170 * c.k, 2.2, -1.5, { dur: 0.24, flat: 0.75 });
        fx(c, 'blade', 0xe6dcff, 0.2, (p) => ({ at: up(c.t, -70 + 150 * outCubic(p), c.dir * (-30 + 60 * p)), w: 110 * c.k, rot: c.dir * 0.4 }), { delay: 0.04 });
        if (!c.dodged) {
          beam(c, up(c.t, -55, -c.dir * 45), up(c.t, 60, c.dir * 45), 0x7cff6b, 30 * c.k, 0.36, land, false);
          beam(c, up(c.t, 55, -c.dir * 35), up(c.t, -35, c.dir * 35), 0xff3d62, 18 * c.k, 0.32, land + 0.05, false);
          spray(c, c.t, 'drop', 0x6fe05a, 12, { delay: land + 0.05, aim: true, speed: 300, gravity: 620, size: 26 });
          strike(c, c.t, 0x7cff6b, land);
        }
        return land;
      }
      // Nightshade: two fangs snap shut and leave toxic bubbles.
      const size = 74 * c.k;
      for (const side of [-1, 1]) {
        fx(c, 'fang', 0x7cff6b, 0.3, (p) => {
          const bite = inCubic(Math.min(1, p * 2.2));
          return { at: up(c.t, -side * (60 * (1 - bite) + 26), 0), w: size, h: size * -side };
        });
      }
      const land = 0.13;
      if (!c.dodged) {
        for (let i = 0; i < 7; i++) {
          fx(c, 'ring', 0x7cff6b, 0.5, (p) => ({ at: up(c.t, -30 + 90 * p + i * 6, (i - 3) * 15 + Math.sin(p * 10 + i) * 6), w: 12 + (i % 3) * 8 + 10 * p, a: env(p, 0.1, 0.3) }), { delay: land + i * 0.035 });
        }
        strike(c, c.t, 0x7cff6b, land);
      }
      return land;
    },
  },

  // Shadowblade Shadow Veil and Soulbinder Blood Pact (both self buffs).
  shadow_step: {
    hit: (c) => {
      if (c.cls === 'soulbinder') {
        // A pact circle is drawn underfoot; blood rises out of it into the chest.
        for (const [w, turn] of [[170, 1], [110, -1]] as const) {
          fx(c, 'sun', 0x8a1fb0, 0.85, (p) => ({ at: c.at(), w: w * outBack(Math.min(1, p * 3)), h: w * 0.34, rot: turn * 0.06 * Math.sin(p * 8), a: env(p, 0.1, 0.3) * 0.8 }), { ground: true });
        }
        for (let i = 0; i < 8; i++) {
          fx(c, 'drop', 0xe0245a, 0.5, (p) => {
            const f = c.at();
            const a = (TAU * i) / 8;
            const e = inOut(p);
            return { at: { x: f.x + Math.cos(a) * 75 * (1 - e), y: f.y + Math.sin(a) * 24 * (1 - e) - CHEST * e }, w: 22, h: 32 };
          }, { delay: 0.1 + i * 0.035 });
        }
        fx(c, 'rune2', 0xff4a7a, 0.55, (p) => ({ at: up(c.at(), CHEST + 4), w: 40 + 50 * outCubic(p), a: env(p, 0.15, 0.5) }), { delay: 0.45 });
        return 0;
      }
      // Shadow Veil: dark afterimages peel off backwards inside a smoke swirl.
      for (let i = 0; i < 4; i++) {
        fx(c, 'drop', 0x3b2470, 0.45, (p) => ({ at: up(c.at(), 66, -c.dir * (18 + i * 28) * outCubic(p)), w: 64 - i * 8, h: 150 - i * 14, a: env(p, 0.1, 0.5) * (0.55 - i * 0.1) }), { delay: i * 0.05 });
      }
      orbit(c, 'smoke', 0x2a1850, 7, { radius: 52, from: 10, to: 110, turns: 0.9, size: 66, ttl: 0.8 });
      orbit(c, 'shard', 0x4fd8c9, 3, { radius: 62, from: 40, to: 130, turns: 1.6, size: 30, ttl: 0.7, delay: 0.08 });
      return 0;
    },
  },

  // Luminar Radiant Ray: an instant lance of light.
  holy_bolt: {
    hit: (c) => {
      const origin = up(c.sf, 150, c.dir * 20);
      fx(c, 'sun', 0xffe9a8, 0.34, (p) => ({ at: origin, w: 56 * outBack(Math.min(1, p * 3)), rot: p * 2 }));
      const end = c.dodged ? up(c.t, 0, c.dir * 90) : c.t;
      beam(c, origin, end, 0xffd86a, 46 * c.k, 0.34, 0.06);
      beam(c, origin, end, 0xffffff, 16, 0.3, 0.06);
      if (!c.dodged) {
        for (let i = 1; i < 5; i++) {
          const at = mix(origin, c.t, i / 5);
          fx(c, 'star', 0xfff6cf, 0.3, (p) => ({ at: up(at, p * 18), w: 24, rot: p * 3 }), { delay: 0.08 + i * 0.02 });
        }
        fx(c, 'ring', 0xffe9a8, 0.36, (p) => ({ at: c.t, w: 40 + 90 * outCubic(p), a: 1 - p }), { delay: 0.14 });
        strike(c, c.t, 0xffe9a8, 0.14);
      }
      return 0.13;
    },
  },

  // Luminar Radiant Link: a chain of light runs out to the foe and locks around it.
  holy_link: {
    hit: (c) => {
      const from = up(c.s, 0, c.dir * 20);
      const end = c.dodged ? up(c.t, 0, c.dir * 90) : c.t;
      const rot = Math.atan2(end.y - from.y, end.x - from.x);
      const n = 9;
      for (let i = 1; i <= n; i++) {
        const at = mix(from, end, i / n);
        fx(c, 'link', i % 2 ? 0xffd86a : 0xfff6cf, 0.45, (p) => ({ at, w: 40 * outBack(Math.min(1, p * 4)), h: 28, rot, a: env(p, 0.05, 0.35) }), { delay: (i / n) * 0.11 });
      }
      beam(c, from, end, 0xffd86a, 10, 0.45, 0.05);
      if (!c.dodged) {
        ring(c, c.t, 0xffe9a8, 190 * c.k, 70, 0.34, 0.13, 0.5);
        ring(c, c.t, 0xffd86a, 170 * c.k, 60, 0.34, 0.18, 0.9);
        strike(c, c.t, 0xffe9a8, 0.13);
      }
      return 0.13;
    },
  },

  // Luminar Mending Light and the health potion (any class).
  holy_heal: {
    hit: (c) => {
      if (!c.self) fly(c, up(c.sf, 140), up(c.tf, 110), 'glow', 0x5cffa1, { dur: 0.24, arc: 90, size: 46, trail: 0x8cffc0, trailSize: 30, add: true });
      const delay = c.self ? 0 : 0.22;
      ring(c, c.at(), 0x5cffa1, 50, 140, 0.5, delay);
      for (let i = 0; i < 7; i++) {
        fx(c, i % 3 === 0 ? 'drop' : 'plus', i % 2 ? 0x5cffa1 : 0xd8ffe8, 0.75, (p) => {
          const f = c.at();
          const a = i * 2.4 + p * 3;
          return { at: { x: f.x + Math.cos(a) * 42, y: f.y - 20 - 140 * p - (i % 3) * 14 }, w: 18 + (i % 3) * 5, rot: i % 3 === 0 ? Math.sin(a) : 0, a: env(p, 0.2, 0.4) };
        }, { delay: delay + i * 0.045 });
      }
      fx(c, 'glow', 0x3dff8c, 0.6, (p) => ({ at: up(c.at(), CHEST), w: 110, h: 180, a: env(p, 0.3, 0.5) * 0.8 }), { add: true, delay });
      return delay;
    },
  },

  // Luminar Pulse of Life (heartbeat outward) and Starcaller Gravity Pulse (crush inward).
  holy_pulse: {
    hit: (c) => {
      if (c.cls === 'starcaller') {
        for (let i = 0; i < 3; i++) ring(c, c.t, i % 2 ? 0x7fd0ff : 0xa98cff, 240 - i * 30, 24, 0.3, i * 0.07, 0.8);
        for (let i = 0; i < 12; i++) {
          const a = (TAU * i) / 12;
          fx(c, 'star', 0xd7ccff, 0.32, (p) => {
            const r = 125 * (1 - inCubic(p));
            return { at: { x: c.t.x + Math.cos(a + p * 2.5) * r, y: c.t.y + Math.sin(a + p * 2.5) * r * 0.8 }, w: 20 };
          }, { delay: (i % 4) * 0.02 });
        }
        fx(c, 'dot', 0x3a2470, 0.5, (p) => ({ at: c.t, w: 70 * outBack(Math.min(1, p * 2)) * (1 - inCubic(p)) * c.k }), { delay: 0.1 });
        if (!c.dodged) {
          ring(c, c.tf, 0xa98cff, 60, 200 * c.k, 0.35, 0.34);
          strike(c, c.t, 0xa98cff, 0.3);
        }
        return 0.3;
      }
      // Two heartbeats, then a heart of light weaving to the foe.
      ring(c, c.s, 0xff8fa8, 30, 130, 0.22, 0, 0.9);
      ring(c, c.s, 0xffd86a, 30, 170, 0.24, 0.08, 0.9);
      const land = fly(c, c.s, c.t, 'drop', 0xffb3c2, { delay: 0.06, dur: 0.18, weave: 34, size: 46 * c.k, nose: -Math.PI / 2, trail: 0xff5f86, trailSize: 36 });
      if (!c.dodged) {
        for (const [d, size] of [[0, 120], [0.1, 170]] as const) {
          fx(c, 'ring', 0xff8fa8, 0.3, (p) => ({ at: c.t, w: (40 + size * outCubic(p)) * c.k, a: 1 - p }), { delay: land + d });
        }
        spray(c, c.t, 'plus', 0xffd86a, 5, { delay: land, gravity: -60, size: 20 });
        strike(c, c.t, 0xff8fa8, land);
      }
      return land;
    },
  },

  // Luminar Sanctuary Nova, Templar Consecrate (area) and Solar Reckoning (single, heavy).
  holy_nova: {
    cast: (c) => {
      ring(c, c.sf, 0xffe066, 30, 220, 0.4);
      fx(c, c.cls === 'templar' ? 'blade' : 'sun', 0xffe066, 0.42, (p) => ({ at: up(c.sf, 185), w: 76 * outBack(Math.min(1, p * 3)), rot: c.cls === 'templar' ? 0 : p * 2 }));
    },
    hit: (c) => {
      if (c.cls === 'templar' && c.heavy) {
        // Solar Reckoning: a sun is pulled down on the target.
        const land = drop(c, c.t, 'sun', 0xffb52e, 140 * c.k, 250, 0.02, 0.24, -c.dir * 70);
        if (!c.dodged) {
          beam(c, up(c.tf, 340), c.tf, 0xffa21f, 90, 0.4, land);
          ring(c, c.tf, 0xffd24d, 50, 300 * c.k, 0.42, land);
          spray(c, c.t, 'shard', 0xffd86a, 10, { delay: land, aim: true, speed: 300, gravity: 200, size: 34 });
          strike(c, c.t, 0xffd24d, land);
        }
        return land;
      }
      const land = 0.14;
      if (c.cls === 'templar') {
        // Consecrate: a cross of holy ground bursts into standing flames.
        fx(c, 'sun', 0xffcf4d, 0.75, (p) => ({ at: c.tf, w: 210 * outBack(Math.min(1, p * 3)), h: 72 * outBack(Math.min(1, p * 3)), a: env(p, 0.05, 0.4) * 0.85 }), { ground: true });
        if (!c.dodged) {
          const spots: [number, number][] = [[-70, 0], [-35, -16], [0, 20], [35, -16], [70, 0]];
          spots.forEach(([dx, dy], i) => {
            fx(c, 'drop', i % 2 ? 0xfff0a0 : 0xffb52e, 0.55, (p) => {
              const h = 90 * outBack(Math.min(1, p * 2.5)) * (1 - p * 0.3);
              return { at: up(c.tf, h / 2 - dy, dx), w: 30 + Math.sin(p * 30 + i) * 5, h, a: env(p, 0.1, 0.4) };
            }, { delay: land + i * 0.025 });
          });
          strike(c, c.t, 0xffcf4d, land);
        }
        return land;
      }
      // Sanctuary Nova: petals of light unfold around the target and a halo lifts.
      for (let i = 0; i < 8; i++) {
        const a = (TAU * i) / 8;
        fx(c, 'drop', i % 2 ? 0xffe066 : 0xfff8d8, 0.55, (p) => {
          const r = 75 * outBack(Math.min(1, p * 2.2)) * c.k;
          return { at: { x: c.tf.x + Math.cos(a) * r, y: c.tf.y - 6 + Math.sin(a) * r * 0.36 }, w: 34, h: 66, rot: a - Math.PI / 2, a: env(p, 0.1, 0.4) };
        }, { delay: 0.04 });
      }
      if (!c.dodged) {
        ring(c, c.tf, 0xfff3b0, 60, 250, 0.5, land);
        fx(c, 'ring', 0xffe066, 0.55, (p) => ({ at: up(c.tf, 30 + 140 * outCubic(p)), w: 110 - 40 * p, h: 34 - 10 * p, a: env(p, 0.1, 0.4) }), { delay: land });
        beam(c, up(c.tf, 240), c.tf, 0xffe066, 44, 0.34, land);
        strike(c, c.t, 0xffe066, land);
      }
      return land;
    },
  },

  // Runesmith Rune Shield (buff) and Forgefire Maul.
  rune_burst: {
    hit: (c) => {
      if (c.self) {
        // Rune stones rise and circle like a ward.
        RUNES.forEach((r, i) => {
          for (const half of [0, 1]) {
            fx(c, r, half ? 0x6fe8d8 : 0xffb347, 1, (p) => {
              const f = c.at();
              const a = (TAU * (i * 2 + half)) / 6 + p * 4;
              return { at: { x: f.x + Math.cos(a) * 66, y: f.y - 30 - 60 * outBack(Math.min(1, p * 2.5)) + Math.sin(a) * 20 }, w: 54 * (0.85 + 0.15 * Math.sin(a)), a: env(p, 0.12, 0.25) };
            });
          }
        });
        fx(c, 'hex', 0xffb347, 0.9, (p) => ({ at: c.at(), w: 160 * outBack(Math.min(1, p * 3)), h: 56, rot: 0, a: env(p, 0.1, 0.3) * 0.7 }), { ground: true });
        return 0;
      }
      // Forgefire Maul: three rune-lit hammer blows, then the forge erupts.
      for (let i = 0; i < 3; i++) {
        const at = up(c.tf, 45, (i - 1) * 46);
        const land = drop(c, at, 'hammer', 0xffc27a, (i === 2 ? 135 : 90) * c.k, 140, i * 0.1, 0.13, (i - 1) * 40);
        if (!c.dodged) fx(c, RUNES[i]!, 0xff8a1f, 0.45, (p) => ({ at: up(at, 30 + 90 * outCubic(p)), w: 54 * outBack(Math.min(1, p * 3)) }), { delay: land });
      }
      const land = 0.33;
      if (!c.dodged) {
        ring(c, c.tf, 0xff7a1f, 40, 280 * c.k, 0.4, land);
        spray(c, up(c.tf, 20), 'dot', 0xffb347, 14, { delay: land, lift: 340, gravity: 800, speed: 170, size: 14 });
        spray(c, up(c.tf, 30), 'smoke', 0xff5a1f, 5, { delay: land, speed: 80, lift: 60, gravity: -80, size: 80, add: true });
        strike(c, up(c.tf, 50), 0xff8a1f, land);
      }
      return land;
    },
  },

  // Bloodreaver Open Vein, Red Frenzy (buff), Final Tithe.
  blood_burst: {
    hit: (c) => {
      if (c.self) {
        orbit(c, 'drop', 0xff2f48, 8, { radius: 48, from: 0, to: 150, turns: 1.4, size: 36, ttl: 0.85 });
        for (let i = 0; i < 2; i++) ring(c, c.sf, 0xd4162f, 40, 190, 0.35, i * 0.25);
        fx(c, 'glow', 0xc80f2c, 0.85, (p) => ({ at: up(c.at(), CHEST), w: 130 + 18 * Math.sin(p * 18), h: 190, a: env(p, 0.2, 0.4) * 0.6 }), { add: true });
        for (const side of [-1, 1]) {
          fx(c, 'chevron', 0xff3b52, 0.5, (p) => ({ at: up(c.at(), 70 + 60 * outCubic(p), side * 50), w: 34 }), { delay: 0.2 });
        }
        return 0;
      }
      if (c.heavy) {
        // Final Tithe: a blade of the reaver's own blood falls, spikes erupt, the tithe returns.
        const land = drop(c, up(c.t, 10), 'blade', 0xe0182f, 170 * c.k, 190, 0, 0.19);
        spray(c, c.s, 'drop', 0xa00c22, 5, { speed: 130, size: 18 });
        if (!c.dodged) {
          for (let i = 0; i < 6; i++) {
            const dx = (i - 2.5) * 30;
            fx(c, 'thorn', 0xc80f2c, 0.45, (p) => {
              const h = (90 - Math.abs(i - 2.5) * 18) * outBack(Math.min(1, p * 3.5));
              return { at: up(c.tf, h / 2 - 8, dx), w: 36, h, rot: dx * 0.006, a: env(p, 0.05, 0.3) };
            }, { delay: land });
          }
          ring(c, c.tf, 0xd4162f, 40, 230 * c.k, 0.36, land);
          strike(c, c.t, 0xff2f48, land);
        }
        return land;
      }
      // Open Vein: one long gash that keeps bleeding downward.
      const land = 0.08;
      beam(c, up(c.t, 48, -c.dir * 50), up(c.t, -34, c.dir * 50), 0xff2f48, 24 * c.k, 0.34, 0, false);
      if (!c.dodged) {
        for (let i = 0; i < 9; i++) {
          const x = (i - 4) * 11 * c.dir;
          fx(c, 'drop', i % 2 ? 0xe0182f : 0xa00c22, 0.42, (p) => ({ at: up(c.t, x * c.dir * -0.75 - 100 * inCubic(p), x), w: 17, h: 22 + 22 * p, a: env(p, 0.05, 0.3) }), { delay: land + (i % 4) * 0.045 });
        }
        fx(c, 'dot', 0xa00c22, 0.6, (p) => ({ at: c.tf, w: 110 * outCubic(p), h: 30 * outCubic(p), a: env(p, 0.1, 0.4) }), { ground: true, delay: 0.3 });
        strike(c, c.t, 0xff2f48, land);
      }
      return land;
    },
  },

  // Starcaller Comet Bolt, Call Lantern Star (buff), Falling Sky.
  star_burst: {
    hit: (c) => {
      if (c.self) {
        // A lantern star descends to the Starcaller's shoulder and lingers.
        const rest = (p: number): Pt => {
          const q = outCubic(Math.min(1, p * 2.2));
          return up(c.at(), 300 - 145 * q + Math.sin(p * 12) * 5 * q, -c.dir * 44 * q);
        };
        fx(c, 'glow', 0xffd98a, 1.2, (p) => ({ at: rest(p), w: 130, a: env(p, 0.15, 0.25) }), { add: true });
        fx(c, 'star', 0xfff0c0, 1.2, (p) => ({ at: rest(p), w: 62, rot: Math.sin(p * 6) * 0.3, a: env(p, 0.08, 0.25) }));
        fx(c, 'ring', 0xc9b8ff, 1.2, (p) => ({ at: rest(p), w: 84, h: 30, rot: -0.3, a: env(p, 0.3, 0.25) }));
        ring(c, c.sf, 0xc9b8ff, 40, 170, 0.45, 0.45);
        return 0;
      }
      if (c.heavy) {
        // Falling Sky: meteors streak in from above.
        let land = 0;
        for (let i = 0; i < 3; i++) {
          const end = up(c.tf, 35, (i - 1) * 55);
          const from = up(end, 330, c.dir * 150);
          const at = fly(c, from, end, 'sun', i === 1 ? 0xffd0a0 : 0xc9b8ff, { delay: (i === 1 ? 2 : i ? 1 : 0) * 0.07, dur: 0.17, size: (i === 1 ? 100 : 62) * c.k, spin: 6, trail: 0x8f6bff, trailSize: i === 1 ? 90 : 55 });
          if (i === 1) land = at;
          if (!c.dodged) {
            ring(c, up(end, -30), 0xc9b8ff, 30, i === 1 ? 260 : 130, 0.36, at);
            spray(c, up(end, 0), 'star', 0xe4dcff, i === 1 ? 9 : 4, { delay: at, lift: 180, size: 26 });
          }
        }
        strike(c, c.t, 0xffd0a0, land);
        return land;
      }
      // Comet Bolt: a comet lofted high that dives onto the target.
      const land = fly(c, up(c.sf, 130), c.t, 'star', 0xffffff, { dur: 0.2, arc: 130, size: 62 * c.k, spin: 10, trail: 0x7fd0ff, trailSize: 68 });
      if (!c.dodged) {
        fx(c, 'star', 0x9fdcff, 0.4, (p) => ({ at: c.t, w: (60 + 150 * outCubic(p)) * c.k, h: (60 + 70 * outCubic(p)) * c.k, a: 1 - p }), { delay: land });
        ring(c, c.tf, 0x7fd0ff, 40, 190, 0.4, land);
        spray(c, c.t, 'star', 0xc9b8ff, 7, { delay: land, size: 24, gravity: 300 });
        strike(c, c.t, 0x7fd0ff, land);
      }
      return land;
    },
  },
};

// ---------------------------------------------------------------- dispatch

/** Events of one cast arrive together; a repeated target or a longer gap starts a new cast. */
const CAST_WINDOW = 0.3;
const casts = new WeakMap<VfxEngine, Map<string, { at: number; dir: 1 | -1; seen: Set<string> }>>();

/**
 * Plays the effect for one combat event.
 * Returns the seconds until impact, or null when the key has no entry (caller falls back).
 */
export function playSkillVfx(v: VfxEngine, ev: SkillVfxEvent): number | null {
  const entry = Object.hasOwn(SKILL_VFX, ev.vfx) ? SKILL_VFX[ev.vfx]! : undefined;
  if (!entry) return null;
  const self = ev.sourceId === ev.targetId;
  const tf = ev.to ?? (self ? ev.from : undefined);
  if (!tf) return 0; // receiver unknown: draw nothing rather than something mid-stage

  let group = casts.get(v);
  if (!group) casts.set(v, (group = new Map()));
  const key = `${ev.sourceId}|${ev.vfx}`;
  let cast = group.get(key);
  const fresh = !cast || v.time - cast.at > CAST_WINDOW || cast.seen.has(ev.targetId);
  if (fresh) {
    const dx = ev.from ? tf.x - ev.from.x : 0;
    cast = { at: v.time, dir: !self && Math.abs(dx) > 1 ? (dx > 0 ? 1 : -1) : (ev.facing ?? 1), seen: new Set() };
    group.set(key, cast);
  }
  cast!.at = v.time;
  cast!.seen.add(ev.targetId);
  const dir = cast!.dir;

  const sf = ev.from ?? { x: tf.x - dir * 90, y: tf.y };
  const ctx: Ctx = {
    v,
    cls: ev.classId ?? '',
    sf,
    s: up(sf, CHEST, dir * 24),
    tf,
    t: up(tf, CHEST),
    dir,
    self,
    dodged: ev.kind === 'dodge',
    heavy: ev.anim === 'heavy_slam',
    k: ev.crit ? 1.3 : 1,
    at: () => ev.follow?.() ?? tf,
  };
  if (fresh) entry.cast?.(ctx);
  return entry.hit(ctx);
}
