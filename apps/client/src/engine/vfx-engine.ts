// Combat Juice, Mesh-Ribbon Weapon Trails, Dynamic 2D Lighting, Dust Motes,
// Hit-Stop (35-50ms), Trauma Micro-Shake & Crisp 6-Category Floating Damage Numbers.
import {
  Container,
  Graphics,
  MeshRope,
  Point,
  Rectangle,
  RenderTexture,
  Sprite,
  Text,
  TextStyle,
  type Renderer,
  type Texture,
} from 'pixi.js';
import type { CellDef } from '@aethelore/shared';

export type DamageKind = 'normal' | 'crit' | 'heal' | 'dot' | 'mana' | 'dodge';

interface ActiveFx {
  obj: Container;
  age: number;
  ttl: number;
  update: (dt: number, age: number, ttl: number) => void;
}

const INK = 0x120f1c;

export type TexName =
  | 'glow'
  | 'dot'
  | 'ring'
  | 'arc'
  | 'shard'
  | 'star'
  | 'drop'
  | 'streak'
  | 'hex'
  | 'rune1'
  | 'rune2'
  | 'rune3'
  | 'blade'
  | 'shield'
  | 'hammer'
  | 'sun'
  | 'reticle'
  | 'link'
  | 'plus'
  | 'smoke'
  | 'thorn'
  | 'chevron'
  | 'scythe'
  | 'hook'
  | 'fang'
  | 'arrow';

/**
 * White shapes in a 128x128 frame centred on (0,0), tinted per effect. Solid shapes carry a dark ink
 * outline (tinting keeps it dark) so they stay readable on bright backdrops.
 */
