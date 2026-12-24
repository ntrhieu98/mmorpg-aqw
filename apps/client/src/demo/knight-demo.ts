// The /demo scene: painted heroes dressed from separate item files, every motion, in a deep plaza.
import { Application, Assets, Container, Graphics, Rectangle, Sprite, Text, Texture } from 'pixi.js';
import { BASE_GCD_MS, CITADEL_HUB_SQUARE_CELL, CLASSES, type HeroColors } from '@aethelore/shared';
import { VfxEngine } from '../engine/vfx-engine.js';
import { Wardrobe, type Outfit } from '../spine/wardrobe.js';
import { PAINT_COLORS } from '../spine/recolor-shader.js';
import { SkeletalHero, type HeroMotion } from '../spine/skeletal-hero.js';
import { FIGHT_MOTIONS, HEAD_SIZE, KNIGHT_CLIPS } from './knight-clips.js';

const [VIEW_W, VIEW_H] = [1280, 720];
/** Ground the heroes can walk on, and their size at its far and near edge: about 23% of the view, as in AQW. */
const [FAR_Y, NEAR_Y] = [522, 666];
const [FAR_SCALE, NEAR_SCALE] = [0.3, 0.42];
/** The scale that distances, speeds and effects below are given in. */
const FULL_SCALE = 0.52;
/** How much slower the hills, and faster the front grass, scroll than the ground. */
const [HILLS_LAG, GRASS_LEAD] = [0.08, 0.2];
const MAX_ZOOM = 2.2;
/** Heroes walk around the fountain. Its centre lies behind the walkable ground, so they are always pushed forward. */
const HOUSE_X = 1440;
const FOUNTAIN = { x: 552, y: 505, rx: 190, ry: 58 };
const RUN_SPEED = 400;
const WALK_SPEED = 130;
const REACH = 165;
/** Shared by every skill but the attack, which runs on its own clock, as on the server. */
const GCD_SECONDS = BASE_GCD_MS / 1000;
const PARTNER_HP = 4200;
/** How long the guard is held after the last blow given or taken. */
const GUARD_SECONDS = 4;

const DURATION: Partial<Record<HeroMotion, number>> = {
  auto_attack_1: 0.42, auto_attack_2: 0.42, heavy_slam: 1, cast_spell: 0.3, hit_react: 0.42, death: 1.1, emote_wave: 1.8,
};

export const SKILLS = [
  { key: '1', name: 'Attack', cooldown: CLASSES.vanguard!.baseAutoMs / 1000 },
  { key: '2', name: 'Crescent', cooldown: 2 },
  { key: '3', name: 'Skyfall', cooldown: 4 },
  { key: '4', name: 'Judgement', cooldown: 10 },
] as const;

export const START_ITEMS = ['body_hero', 'armor_dawnguard', 'cape_dawnguard', 'weapon_dawnblade'];
const PARTNER_ITEMS = ['body_hero', 'armor_dawnguard', 'weapon_voidfang'];
const PARTNER_COLORS: HeroColors = { base: '#5a5470', trim: '#b9a4e8', acc: '#7a35c8', hair: '#dce0ee', skin: '#f3cfa7', eye: '#a050ff' };

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v));

class Fighter {
  readonly root = new Container();
  hero!: SkeletalHero;
  outfit!: Outfit;
  anim: HeroMotion = 'idle';
  elapsed = 0;
  facing: 1 | -1 = 1;
  hp = PARTNER_HP;
  private guard = 0;
  private flash = 0;
  private readonly label: Text;
  private readonly shadow = new Graphics().ellipse(0, -10, 74, 15).fill({ color: 0x1c1024, alpha: 0.2 }).ellipse(0, -10, 54, 10).fill({ color: 0x1c1024, alpha: 0.28 });

  constructor(outfit: Outfit, name: string, public x: number, public y: number) {
    const label = this.label = new Text({ text: name, resolution: 2, style: { fontFamily: 'Trebuchet MS', fontSize: 15, fontWeight: '700', fill: '#fff', stroke: { color: '#1a1320', width: 4, join: 'round' } } });
    label.anchor.set(0.5, 1);
    this.root.addChild(this.shadow, label);
    this.wear(outfit);
  }

  /** Takes over the outfit and drops the previous one. */
  wear(outfit: Outfit): void {
    this.hero?.view.destroy();
    this.outfit?.texture.destroy(true);
    this.outfit = outfit;
    this.hero = new SkeletalHero(outfit.rig, outfit.texture, KNIGHT_CLIPS);
    this.hero.headSize = HEAD_SIZE;
    this.root.addChildAt(this.hero.view, 1);
  }

