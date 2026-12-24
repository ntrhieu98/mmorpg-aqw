// High-Craft HD Character Rig with real-time 6-channel GPU RecolorMaskShader:
// Renders one HD Flash-cel hero illustration per gear set preset with pixel-aligned HSV recolor masks, hit-flash & prestige
// ground aura ring. Heroes listed in ./rigs move on a skeleton; the others are one flat picture with procedural curves.
import {
  AlphaFilter,
  Assets,
  Container,
  Graphics,
  RenderTexture,
  Sprite,
  Text,
  TextStyle,
  type Renderer,
  type Texture,
} from 'pixi.js';
import {
  GEAR_SET_PRESETS,
  gearSetForAppearance,
  type CanonicalAnimation,
  type HeroAppearance,
  type HeroColors,
} from '@aethelore/shared';
import { AtlasRecolorBaker, createHitFlashFilter, setHitFlashAmount } from './recolor-shader.js';
import { HERO_PARTS } from './rigs/hero-parts.js';
import { HERO_RIGS, modularRig } from './rigs/index.js';
import { SkeletalHero } from './skeletal-hero.js';
import type { RigData } from './skeleton.js';

/** Key of the baked parts atlas, next to the gear set keys. */
const MODULAR = 'modular';
const MODULAR_HEIGHT = 186;
const DEATH_SECONDS = 0.7;
/** After this long a death may be ended by setBaseLoop (the hero respawned). */
const DEATH_HOLD_SECONDS = 1.5;

interface HdHeroSet {
  /** The hero picture, or the atlas of its layers when it has a rig. */
  diffuse: Texture;
  rig: RigData | undefined;
  baker: AtlasRecolorBaker;
  displayHeight: number;
}

export interface HeroAssetBundle {
  /** Keyed by GearSetPreset.heroKey. */
  sets: Record<string, HdHeroSet>;
  /** Parts of the paper-doll items, or null where heroes still wear whole-set art. */
  modular: HdHeroSet | null;
  baker: AtlasRecolorBaker;
  destroy: () => void;
}

async function loadSet(heroKey: string, rig: RigData | undefined, displayHeight: number, colors: HeroColors): Promise<HdHeroSet> {
  const [diffuse, mask] = await Promise.all([
    Assets.load<Texture>(rig?.diffuse ?? `/assets/heroes/${heroKey}_diffuse.png`),
    Assets.load<Texture>(rig?.mask ?? `/assets/heroes/${heroKey}_mask.png`),
  ]);
  mask.source.scaleMode = 'nearest';
  return { diffuse, rig, baker: new AtlasRecolorBaker(diffuse, mask, colors), displayHeight };
}

/** `withParts` turns on mixing items; only /preview does until the pilot art is approved. */
export async function loadHeroAssetBundle(initialColors: HeroColors, withParts = false): Promise<HeroAssetBundle> {
  const [entries, modular] = await Promise.all([
    Promise.all(
      GEAR_SET_PRESETS.map(
        async ({ heroKey, displayHeight }) =>
          [heroKey, await loadSet(heroKey, HERO_RIGS[heroKey], displayHeight, initialColors)] as const,
      ),
    ),
    withParts ? loadSet(MODULAR, HERO_PARTS, MODULAR_HEIGHT, initialColors) : null,
  ]);
  return {
    sets: Object.fromEntries(entries),
    modular,
    baker: entries[0]![1].baker,
    destroy() {
      for (const [, set] of entries) set.baker.destroy();
      modular?.baker.destroy();
    },
  };
}

export class SpinePaperDollRig {
  readonly root: Container;
  private readonly spritePivot: Container;
  private readonly heroSprite: Sprite;
  private readonly auraRing: Graphics;
  private readonly shadowGfx: Graphics;
  private readonly nameplate: Text;
  private readonly bundle: HeroAssetBundle;
  private readonly renderer: Renderer;
  private readonly hitFlashFilter;
  /** One baked picture per set this hero has worn, created on first use. */
  private readonly baked = new Map<string, { texture: RenderTexture; colors: string }>();
  private readonly skeletons = new Map<RigData, SkeletalHero>();
  /** The skeleton of the current gear set, or null while the flat sprite is shown. */
  private skeletal: SkeletalHero | null = null;
  private readonly fadeFilter = new AlphaFilter();
  /** Which filters the skeleton view carries; -1 forces them to be set again. */
  private filterKey = -1;