function bakeTextures(renderer: Renderer): Record<TexName, Texture> {
  const ink = { width: 7, color: INK, join: 'round' as const };
  const white = 0xffffff;
  const solid = (pts: number[]): Graphics => new Graphics().poly(pts).fill(white).stroke(ink);
  const line = (g: Graphics, width: number): Graphics =>
    g.stroke({ width: width + 8, color: INK, cap: 'round', join: 'round' });
  const stroked = (path: (g: Graphics) => Graphics, width: number): Graphics => {
    const g = line(path(new Graphics()), width);
    return path(g).stroke({ width, color: white, cap: 'round', join: 'round' });
  };
  const soft = (color: number, alpha: number): Graphics => {
    const g = new Graphics();
    for (let r = 62; r > 4; r -= 5) g.circle(0, 0, r).fill({ color, alpha });
    return g;
  };
  const arcPts: number[] = [];
  for (let i = 0; i <= 20; i++) {
    const a = -1.25 + (i / 20) * 2.5;
    arcPts.push(Math.cos(a) * 60, Math.sin(a) * 60);
  }
  for (let i = 19; i > 0; i--) {
    const a = -1.25 + (i / 20) * 2.5;
    const r = 60 - 24 * Math.sin((i / 20) * Math.PI);
    arcPts.push(Math.cos(a) * r, Math.sin(a) * r);
  }
  const starPts = (n: number, outer: number, inner: number): number[] =>
    Array.from({ length: n * 2 }, (_, i) => {
      const a = (Math.PI * i) / n - Math.PI / 2;
      const r = i % 2 === 0 ? outer : inner;
      return [Math.cos(a) * r, Math.sin(a) * r];
    }).flat();

  const shapes: Record<TexName, Graphics> = {
    glow: soft(white, 0.09),
    smoke: soft(white, 0.16),
    dot: new Graphics().circle(0, 0, 44).fill(white).stroke({ width: 10, color: INK }),
    ring: stroked((g) => g.circle(0, 0, 54), 6),
    arc: new Graphics().poly(arcPts).fill(white).stroke({ ...ink, width: 3 }),
    shard: solid([0, -60, 20, -8, 8, 60, -18, 4]),
    star: solid(starPts(4, 62, 14)),
    drop: solid([0, -60, 24, -4, 26, 20, 14, 40, 0, 46, -14, 40, -26, 20, -24, -4]),
    streak: new Graphics()
      .ellipse(0, 0, 62, 12)
      .fill({ color: white, alpha: 0.3 })
      .ellipse(6, 0, 52, 7)
      .fill({ color: white, alpha: 0.65 })
      .ellipse(20, 0, 34, 3.5)
      .fill(white),
    hex: solid(starPts(3, 58, 58)).poly(starPts(3, 34, 34)).fill({ color: INK, alpha: 0.35 }),
    rune1: stroked((g) => g.moveTo(-20, 44).lineTo(-20, -44).lineTo(24, -16).lineTo(-20, 8), 11),
    rune2: stroked((g) => g.moveTo(0, -46).lineTo(0, 46).moveTo(-30, -20).lineTo(0, 6).lineTo(30, -20), 11),
    rune3: stroked((g) => g.moveTo(-26, -40).lineTo(26, 0).lineTo(-26, 40).moveTo(26, -44).lineTo(26, 44), 11),
    // Tip down (+y): long blade, swept crossguard, thin grip, round pommel
    blade: solid([0, 64, 14, 40, 11, -22, 34, -14, 30, -30, 5, -34, 5, -48, -5, -48, -5, -34, -30, -30, -34, -14, -11, -22, -14, 40])
      .circle(0, -53, 8)
      .fill(white)
      .stroke(ink)
      .moveTo(0, -18)
      .lineTo(0, 44)
      .stroke({ width: 4, color: INK, alpha: 0.45 }),
    shield: solid([-44, -50, 0, -60, 44, -50, 40, 10, 0, 60, -40, 10]).poly([0, -34, 10, -8, 28, -4, 10, 6, 0, 34, -10, 6, -28, -4, -10, -8]).fill({ color: INK, alpha: 0.55 }),
    hammer: solid([-7, 60, -7, -14, -40, -14, -40, -56, 40, -56, 40, -14, 7, -14, 7, 60]),
    sun: solid(starPts(12, 62, 36)).circle(0, 0, 24).fill(white).stroke({ width: 4, color: INK, alpha: 0.4 }),
    reticle: stroked(
      (g) => g.circle(0, 0, 36).moveTo(0, -58).lineTo(0, -22).moveTo(0, 22).lineTo(0, 58).moveTo(-58, 0).lineTo(-22, 0).moveTo(22, 0).lineTo(58, 0),
      7,
    ),
    link: stroked((g) => g.roundRect(-46, -24, 92, 48, 24), 13),
    plus: solid([-14, -46, 14, -46, 14, -14, 46, -14, 46, 14, 14, 14, 14, 46, -14, 46, -14, 14, -46, 14, -46, -14, -14, -14]),
    thorn: solid([-18, 60, -8, 14, -30, -2, -6, -4, -6, -30, 8, -60, 6, -20, 30, -28, 12, -6, 18, 60]),
    chevron: solid([0, -40, 56, 12, 40, 30, 0, -6, -40, 30, -56, 12]),
    scythe: new Graphics()
      .poly([-12, 62, -22, -44, -8, -48, 2, 60])
      .fill(white)
      .stroke(ink)
      .moveTo(-24, -40)
      .quadraticCurveTo(26, -74, 62, 4)
      .quadraticCurveTo(24, -38, -14, -22)
      .closePath()
      .fill(white)
      .stroke(ink),
    // Thin haft, broad head curling back to a sharp point
    hook: solid([-22, 62, -20, -30, -8, -52, 18, -60, 40, -48, 50, -24, 42, 6, 30, -26, 16, -40, -4, -34, -8, -20, -10, 62]),
    // One jaw: gum bar with two teeth pointing down
    fang: solid([-46, -46, 0, -56, 46, -46, 38, -22, 28, 44, 12, -18, -12, -18, -28, 44, -38, -22]),
    // Head points down (+y), fletching up
    arrow: solid([0, 62, 20, 30, 6, 34, 6, -30, 22, -46, 22, -62, 0, -46, -22, -62, -22, -46, -6, -30, -6, 34, -20, 30]),
  };

  const frame = new Rectangle(-64, -64, 128, 128);
  const out = {} as Record<TexName, Texture>;
  for (const [name, g] of Object.entries(shapes) as [TexName, Graphics][]) {
    out[name] = renderer.textureGenerator.generateTexture({ target: g, frame, resolution: 2, antialias: true });
    g.destroy();
  }
  return out;
}

interface AmbientMote {
  gfx: Graphics;
  vx: number;
  vy: number;
  phase: number;
}

interface LightEntry {
  gfx: Graphics;
  baseAlpha: number;
  flicker: boolean;
  phase: number;
}