  /** Smaller towards the back of the plaza. */
  get scale(): number {
    return FAR_SCALE + (NEAR_SCALE - FAR_SCALE) * clamp((this.y - FAR_Y) / (NEAR_Y - FAR_Y), 0, 1);
  }

  /** Length on the stage of something measured at full scale. */
  size(v: number): number {
    return (v * this.scale) / FULL_SCALE;
  }

  get busy(): boolean {
    return DURATION[this.anim] !== undefined && (this.anim === 'death' || this.elapsed < DURATION[this.anim]!);
  }

  play(anim: HeroMotion): void {
    this.guard = anim === 'guard' || FIGHT_MOTIONS.has(anim) ? GUARD_SECONDS : 0;
    this.anim = anim;
    this.elapsed = 0;
  }

  /** Loops never interrupt a one-shot. */
  loop(anim: HeroMotion): void {
    if (!this.busy) this.anim = anim;
  }

  /** Stands in guard during a fight, in the base pose otherwise. */
  rest(): void {
    this.loop(this.guard > 0 ? 'guard' : 'idle');
  }

  hurt(): void {
    this.flash = 0.12;
  }

  update(dt: number): void {
    this.elapsed += dt;
    this.guard -= dt;
    this.flash = Math.max(0, this.flash - dt);
    this.hero.update(this.anim, this.elapsed, DURATION[this.anim] ?? 1, dt, this.x, this.y, this.facing, this.scale);
    this.hero.view.tint = this.flash > 0 ? 0xffb4a4 : 0xffffff;
    this.hero.view.scale.set(this.facing * this.scale, this.scale);
    const fallen = this.anim === 'death' ? clamp((this.elapsed / DURATION.death! - 0.4) / 0.35, 0, 1) : 0;
    this.shadow.position.x = -this.facing * this.size(85) * fallen;
    this.shadow.scale.set(this.size(1 + fallen), this.size(1));
    this.label.y = this.size(-278);
    this.root.position.set(this.x, this.y);
    this.root.zIndex = this.y;
  }
}

export class KnightDemo {
  readonly app = new Application();
  zoom = 1;
  walking = false;
  readonly readyAt: number[] = SKILLS.map(() => 0);
  time = 0;

  private ready = false;
  private destroyed = false;
  private stageW = VIEW_W;
  private camX = 0;
  private camY = VIEW_H / 2;
  private goal: { x: number; y: number } | null = null;
  private attacking = false;
  /** A skill pressed during another motion: it follows as soon as that one ends. */
  private queued: number | null = null;
  private swings = 0;
  private readonly keys = new Set<string>();
  hero!: Fighter;
  partner!: Fighter;
  private vfx!: VfxEngine;
  private wardrobe!: Wardrobe;
  private tex!: { crescent: Texture; ring: Texture };