  private currentBaseLoop: CanonicalAnimation = 'idle';
  private activeOneShot: CanonicalAnimation | null = null;
  private oneShotElapsed = 0;
  private oneShotDuration = 0;
  private loopTime = 0;
  private hitFlash = 0;
  private facing: 1 | -1 = 1;
  private bodyScaleY = 1;
  private bodyScaleX = 1;
  lastBakeMs = 0;

  constructor(
    bundle: HeroAssetBundle,
    renderer: Renderer,
    name: string,
    appearance: HeroAppearance,
    isMainHero = false,
  ) {
    this.bundle = bundle;
    this.renderer = renderer;
    this.root = new Container();

    this.shadowGfx = new Graphics();
    // Stacked ellipses give the soft edge without a blur filter.
    for (const k of [1.15, 1, 0.85, 0.7]) this.shadowGfx.ellipse(0, 2, 46 * k, 11 * k).fill({ color: 0x090612, alpha: 0.18 });
    this.root.addChild(this.shadowGfx);

    this.auraRing = new Graphics();
    this.auraRing.blendMode = 'add';
    this.root.addChild(this.auraRing);

    this.spritePivot = new Container();
    this.heroSprite = new Sprite();
    this.heroSprite.anchor.set(0.5, 0.96);
    this.spritePivot.addChild(this.heroSprite);
    this.root.addChild(this.spritePivot);

    this.hitFlashFilter = createHitFlashFilter();

    this.nameplate = new Text({
      text: name,
      style: new TextStyle({
        fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
        fontSize: isMainHero ? 14.5 : 13,
        fontWeight: '800',
        fill: isMainHero ? '#ffe06b' : '#f2f5ff',
        stroke: { color: '#120f1c', width: 4.5, join: 'round' },
      }),
    });
    this.nameplate.anchor.set(0.5, 1);
    this.nameplate.position.set(0, -214);
    this.root.addChild(this.nameplate);

    this.applyAppearance(appearance);
  }

  setFacing(dir: 1 | -1): void {
    this.facing = dir;
  }

  getFacing(): 1 | -1 {
    return this.facing;
  }

  setName(name: string): void {
    this.nameplate.text = name;
  }

  applyAppearance(appearance: HeroAppearance): number {
    const outfit = this.bundle.modular && modularRig(appearance);
    // shortcut: each hero bakes the atlas of all parts, load and bake per item once there are more than the pilot's 8.
    const heroKey = outfit ? MODULAR : gearSetForAppearance(appearance).heroKey;
    const setMeta = outfit ? this.bundle.modular! : this.bundle.sets[heroKey]!;
    const rig = outfit ?? setMeta.rig;
    const cKey = JSON.stringify(appearance.colors);

    let baked = this.baked.get(heroKey);
    if (!baked) {
      const { width, height } = setMeta.diffuse;
      baked = { texture: RenderTexture.create({ width, height, resolution: 1 }), colors: '' };
      this.baked.set(heroKey, baked);
    }
    if (baked.colors !== cKey) {
      baked.colors = cKey;
      this.lastBakeMs = setMeta.baker.bake(this.renderer, appearance.colors, baked.texture);
    }

    let skeletal: SkeletalHero | null = null;
    if (rig) {
      skeletal = this.skeletons.get(rig) ?? null;
      if (!skeletal) {
        skeletal = new SkeletalHero(rig, baked.texture);
        this.skeletons.set(rig, skeletal);
      }
    }
    if (skeletal !== this.skeletal) {
      if (this.skeletal) this.spritePivot.removeChild(this.skeletal.view);
      if (skeletal) this.spritePivot.addChild(skeletal.view);
      this.skeletal = skeletal;
      this.filterKey = -1;
      this.heroSprite.visible = !skeletal;
      this.spritePivot.position.set(0, 0);
      this.spritePivot.rotation = 0;
    }
    if (!skeletal) this.heroSprite.texture = baked.texture;
    const baseFit = setMeta.displayHeight / Math.max(1, rig?.height ?? setMeta.diffuse.height);
    this.bodyScaleX = baseFit * (appearance.bodyType === 'B' ? 0.93 : 1.0);
    this.bodyScaleY = baseFit * (appearance.bodyType === 'B' ? 0.96 : 1.0);
    this.nameplate.position.set(0, -(setMeta.displayHeight + 10));

    const accHex = Number.parseInt(appearance.colors.acc.replace('#', ''), 16) || 0x4ce8ff;
    this.auraRing.clear();
    this.auraRing
      .ellipse(0, 2, setMeta.displayHeight > 220 ? 58 : 48, 16)
      .stroke({ width: 2.5, color: accHex, alpha: 0.44 });

    return this.lastBakeMs;
  }