export class VfxEngine {
  readonly lightLayer = new Container();
  /** Ground decals; lives inside lightLayer so it draws behind characters. */
  readonly groundLayer = new Container();
  readonly fxLayer = new Container();
  readonly numberLayer = new Container();

  private readonly effects: ActiveFx[] = [];
  private readonly motes: AmbientMote[] = [];
  private readonly lights: LightEntry[] = [];
  private readonly ribbonTex: RenderTexture;
  private readonly tex: Record<TexName, Texture>;
  private timers: { at: number; fn: () => void }[] = [];
  /** Seconds of accumulated update time. */
  time = 0;

  hitStopRemaining = 0;
  trauma = 0;
  shakeEnabled = true;
  private shakeTime = 0;
  shakeOffsetX = 0;
  shakeOffsetY = 0;

  constructor(renderer: Renderer, cell: CellDef) {
    // Generate crisp glowing gradient ribbon texture for weapon slash MeshRope arcs
    const ribbonGfx = new Graphics()
      .rect(0, 0, 128, 28)
      .fill({ color: 0xffffff, alpha: 0.16 })
      .rect(0, 5, 128, 18)
      .fill({ color: 0xffffff, alpha: 0.65 })
      .rect(0, 10, 128, 8)
      .fill({ color: 0xffffff, alpha: 1.0 });
    this.ribbonTex = RenderTexture.create({ width: 128, height: 28 });
    renderer.render({ container: ribbonGfx, target: this.ribbonTex, clear: true });
    ribbonGfx.destroy();
    this.tex = bakeTextures(renderer);

    this.setupLightsAndMotes(cell);
    this.lightLayer.addChild(this.groundLayer);
  }