  /** `extra`: items to load besides the two outfits. */
  async mount(el: HTMLElement, extra: readonly string[] = []): Promise<void> {
    const { app } = this;
    await app.init({ width: VIEW_W, height: VIEW_H, background: '#1d2438', antialias: true, resolution: Math.min(window.devicePixelRatio || 1, 2), autoDensity: true, preference: 'webgl' });
    const load = (name: string): Promise<Texture> => Assets.load<Texture>({ src: `/assets/demo/${name}`, data: { autoGenerateMipmaps: true } });
    this.wardrobe = new Wardrobe(app.renderer);
    const [[far, plaza, front, crescent, ring]] = await Promise.all([
      Promise.all(['plaza-far.webp', 'plaza.webp', 'plaza-front.png', 'crescent.png', 'ring.png'].map(load)) as Promise<[Texture, Texture, Texture, Texture, Texture]>,
      this.wardrobe.load([...START_ITEMS, ...PARTNER_ITEMS, ...extra]),
    ]);
    if (this.destroyed) {
      this.ready = true;
      return this.destroy();
    }

    app.canvas.style.cssText = 'width:100%;height:100%;display:block;object-fit:contain';
    el.replaceChildren(app.canvas);
    this.tex = { crescent, ring };

    const world = new Container();
    const actors = new Container({ sortableChildren: true });
    const back = new Sprite(plaza);
    back.scale.set(VIEW_H / plaza.height);
    this.stageW = back.width;
    const hills = new Sprite(far);
    hills.scale.copyFrom(back.scale);
    const grass = new Sprite(front);
    // Wide enough to reach the right edge at the largest zoom; its tips end just below the walkable ground.
    grass.scale.set((this.stageW + GRASS_LEAD * (this.stageW - VIEW_W / MAX_ZOOM)) / front.width);
    grass.y = NEAR_Y - 22;
    this.vfx = new VfxEngine(app.renderer, { ...CITADEL_HUB_SQUARE_CELL, stageWidth: this.stageW, stageHeight: VIEW_H, lights: [] });
    world.addChild(hills, back, this.vfx.lightLayer, actors, this.vfx.fxLayer, grass, this.vfx.numberLayer);
    app.stage.addChild(world);

    this.hero = new Fighter(this.wardrobe.dress(START_ITEMS, {}), 'Knight', this.stageW / 2 - 60, 606);
    this.partner = new Fighter(this.wardrobe.dress(PARTNER_ITEMS, PARTNER_COLORS), 'Sparring Partner', this.stageW / 2 + 200, 606);
    this.partner.facing = -1;
    this.camX = this.hero.x;
    actors.addChild(this.hero.root, this.partner.root);

    back.eventMode = 'static';
    back.on('pointerdown', (e) => {
      const p = e.getLocalPosition(world);
      this.attacking = false;
      this.goal = this.onGround(p.x, p.y);
    });
    this.partner.root.eventMode = 'static';
    this.partner.root.cursor = 'pointer';
    this.partner.root.on('pointerdown', () => { this.attacking = true; });

    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    window.addEventListener('blur', this.onBlur);
    app.ticker.add((ticker) => {
      const dt = Math.min(ticker.deltaMS / 1000, 0.05);
      this.vfx.update(dt, this.time, this.stageW, VIEW_H);
      const step = this.vfx.hitStopRemaining > 0 ? 0 : dt;
      this.time += dt;
      this.move(step);
      this.partner.rest();
      this.hero.update(step);
      this.partner.update(step);

      const k = 1 - Math.exp(-7 * dt);
      const [halfW, halfH] = [VIEW_W / 2 / this.zoom, VIEW_H / 2 / this.zoom];
      this.camX += (clamp(this.hero.x, halfW, this.stageW - halfW) - this.camX) * k;
      this.camY += (clamp(this.hero.y - 110, halfH, VIEW_H - halfH) - this.camY) * k;
      world.scale.set(world.scale.x + (this.zoom - world.scale.x) * k);
      const s = world.scale.x;
      world.position.set(
        clamp(VIEW_W / 2 - this.camX * s, VIEW_W - this.stageW * s, 0) + this.vfx.shakeOffsetX,
        clamp(VIEW_H / 2 - this.camY * s, VIEW_H - VIEW_H * s, 0) + this.vfx.shakeOffsetY,
      );
      const left = clamp(this.camX - VIEW_W / 2 / s, 0, this.stageW - VIEW_W / s);
      hills.x = (left - (this.stageW - VIEW_W) / 2) * HILLS_LAG;
      grass.x = -left * GRASS_LEAD;
    });
    this.ready = true;
    Object.assign(window, { app, __demo: this });
  }

  private readonly onKeyDown = (e: KeyboardEvent): void => {
    const skill = SKILLS.findIndex((s) => s.key === e.key);
    if (skill >= 0) this.cast(skill);
    this.keys.add(e.key.toLowerCase());
  };
  private readonly onKeyUp = (e: KeyboardEvent): void => { this.keys.delete(e.key.toLowerCase()); };
  private readonly onBlur = (): void => this.keys.clear();

  private onGround(x: number, y: number): { x: number; y: number } {
    // The house on the right stands nearer than the gate.
    const p = { x: clamp(x, 90, this.stageW - 90), y: clamp(y, x > HOUSE_X ? 604 : FAR_Y, NEAR_Y) };
    const [dx, dy] = [(p.x - FOUNTAIN.x) / FOUNTAIN.rx, (p.y - FOUNTAIN.y) / FOUNTAIN.ry];
    const d = Math.hypot(dx, dy);
    return d < 1 ? { x: FOUNTAIN.x + (dx / d) * FOUNTAIN.rx, y: FOUNTAIN.y + (dy / d) * FOUNTAIN.ry } : p;
  }

  /** Changes clothes: other items hang on the same skeleton, colours are baked in once. */
  wear(items: readonly string[], colors: Partial<HeroColors>): void {
    if (this.ready) this.hero.wear(this.wardrobe.dress(items, colors));
  }