  setBaseLoop(anim: CanonicalAnimation): void {
    this.currentBaseLoop = anim;
    // The scenes stop calling this while a player is dead, so a later call means they are up again.
    if (this.activeOneShot === 'death' && this.oneShotElapsed >= DEATH_HOLD_SECONDS) {
      this.activeOneShot = null;
    }
  }

  playAnimation(anim: CanonicalAnimation, loop: boolean): void {
    if (loop) {
      this.currentBaseLoop = anim;
      this.activeOneShot = null;
      return;
    }
    this.activeOneShot = anim;
    this.oneShotElapsed = 0;
    this.oneShotDuration =
      anim === 'death'
        ? 999
        : anim === 'heavy_slam'
          ? 0.62
          : anim === 'cast_spell'
            ? 0.52
            : anim === 'dodge_back'
              ? 0.34
              : anim === 'hit_react'
                ? 0.28
                : anim === 'emote_wave'
                  ? 0.85
                  : 0.42;
  }

  triggerHitFlash(): void {
    this.hitFlash = 1;
    this.heroSprite.filters = [this.hitFlashFilter];
    this.filterKey = -1;
    setHitFlashAmount(this.hitFlashFilter, 1);
  }

  update(dt: number, freezeAnim = false): void {
    if (!freezeAnim) {
      this.loopTime += dt;
      if (this.activeOneShot) {
        this.oneShotElapsed += dt;
        if (this.oneShotElapsed >= this.oneShotDuration) {
          this.activeOneShot = null;
        }
      }
    }

    const t = this.loopTime;
    const anim = this.activeOneShot ?? this.currentBaseLoop;
    if (this.skeletal) {
      this.updateSkeletal(this.skeletal, anim, freezeAnim ? 0 : dt);
      this.updateEffects(dt, t);
      return;
    }
    let ox = 0, oy = 0, rot = 0, sx = 1, sy = 1;

    if (anim === 'idle') {
      const b = Math.sin(t * 2.8);
      sy = 1 + b * 0.018;
      sx = 1 - b * 0.012;
    } else if (anim === 'walk' || anim === 'run') {
      const freq = anim === 'run' ? 14 : 9;
      const bounce = Math.abs(Math.sin(t * freq));
      oy = -bounce * (anim === 'run' ? 11 : 6);
      rot = (anim === 'run' ? 0.11 : 0.05) + Math.sin(t * freq) * 0.035;
      sy = 0.98 + bounce * 0.04;
      sx = 1.02 - bounce * 0.03;
    } else if (anim === 'auto_attack_1' || anim === 'auto_attack_2') {
      const p = Math.min(1, this.oneShotElapsed / Math.max(0.01, this.oneShotDuration));
      const arc = p < 0.3 ? -p / 0.3 : p < 0.58 ? 1 - (p - 0.3) * 0.4 : Math.max(0, 1 - (p - 0.58) / 0.42);
      ox = (p < 0.3 ? -14 : 34) * Math.sin(Math.min(1, p * 1.4) * Math.PI);
      rot = (p < 0.3 ? -0.14 : 0.22) * arc;
      sx = 1 + 0.08 * Math.abs(arc);
      sy = 1 - 0.04 * Math.abs(arc);
    } else if (anim === 'cast_spell') {
      const p = Math.min(1, this.oneShotElapsed / Math.max(0.01, this.oneShotDuration));
      const lift = Math.sin(p * Math.PI);
      oy = -lift * 16;
      sy = 1 + lift * 0.045;
      sx = 1 - lift * 0.02;
    } else if (anim === 'heavy_slam') {
      const p = Math.min(1, this.oneShotElapsed / Math.max(0.01, this.oneShotDuration));
      if (p < 0.45) {
        const up = p / 0.45;
        oy = -Math.sin(up * Math.PI * 0.5) * 44;
        rot = -0.18 * up;
        ox = -12 * up;
      } else {
        const slam = (p - 0.45) / 0.55;
        oy = -44 * Math.max(0, 1 - slam * 2.4);
        ox = 44 * Math.sin(slam * Math.PI);
        rot = 0.28 * Math.sin(slam * Math.PI);
        sx = 1 + 0.12 * Math.sin(slam * Math.PI);
        sy = 1 - 0.08 * Math.sin(slam * Math.PI);
      }
    } else if (anim === 'dodge_back') {
      const p = Math.min(1, this.oneShotElapsed / Math.max(0.01, this.oneShotDuration));
      const s = Math.sin(p * Math.PI);
      ox = -38 * s;
      rot = -0.22 * s;
      oy = -10 * s;
    } else if (anim === 'hit_react') {
      const p = Math.min(1, this.oneShotElapsed / Math.max(0.01, this.oneShotDuration));
      const s = Math.sin(p * Math.PI);
      ox = -14 * s;
      rot = -0.12 * s;
    } else if (anim === 'death') {
      const p = Math.min(1, this.oneShotElapsed / 0.55);
      rot = -1.42 * p;
      oy = 18 * p;
      this.heroSprite.alpha = Math.max(0.45, 1 - p * 0.5);
    } else if (anim === 'emote_dance') {
      oy = -Math.abs(Math.sin(t * 7.5)) * 12;
      rot = Math.sin(t * 7.5) * 0.12;
      sx = 1 + Math.sin(t * 15) * 0.04;
    } else if (anim === 'emote_wave') {
      const p = Math.min(1, this.oneShotElapsed / Math.max(0.01, this.oneShotDuration));
      oy = -Math.abs(Math.sin(p * Math.PI * 3)) * 10;
      rot = Math.sin(p * Math.PI * 4) * 0.08;
    }

    if (anim !== 'death') this.heroSprite.alpha = 1;

    this.spritePivot.position.set(ox * this.facing, oy);
    this.spritePivot.rotation = rot * this.facing;
    this.heroSprite.scale.set(this.facing * this.bodyScaleX * sx, this.bodyScaleY * sy);
    this.updateEffects(dt, t);
  }

