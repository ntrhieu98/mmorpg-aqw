// Combat Juice, Mesh-Ribbon Weapon Trails, Dynamic 2D Lighting, Dust Motes,
// Hit-Stop (35-50ms), Trauma Micro-Shake & Crisp 6-Category Floating Damage Numbers.
import {
  Container,
  Graphics,
  MeshRope,
  Point,
  RenderTexture,
  Text,
  TextStyle,
  type Renderer,
} from 'pixi.js';
import type { CellDef } from '@aethelore/shared';

export type DamageKind = 'normal' | 'crit' | 'heal' | 'dot' | 'mana' | 'dodge';

interface ActiveFx {
  obj: Container;
  age: number;
  ttl: number;
  update: (dt: number, age: number, ttl: number) => void;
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
  readonly fxLayer = new Container();
  readonly numberLayer = new Container();

  private readonly effects: ActiveFx[] = [];
  private readonly motes: AmbientMote[] = [];
  private readonly lights: LightEntry[] = [];
  private readonly ribbonTex: RenderTexture;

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

    this.setupLightsAndMotes(cell);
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

  /** Spawns a sweeping glowing MeshRope weapon slash arc. */
  spawnSlashRibbon(x: number, y: number, facing: 1 | -1, hexColor = '#ffd466', scale = 1.0): void {
    const color = Number.parseInt(hexColor.replace('#', ''), 16);
    const pts: Point[] = [];
    const segs = 14;
    const radius = 84 * scale;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const angle = (-1.35 + t * 2.15) * facing;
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
      const g = new Graphics().circle(0, 0, 3 + Math.random() * 3.5).fill(color);
      g.position.set(x, y);
      g.blendMode = 'add';
      this.fxLayer.addChild(g);
      this.effects.push({
        obj: g,
        age: 0,
        ttl: 0.3 + Math.random() * 0.25,
        update: (dt, age, ttl) => {
          g.x += vx * dt;
          g.y += vy * dt + 160 * age * dt;
          const p = age / ttl;
          g.alpha = 1 - p;
          g.scale.set(1 - p * 0.5);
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

    for (let i = this.effects.length - 1; i >= 0; i--) {
      const fx = this.effects[i]!;
      fx.age += dt;
      if (fx.age >= fx.ttl) {
        fx.obj.destroy();
        this.effects.splice(i, 1);
      } else {
        fx.update(dt, fx.age, fx.ttl);
      }
    }
  }

  destroy(): void {
    this.ribbonTex.destroy(true);
    this.lightLayer.destroy({ children: true });
    this.fxLayer.destroy({ children: true });
    this.numberLayer.destroy({ children: true });
  }
}