  /** Plays a motion on its own, for inspection. */
  show(anim: HeroMotion): void {
    if (!this.ready) return;
    this.attacking = false;
    this.queued = null;
    this.goal = null;
    this.hero.play(anim);
  }

  private move(dt: number): void {
    const { hero, partner, keys } = this;
    if (hero.busy) return;
    if (this.queued !== null) {
      const next = this.queued;
      this.queued = null;
      this.cast(next);
      if (hero.busy) return;
    }
    const held = (...names: string[]): number => (names.some((n) => keys.has(n)) ? 1 : 0);
    const kx = held('d', 'arrowright') - held('a', 'arrowleft');
    const ky = held('s', 'arrowdown') - held('w', 'arrowup');
    if (kx || ky) {
      this.attacking = false;
      this.goal = this.onGround(hero.x + kx * 40, hero.y + ky * 40);
    } else if (this.attacking) {
      this.goal = this.onGround(partner.x + partner.size(hero.x < partner.x ? -REACH : REACH), partner.y + 2);
    }
    const [dx, dy] = this.goal ? [this.goal.x - hero.x, this.goal.y - hero.y] : [0, 0];
    const left = Math.hypot(dx, dy);
    if (left > 3) {
      const step = Math.min(left, hero.size(this.walking ? WALK_SPEED : RUN_SPEED) * dt);
      const next = this.onGround(hero.x + (dx / left) * step, hero.y + (dy / left) * step);
      hero.x = next.x;
      hero.y = next.y;
      if (Math.abs(dx) > 2) hero.facing = dx > 0 ? 1 : -1;
      hero.loop(this.walking ? 'walk' : 'run');
      if (kx || ky) this.goal = null;
      return;
    }
    this.goal = null;
    // Emotes and inspected loops keep playing until the knight moves.
    if (hero.anim !== 'emote_dance') hero.rest();
    if (this.attacking && partner.anim !== 'death') this.cast(0);
  }

  private get inReach(): boolean {
    const { hero, partner } = this;
    return Math.hypot(partner.x - hero.x, (partner.y - hero.y) * 3) <= hero.size(REACH + 90);
  }

  cast(index: number): void {
    const { hero, partner, vfx } = this;
    if (!this.ready) return;
    if (index === 0) {
      // Keeps attacking from here on, and runs up to the target first when it is out of reach.
      this.attacking = true;
      if (!this.inReach) return;
    }
    if (hero.busy) {
      if (index > 0) this.queued = index;
      return;
    }
    if (this.time < this.readyAt[index]!) return;
    if (index > 0) for (let i = 1; i < SKILLS.length; i++) this.readyAt[i] = Math.max(this.readyAt[i]!, this.time + GCD_SECONDS);
    this.readyAt[index] = this.time + SKILLS[index]!.cooldown;
    this.goal = null;
    if (Math.abs(partner.x - hero.x) > 20) hero.facing = partner.x > hero.x ? 1 : -1;
    const f = hero.facing;
    if (index === 0) {
      hero.play(this.swings++ % 2 ? 'auto_attack_2' : 'auto_attack_1');
      vfx.after(0.1, () => this.arc(0.55, 0.75));
      vfx.after(0.13, () => this.hit(230, 0.045, 0.18));
    } else if (index === 1) {
      hero.play('auto_attack_2');
      vfx.after(0.1, () => this.arc(1.05, 1));
      vfx.after(0.13, () => this.hit(520, 0.06, 0.3));
    } else if (index === 2) {
      hero.play('heavy_slam');
      vfx.after(0.55, () => {
        const x = hero.x + f * hero.size(120);
        vfx.spawnBurst(x, hero.y - 9, 0xffc66b, 26, 250);
        this.ring(x, hero.y - 6, hero.size(0.5), hero.size(1.5), 0.5);
        this.hit(980, 0.08, 0.6);
      });
    } else {
      hero.play('cast_spell');
      this.ring(hero.x, hero.y - 6, hero.size(0.5), hero.size(1.05), 0.6);
      vfx.after(0.2, () => this.judgement(partner.x, partner.y, partner.size(1)));
    }
  }

  /** The painted crescent, swept in front of the knight. */
  private arc(size: number, alpha: number): void {
    const { hero, vfx } = this;
    const s = new Sprite(this.tex.crescent);
    s.anchor.set(0.45, 0.5);
    vfx.fxLayer.addChild(s);
    vfx.play(s, 0.3, (p) => {
      const grow = hero.size(size) * (0.75 + 0.35 * p);
      s.scale.set(hero.facing * grow, grow);
      s.rotation = hero.facing * (-0.5 + 0.6 * p);
      s.position.set(hero.x + hero.facing * hero.size(70 + 60 * p * size), hero.y - hero.size(125));
      s.alpha = alpha * (1 - p * p);
    });
  }