  private updateSkeletal(skeletal: SkeletalHero, anim: CanonicalAnimation, dt: number): void {
    const dead = anim === 'death';
    skeletal.update(
      anim,
      this.oneShotElapsed,
      dead ? DEATH_SECONDS : Math.max(0.01, this.oneShotDuration),
      dt,
      this.root.x,
      this.root.y,
      this.facing,
      this.bodyScaleY,
    );
    const view = skeletal.view;
    view.scale.set(this.facing * this.bodyScaleX, this.bodyScaleY);

    // The corpse fades as one picture: per-layer alpha would show the parts through each other.
    const alpha = dead ? Math.max(0.5, 1 - (this.oneShotElapsed / DEATH_SECONDS) * 0.5) : 1;
    this.fadeFilter.alpha = alpha;
    const flashing = this.hitFlash > 0;
    const key = (flashing ? 1 : 0) + (alpha < 1 ? 2 : 0);
    if (key !== this.filterKey) {
      this.filterKey = key;
      view.filters = [...(flashing ? [this.hitFlashFilter] : []), ...(alpha < 1 ? [this.fadeFilter] : [])];
    }
  }

  private updateEffects(dt: number, t: number): void {
    this.auraRing.alpha = 0.72 + Math.sin(t * 3.5) * 0.22;

    if (this.hitFlash > 0) {
      this.hitFlash = Math.max(0, this.hitFlash - dt * 11.5);
      if (this.hitFlash <= 0.01) {
        this.hitFlash = 0;
        this.heroSprite.filters = null;
      } else {
        setHitFlashAmount(this.hitFlashFilter, this.hitFlash);
      }
    }
  }

  destroy(): void {
    this.root.destroy({ children: true });
    this.hitFlashFilter.destroy();
    this.fadeFilter.destroy();
    for (const skeletal of this.skeletons.values()) {
      // Views of sets not being worn are detached, so the root did not destroy them.
      if (!skeletal.view.destroyed) skeletal.view.destroy();
    }
    for (const { texture } of this.baked.values()) texture.destroy(true);
  }
}