  private setupLightsAndMotes(cell: CellDef): void {
    // Dynamic 2D additive ambient lights (Inn lantern, Fountain crystal glow, Forge hearth)
    for (const l of cell.lights) {
      const col = Number.parseInt(l.color.replace('#', ''), 16);
      const g = new Graphics();
      const steps = 6;
      for (let i = steps; i >= 1; i--) {
        const frac = i / steps;
        g.circle(0, 0, l.radius * frac).fill({ color: col, alpha: (1 - frac * 0.72) * 0.16 });
      }
      g.position.set(l.x, l.y);
      g.blendMode = 'add';
      g.alpha = l.intensity;
      this.lightLayer.addChild(g);
      this.lights.push({ gfx: g, baseAlpha: l.intensity, flicker: l.flicker, phase: Math.random() * 6.28 });
    }

    // Floating sunlit dust motes across the 1600x720 plaza
    for (let i = 0; i < 34; i++) {
      const g = new Graphics()
        .circle(0, 0, 1.8 + Math.random() * 2.6)
        .fill({ color: i % 3 === 0 ? 0xffe494 : 0xfff8dc, alpha: 0.75 });
      g.blendMode = 'add';
      g.position.set(Math.random() * cell.stageWidth, Math.random() * (cell.stageHeight - 40));
      this.lightLayer.addChild(g);
      this.motes.push({
        gfx: g,
        vx: (Math.random() - 0.35) * 16,
        vy: -(4 + Math.random() * 10),
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  triggerHitStop(seconds = 0.042): void {
    this.hitStopRemaining = Math.max(this.hitStopRemaining, seconds);
  }

  addTrauma(amount: number): void {
    if (!this.shakeEnabled) return;
    this.trauma = Math.min(1, this.trauma + amount);
  }

  /** Effects and timers still pending (diagnostics). */
  get activeCount(): number {
    return this.effects.length + this.timers.length;
  }

  sprite(name: TexName, color: number, additive = false, layer: Container = this.fxLayer): Sprite {
    const s = new Sprite(this.tex[name]);
    s.anchor.set(0.5);
    s.tint = color;
    if (additive) s.blendMode = 'add';
    layer.addChild(s);
    return s;
  }

  /** Drives obj with p in [0,1) over ttl seconds, hidden during delay, destroyed at the end. */
  play(obj: Container, ttl: number, draw: (p: number, dt: number) => void, delay = 0): void {
    obj.visible = delay <= 0;
    if (delay <= 0) draw(0, 0);
    this.effects.push({
      obj,
      age: -Math.max(0, delay),
      ttl,
      update: (dt, age, life) => draw(age / life, dt),
    });
  }

  /** Runs fn after delay seconds of game time; dropped if the engine is destroyed first. */
  after(delay: number, fn: () => void): void {
    if (delay <= 0) fn();
    else this.timers.push({ at: this.time + delay, fn });
  }

  /** Spawns a sweeping glowing MeshRope weapon slash arc. */
  spawnSlashRibbon(x: number, y: number, facing: 1 | -1, hexColor = '#ffd466', scale = 1.0): void {
    const color = Number.parseInt(hexColor.replace('#', ''), 16);
    const pts: Point[] = [];
    const segs = 14;
    const radius = 84 * scale;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const angle = -1.35 + t * 2.15;
      pts.push(new Point(Math.cos(angle) * radius * facing, Math.sin(angle) * radius * 0.85));
    }

    const rope = new MeshRope({ texture: this.ribbonTex, points: pts });
    rope.tint = color;
    rope.blendMode = 'add';
    rope.position.set(x + facing * 24, y - 82);
    this.fxLayer.addChild(rope);

    this.spawnBurst(x + facing * 76, y - 76, color, 14, 210);

    this.effects.push({
      obj: rope,
      age: 0,
      ttl: 0.24,
      update: (_dt, age, ttl) => {
        const p = age / ttl;
        rope.alpha = Math.max(0, 1 - p * p);
        rope.scale.set(0.88 + p * 0.32);
      },
    });
  }

  /** Spawns a high-impact arcane spell burst + shockwave ring + rising runes. */
  spawnSpellBurst(x: number, y: number, hexColor = '#66eaff'): void {
    const color = Number.parseInt(hexColor.replace('#', ''), 16);
    const ring = new Graphics()
      .ellipse(0, 0, 96, 36)
      .stroke({ width: 6, color })
      .ellipse(0, 0, 64, 22)
      .stroke({ width: 3, color: 0xffffff });
    ring.position.set(x, y - 8);
    ring.scale.set(0.25);
    ring.blendMode = 'add';
    this.fxLayer.addChild(ring);

    const pillar = new Graphics()
      .rect(-34, -220, 68, 220)
      .fill({ color, alpha: 0.34 })
      .rect(-14, -230, 28, 230)
      .fill({ color: 0xffffff, alpha: 0.5 });
    pillar.position.set(x, y);
    pillar.blendMode = 'add';
    this.fxLayer.addChild(pillar);

    this.spawnBurst(x, y - 78, color, 22, 240);

    this.effects.push(
      {
        obj: ring,
        age: 0,
        ttl: 0.45,
        update: (_dt, age, ttl) => {
          const p = age / ttl;
          const ease = 1 - (1 - p) * (1 - p);
          ring.scale.set(0.25 + ease * 1.15);
          ring.alpha = 1 - p;
        },
      },
      {
        obj: pillar,
        age: 0,
        ttl: 0.42,
        update: (_dt, age, ttl) => {
          const p = age / ttl;
          pillar.scale.x = 1.15 - p * 0.55;
          pillar.alpha = 1 - p;
        },
      },
    );
  }

  spawnBurst(x: number, y: number, color: number, count: number, speed: number): void {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
      const spd = speed * (0.45 + Math.random() * 0.75);
      const vx = Math.cos(ang) * spd;
      const vy = Math.sin(ang) * spd - 40;
      const g = this.sprite('dot', color, true);
      const size = (6 + Math.random() * 7) / 128;
      g.scale.set(size);
      g.position.set(x, y);
      this.effects.push({
        obj: g,
        age: 0,
        ttl: 0.3 + Math.random() * 0.25,
        update: (dt, age, ttl) => {
          g.x += vx * dt;
          g.y += vy * dt + 160 * age * dt;
          const p = age / ttl;
          g.alpha = 1 - p;
          g.scale.set(size * (1 - p * 0.5));
        },
      });
    }
  }

  /**
   * 6-Category High-Contrast Floating Combat Numbers (ART_DIRECTION.md spec):
   * Normal=White | Crit=Big Gold+✦ | Heal=Emerald | DoT=Violet | Mana=Azure | Dodge=Silver Italic
   */
  spawnDamageNumber(x: number, y: number, kind: DamageKind, value?: number): void {
    const config: Record<DamageKind, { text: string; fill: string; size: number; italic?: boolean; big?: boolean }> = {
      normal: { text: `${value ?? 428}`, fill: '#f7f9ff', size: 22 },
      crit: { text: `✦ ${value ?? 1842}!`, fill: '#ffd84d', size: 32, big: true },
      heal: { text: `+${value ?? 620}`, fill: '#5cffa1', size: 24 },
      dot: { text: `${value ?? 195}`, fill: '#c57bff', size: 19 },
      mana: { text: `+${value ?? 18} MP`, fill: '#56c2ff', size: 18 },
      dodge: { text: 'DODGE', fill: '#b5bece', size: 21, italic: true },
    };
    const cfg = config[kind];

    const lbl = new Text({
      text: cfg.text,
      resolution: 2,
      style: new TextStyle({
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: cfg.size,
        fontWeight: '900',
        fontStyle: cfg.italic ? 'italic' : 'normal',
        fill: cfg.fill,
        stroke: { color: '#120f1c', width: cfg.big ? 6.5 : 5, join: 'round' },
        dropShadow: { color: '#000000', alpha: 0.65, blur: 3, distance: 3 },
      }),
    });
    lbl.anchor.set(0.5);
    lbl.position.set(x + (Math.random() - 0.5) * 44, y - 165);
    lbl.scale.set(cfg.big ? 1.55 : 1.18);
    this.numberLayer.addChild(lbl);

    this.effects.push({
      obj: lbl,
      age: 0,
      ttl: cfg.big ? 1.15 : 0.92,
      update: (dt, age, ttl) => {
        const p = age / ttl;
        lbl.y -= (cfg.big ? 54 : 44) * dt;
        const pop = p < 0.16 ? 1 + (1 - p / 0.16) * (cfg.big ? 0.5 : 0.22) : 1;
        lbl.scale.set(pop);
        lbl.alpha = p > 0.68 ? Math.max(0, 1 - (p - 0.68) / 0.32) : 1;
      },
    });
  }

  update(dt: number, timeSec: number, stageWidth: number, stageHeight: number): void {
    // Hit-stop & Trauma micro-shake ALWAYS advance in real unscaled time!
    if (this.hitStopRemaining > 0) {
      this.hitStopRemaining = Math.max(0, this.hitStopRemaining - dt);
    }

    if (this.trauma > 0) {
      this.trauma = Math.max(0, this.trauma - 2.2 * dt);
      const s = this.trauma * this.trauma;
      this.shakeTime += dt * 46;
      this.shakeOffsetX = Math.sin(this.shakeTime * 1.7) * 11 * s;
      this.shakeOffsetY = Math.sin(this.shakeTime * 2.3) * 8 * s;
    } else {
      this.shakeOffsetX = 0;
      this.shakeOffsetY = 0;
    }

    for (const l of this.lights) {
      if (l.flicker) {
        l.gfx.alpha = l.baseAlpha * (0.86 + 0.14 * Math.sin(timeSec * 8.5 + l.phase) * Math.cos(timeSec * 5.2));
      }
    }

    for (const m of this.motes) {
      m.gfx.x += (m.vx + Math.sin(timeSec * 1.3 + m.phase) * 10) * dt;
      m.gfx.y += m.vy * dt;
      m.gfx.alpha = 0.28 + 0.48 * Math.abs(Math.sin(timeSec * 1.8 + m.phase));
      if (m.gfx.y < -10) {
        m.gfx.y = stageHeight - 20;
        m.gfx.x = Math.random() * stageWidth;
      }
      if (m.gfx.x > stageWidth + 10) m.gfx.x = -10;
      if (m.gfx.x < -10) m.gfx.x = stageWidth + 10;
    }

    this.time += dt;
    if (this.timers.length > 0) {
      const due = this.timers.filter((t) => t.at <= this.time);
      this.timers = this.timers.filter((t) => t.at > this.time);
      for (const t of due) t.fn();
    }

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i]!;
      fx.age += dt;
      if (fx.age >= fx.ttl) {
        fx.obj.destroy({ children: true });
        this.effects.splice(i, 1);
      } else if (fx.age >= 0) {
        fx.obj.visible = true;
        fx.update(dt, fx.age, fx.ttl);
      }
    }
  }

  destroy(): void {
    this.timers = [];
    this.effects.length = 0;
    this.ribbonTex.destroy(true);
    for (const t of Object.values(this.tex)) t.destroy(true);
    this.lightLayer.destroy({ children: true });
    this.fxLayer.destroy({ children: true });
    this.numberLayer.destroy({ children: true });
  }
}