  private ring(x: number, y: number, from: number, to: number, seconds: number): void {
    // Stacked twice: one pale ring is lost on the sunlit stone.
    for (const tint of [0xff7a1a, 0xffe08a]) {
      const s = new Sprite(this.tex.ring);
      s.anchor.set(0.5);
      s.position.set(x, y);
      s.tint = tint;
      this.vfx.groundLayer.addChild(s);
      this.vfx.play(s, seconds, (p) => {
        s.scale.set(from + (to - from) * (1 - (1 - p) ** 3));
        s.alpha = Math.min(1, p * 8) * Math.min(1, (1 - p) * 3);
      });
    }
  }

  /** Spectral copies of the knight's own sword fall on the target. */
  private judgement(x: number, y: number, k: number): void {
    const { vfx } = this;
    const { rig, texture } = this.hero.outfit;
    const { at, src } = rig.layers.find((l) => l.skin === 'sword')!;
    const sword = new Texture({ source: texture.source, frame: new Rectangle(at[0], at[1], src[2], src[3]) });
    const beam = new Graphics();
    for (const [w, a] of [[74, 0.12], [48, 0.18], [22, 0.35]] as const) beam.rect(-w * k, -y, w * 2 * k, y).fill({ color: 0xffe6a0, alpha: a });
    beam.position.set(x, y);
    beam.blendMode = 'add';
    vfx.fxLayer.addChild(beam);
    vfx.play(beam, 0.95, (p) => { beam.scale.x = Math.sin(Math.PI * Math.min(1, p * 1.05)) ** 0.5; beam.alpha = 1 - p * 0.5; });
    [[-70, 0], [55, 0.12], [-25, 0.24], [85, 0.34], [0, 0.5]].forEach(([dx, delay], i, all) => {
      const last = i === all.length - 1;
      const s = new Sprite(sword);
      s.anchor.set(0.95, 0.93);
      s.rotation = Math.PI * 0.27;
      s.tint = 0xffdf8e;
      vfx.fxLayer.addChild(s);
      const landing = y + (-8 + (i % 2) * 14) * k;
      vfx.play(s, 0.62, (p) => {
        const fall = Math.min(1, p / 0.28);
        s.scale.set((last ? 1.5 : 0.8) * k);
        s.position.set(x + dx! * k, landing - 520 * (1 - fall * fall));
        s.alpha = p < 0.6 ? 1 : (1 - p) / 0.4;
      }, delay!);
      vfx.after(delay! + 0.17, () => {
        vfx.spawnBurst(x + dx! * k, landing, 0xffdf8e, last ? 24 : 8, last ? 320 : 180);
        this.hit(last ? 1250 : 160, last ? 0.09 : 0, last ? 0.7 : 0.12, true);
      });
    });
  }

  private hit(power: number, stop: number, shake: number, ranged = false): void {
    const { partner, vfx } = this;
    if (partner.anim === 'death' || (!ranged && !this.inReach)) return;
    const crit = Math.random() < 0.2;
    const damage = Math.round(power * (0.9 + Math.random() * 0.2) * (crit ? 1.8 : 1));
    partner.hp -= damage;
    partner.hurt();
    vfx.spawnDamageNumber(partner.x, partner.y - partner.size(60), crit ? 'crit' : 'normal', damage);
    vfx.spawnBurst(partner.x, partner.y - partner.size(125), 0xfff0c0, 8, 220);
    if (stop) vfx.triggerHitStop(stop);
    vfx.addTrauma(shake);
    if (partner.hp > 0) return partner.play('hit_react');
    partner.play('death');
    vfx.after(3, () => { partner.hp = PARTNER_HP; partner.elapsed = 0; partner.anim = 'idle'; });
  }

  destroy(): void {
    this.destroyed = true;
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    window.removeEventListener('blur', this.onBlur);
    // Before the assets are in, mount() finishes the clean-up itself.
    if (!this.ready) return;
    this.ready = false;
    this.vfx?.destroy();
    this.wardrobe.destroy();
    for (const f of [this.hero, this.partner]) f?.outfit.texture.destroy(true);
    this.app.destroy({ removeView: true, releaseGlobalResources: true }, { children: true });
  }
}
