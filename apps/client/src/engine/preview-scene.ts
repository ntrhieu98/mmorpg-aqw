// PixiJS v8 Phase 1 Visual Benchmark Engine:
// - 5-Layer HD Parallax (citadel-hub Square 1600x720)
// - Native Spine 4.3.16 Modular Paper-Doll Hero + GPU RecolorMaskShader
// - Shared Walkmesh Click-to-Move + WASD + Smooth Camera Pan & 100%/150%/200% Zoom Inspector
// - 1 vs 20 Hero Crowd Stress Benchmark + Slash MeshRope + Spell Burst + Hit-Stop + MSDF Numbers
import { Application, Assets, Container, Graphics, Sprite, type Texture } from 'pixi.js';
import {
  CITADEL_HUB_SQUARE_CELL,
  COLOR_PRESETS,
  GEAR_SET_PRESETS,
  PREVIEW_ITEMS,
  clampPointToWalkmesh,
  type CanonicalAnimation,
  type HeroAppearance,
} from '@aethelore/shared';
import { loadHeroAssetBundle, SpinePaperDollRig, type HeroAssetBundle } from '../spine/paperdoll-rig.js';
import { VfxEngine, type DamageKind } from './vfx-engine.js';
import { usePreviewStore } from '../store/preview-store.js';

const VIEW_W = 1280;
const VIEW_H = 720;
const HERO_SPEED = 320;

interface CrowdBot {
  rig: SpinePaperDollRig;
  x: number;
  y: number;
  tx: number;
  ty: number;
  waitSec: number;
}

export class PreviewScene {
  private app: Application | null = null;
  private bundle: HeroAssetBundle | null = null;
  private vfx: VfxEngine | null = null;
  private mainHero: SpinePaperDollRig | null = null;
  private crowdBots: CrowdBot[] = [];

  private readonly cell = CITADEL_HUB_SQUARE_CELL;
  private heroX = 800;
  private heroY = 610;
  private targetX = 800;
  private targetY = 610;
  private camX = 800;
  private camY = 360;
  private curZoom = 1;

  private keys = new Set<string>();
  private unsubs: Array<() => void> = [];
  private destroyed = false;

  private walkMarker: Graphics | null = null;
  private walkMarkerAge = 99;
  private walkmeshDebug: Graphics | null = null;
  private entitiesLayer: Container | null = null;
  private parallaxSprites: Array<{ sprite: Sprite; factorX: number }> = [];

  async mount(containerEl: HTMLElement): Promise<void> {
    const app = new Application();
    await app.init({
      width: VIEW_W,
      height: VIEW_H,
      background: '#111524',
      antialias: true,
      resolution: Math.min(window.devicePixelRatio || 1, 2),
      autoDensity: true,
      // Prefer WebGPU where available, automatically falls back to WebGL2 / Canvas
      preference: 'webgl',
    });

    if (this.destroyed) {
      app.destroy({ removeView: true, releaseGlobalResources: true });
      return;
    }

    this.app = app;
    containerEl.innerHTML = '';
    app.canvas.style.width = '100%';
    app.canvas.style.height = '100%';
    app.canvas.style.display = 'block';
    containerEl.appendChild(app.canvas);
    app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // 1. Load 5 Parallax Layers + Hero Spine 4.3 Asset Bundle
    const storeState = usePreviewStore.getState();
    const [layerTextures, bundle] = await Promise.all([
      Promise.all(this.cell.parallaxLayers.map((l) => Assets.load<Texture>(l.src))),
      loadHeroAssetBundle(storeState.appearance.colors, true),
    ]);

    if (this.destroyed) return;
    this.bundle = bundle;

    // 2. Build Layered Scene Graph
    const cameraRoot = new Container();
    const backParallax = new Container();
    const entitiesLayer = new Container();
    entitiesLayer.sortableChildren = true;
    const frontParallax = new Container();

    this.entitiesLayer = entitiesLayer;
    const vfx = new VfxEngine(app.renderer, this.cell);
    this.vfx = vfx;

    cameraRoot.addChild(backParallax, vfx.lightLayer, entitiesLayer, vfx.fxLayer, frontParallax, vfx.numberLayer);
    app.stage.addChild(cameraRoot);

    this.cell.parallaxLayers.forEach((layerDef, idx) => {
      const tex = layerTextures[idx]!;
      const sp = new Sprite(tex);
      sp.width = this.cell.stageWidth;
      sp.height = this.cell.stageHeight;
      sp.alpha = layerDef.alpha;
      if (layerDef.blendMode !== 'normal') sp.blendMode = layerDef.blendMode;
      const parent = layerDef.zOrder >= 10 ? frontParallax : backParallax;
      parent.addChild(sp);
      const factor = layerDef.zOrder >= 10 ? 1.14 : 1.0;
      this.parallaxSprites.push({ sprite: sp, factorX: factor });
    });

    // Optional walkmesh debug polygon
    const wm = new Graphics();
    const poly = this.cell.walkmesh;
    wm.moveTo(poly[0]![0], poly[0]![1]);
    for (let i = 1; i < poly.length; i++) wm.lineTo(poly[i]![0], poly[i]![1]);
    wm.closePath()
      .fill({ color: 0x3cf2a8, alpha: 0.16 })
      .stroke({ width: 3, color: 0x4effba, alpha: 0.85 });
    wm.visible = storeState.showWalkmesh;
    this.walkmeshDebug = wm;
    entitiesLayer.addChild(wm);

    // Click-to-move ground hit surface
    const hitArea = new Graphics().rect(0, 0, this.cell.stageWidth, this.cell.stageHeight).fill({ color: 0, alpha: 0.001 });
    hitArea.eventMode = 'static';
    hitArea.cursor = 'crosshair';
    hitArea.zIndex = -1000;
    entitiesLayer.addChild(hitArea);

    const marker = new Graphics();
    marker.visible = false;
    marker.zIndex = -999;
    this.walkMarker = marker;
    entitiesLayer.addChild(marker);

    hitArea.on('pointerdown', (ev) => {
      const local = ev.getLocalPosition(entitiesLayer);
      const clamped = clampPointToWalkmesh(local.x, local.y, this.cell.walkmesh);
      this.targetX = clamped.x;
      this.targetY = clamped.y;
      marker.clear();
      marker.ellipse(0, 0, 26, 9).stroke({ width: 3, color: 0xffe066 });
      marker.position.set(clamped.x, clamped.y);
      marker.visible = true;
      this.walkMarkerAge = 0;
    });

    // 3. Spawn Main Spine 4.3 Hero
    const hero = new SpinePaperDollRig(bundle, app.renderer, 'Aethelgard (You)', storeState.appearance, true);
    hero.root.position.set(this.heroX, this.heroY);
    hero.root.zIndex = this.heroY;
    entitiesLayer.addChild(hero.root);
    this.mainHero = hero;

    // 4. Bind Zustand subscriptions (ZERO React renders inside 60 FPS loop!)
    const unsub = usePreviewStore.subscribe((next, prev) => {
      if (next.appearance !== prev.appearance && this.mainHero) {
        const bakeMs = this.mainHero.applyAppearance(next.appearance);
        usePreviewStore.setState((s) => ({
          telemetry: { ...s.telemetry, recolorBakeMs: Number(bakeMs.toFixed(2)) },
        }));
      }
      if (next.crowdCount !== prev.crowdCount) {
        this.syncCrowdCount(next.crowdCount);
      }
      if (next.showWalkmesh !== prev.showWalkmesh && this.walkmeshDebug) {
        this.walkmeshDebug.visible = next.showWalkmesh;
      }
      if (next.shakeEnabled !== prev.shakeEnabled && this.vfx) {
        this.vfx.shakeEnabled = next.shakeEnabled;
      }
    });
    this.unsubs.push(unsub);

    // 5. Register imperative VFX & Animation commands for React HUD buttons
    usePreviewStore.getState().setCommands({
      playAnim: (anim, loop) => {
        this.mainHero?.playAnimation(anim, loop);
        usePreviewStore.getState().setActiveAnim(anim);
      },
      triggerSlash: () => {
        if (!this.mainHero || !this.vfx) return;
        const wep = PREVIEW_ITEMS[usePreviewStore.getState().appearance.weaponId];
        const trail = wep?.weaponTrailColor ?? '#ffd466';
        this.mainHero.playAnimation(Math.random() < 0.5 ? 'auto_attack_1' : 'auto_attack_2', false);
        this.vfx.spawnSlashRibbon(this.heroX, this.heroY, this.mainHero.getFacing(), trail, 1.05);
        this.vfx.spawnDamageNumber(this.heroX + this.mainHero.getFacing() * 96, this.heroY, 'normal', 410 + Math.floor(Math.random() * 140));
        this.vfx.addTrauma(0.24);
      },
      triggerSpell: () => {
        if (!this.mainHero || !this.vfx) return;
        const acc = usePreviewStore.getState().appearance.colors.acc;
        this.mainHero.playAnimation('cast_spell', false);
        this.vfx.spawnSpellBurst(this.heroX + this.mainHero.getFacing() * 140, this.heroY, acc);
        this.vfx.spawnDamageNumber(this.heroX + this.mainHero.getFacing() * 140, this.heroY, 'dot', 218);
        this.vfx.spawnDamageNumber(this.heroX, this.heroY - 24, 'mana', 22);
        this.vfx.addTrauma(0.32);
      },
      triggerCritShowcase: () => {
        if (!this.mainHero || !this.vfx) return;
        const wep = PREVIEW_ITEMS[usePreviewStore.getState().appearance.weaponId];
        this.mainHero.playAnimation('heavy_slam', false);
        this.mainHero.triggerHitFlash();
        this.vfx.triggerHitStop(0.045); // Authentic 45ms hit-stop!
        this.vfx.addTrauma(0.68);
        this.vfx.spawnSlashRibbon(this.heroX, this.heroY, this.mainHero.getFacing(), wep?.weaponTrailColor ?? '#ffd84d', 1.45);
        this.vfx.spawnSpellBurst(this.heroX + this.mainHero.getFacing() * 115, this.heroY, '#ffd84d');
        this.vfx.spawnDamageNumber(this.heroX + this.mainHero.getFacing() * 115, this.heroY, 'crit', 2485);
      },
      spawnNumber: (kind: DamageKind) => {
        this.vfx?.spawnDamageNumber(this.heroX + (this.mainHero?.getFacing() ?? 1) * 90, this.heroY, kind);
      },
      spawnAllNumbers: () => {
        if (!this.vfx) return;
        const kinds: DamageKind[] = ['normal', 'crit', 'heal', 'dot', 'mana', 'dodge'];
        kinds.forEach((k, idx) => {
          this.vfx!.spawnDamageNumber(this.heroX - 150 + idx * 62, this.heroY - (idx % 2) * 28, k);
        });
      },
      resetPosition: () => {
        this.heroX = 800;
        this.heroY = 610;
        this.targetX = 800;
        this.targetY = 610;
        this.mainHero?.playAnimation('idle', true);
      },
    });

    // Keyboard WASD listeners
    const onKeyDown = (e: KeyboardEvent) => {
      if (document.activeElement?.tagName === 'INPUT') return;
      this.keys.add(e.key.toLowerCase());
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    this.unsubs.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    });

    // 6. Main 60 FPS PixiJS Ticker
    let elapsed = 0;
    let telemetryTimer = 0;
    let frameSum = 0;
    let frameCount = 0;

    app.ticker.add((ticker) => {
      const dt = Math.min(ticker.deltaMS / 1000, 0.1);
      elapsed += dt;
      frameSum += ticker.deltaMS;
      frameCount += 1;

      const stateNow = usePreviewStore.getState();

      // Update VFX, Hit-Stop & Trauma Shake in real time
      vfx.update(dt, elapsed, this.cell.stageWidth, this.cell.stageHeight);
      const frozen = vfx.hitStopRemaining > 0;

      // WASD / Click-to-Move hero navigation clamped to Walkmesh polygon
      if (!frozen && this.mainHero) {
        const kx = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
        const ky = (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0) - (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0);

        let moving = false;
        if (kx !== 0 || ky !== 0) {
          const len = Math.hypot(kx, ky);
          const next = clampPointToWalkmesh(
            this.heroX + (kx / len) * HERO_SPEED * dt,
            this.heroY + (ky / len) * (HERO_SPEED * 0.65) * dt,
            this.cell.walkmesh,
          );
          if (Math.abs(next.x - this.heroX) > 0.2) this.mainHero.setFacing(next.x >= this.heroX ? 1 : -1);
          this.heroX = next.x;
          this.heroY = next.y;
          this.targetX = next.x;
          this.targetY = next.y;
          moving = true;
        } else {
          const dx = this.targetX - this.heroX;
          const dy = this.targetY - this.heroY;
          const dist = Math.hypot(dx, dy);
          if (dist > 3) {
            const step = Math.min(dist, HERO_SPEED * dt);
            this.heroX += (dx / dist) * step;
            this.heroY += (dy / dist) * step;
            if (Math.abs(dx) > 1) this.mainHero.setFacing(dx >= 0 ? 1 : -1);
            moving = true;
          }
        }

        this.mainHero.setBaseLoop(moving ? 'run' : 'idle');
        this.mainHero.root.position.set(this.heroX, this.heroY);
        this.mainHero.root.zIndex = this.heroY;
        this.mainHero.update(dt, false);
      } else if (this.mainHero) {
        this.mainHero.update(dt, true);
      }

      // Update crowd benchmark bots (when 20-hero mode active)
      for (const bot of this.crowdBots) {
        if (!frozen) {
          const dx = bot.tx - bot.x;
          const dy = bot.ty - bot.y;
          const dist = Math.hypot(dx, dy);
          if (dist > 4) {
            const step = Math.min(dist, 165 * dt);
            bot.x += (dx / dist) * step;
            bot.y += (dy / dist) * step;
            bot.rig.setFacing(dx >= 0 ? 1 : -1);
            bot.rig.setBaseLoop('walk');
          } else {
            bot.rig.setBaseLoop('idle');
            bot.waitSec -= dt;
            if (bot.waitSec <= 0) {
              const next = clampPointToWalkmesh(130 + Math.random() * 1340, 520 + Math.random() * 165, this.cell.walkmesh);
              bot.tx = next.x;
              bot.ty = next.y;
              bot.waitSec = 1.5 + Math.random() * 3.5;
            }
          }
          bot.rig.root.position.set(bot.x, bot.y);
          bot.rig.root.zIndex = bot.y;
        }
        bot.rig.update(dt, frozen);
      }

      // Walk marker fade
      if (this.walkMarker?.visible) {
        this.walkMarkerAge += dt;
        this.walkMarker.alpha = Math.max(0, 1 - this.walkMarkerAge / 0.45);
        this.walkMarker.scale.set(0.75 + this.walkMarkerAge * 0.9);
        if (this.walkMarkerAge >= 0.45) this.walkMarker.visible = false;
      }

      // Smooth Camera Follow + 100%/150%/200% Zoom Inspector + 5-Layer Parallax!
      const zoomLerp = 1 - Math.exp(-8 * dt);
      this.curZoom += (stateNow.zoom - this.curZoom) * zoomLerp;

      const desiredCamX = this.heroX;
      const desiredCamY = this.curZoom > 1.05 ? this.heroY - 74 : VIEW_H / 2;
      const camLerp = 1 - Math.exp(-9 * dt);
      this.camX += (desiredCamX - this.camX) * camLerp;
      this.camY += (desiredCamY - this.camY) * camLerp;

      const halfViewW = VIEW_W / (2 * this.curZoom);
      const halfViewH = VIEW_H / (2 * this.curZoom);
      const clampedCamX = Math.max(halfViewW, Math.min(this.cell.stageWidth - halfViewW, this.camX));
      const clampedCamY = Math.max(halfViewH, Math.min(this.cell.stageHeight - halfViewH, this.camY));

      cameraRoot.scale.set(this.curZoom);
      cameraRoot.position.set(
        VIEW_W / 2 - clampedCamX * this.curZoom + vfx.shakeOffsetX,
        VIEW_H / 2 - clampedCamY * this.curZoom + vfx.shakeOffsetY,
      );

      // True multi-depth horizontal Parallax offset relative to center of cell
      const camOffsetFromCenter = clampedCamX - this.cell.stageWidth / 2;
      for (const layer of this.parallaxSprites) {
        layer.sprite.x = camOffsetFromCenter * (1 - layer.factorX);
      }

      // Throttled 4 Hz telemetry push to Zustand (never stalls 60 FPS loop!)
      telemetryTimer += dt;
      if (telemetryTimer >= 0.25) {
        const avgMs = frameSum / Math.max(1, frameCount);
        usePreviewStore.getState().setTelemetry({
          fps: Math.round(1000 / Math.max(1, avgMs)),
          frameTimeMs: Number(avgMs.toFixed(1)),
          backend: app.renderer.name,
          heroCount: 1 + this.crowdBots.length,
          recolorBakeMs: Number((this.mainHero?.lastBakeMs ?? 0).toFixed(2)),
          canvasSize: [app.canvas.width, app.canvas.height],
          heroPos: [Math.round(this.heroX), Math.round(this.heroY)],
        });
        telemetryTimer = 0;
        frameSum = 0;
        frameCount = 0;
      }
    });

    // Expose read-only benchmark handles for automated visual verification
    Object.assign(window, {
      app,
      __preview: {
        getState: () => ({
          telemetry: usePreviewStore.getState().telemetry,
          appearance: usePreviewStore.getState().appearance,
          zoom: usePreviewStore.getState().zoom,
          crowdCount: usePreviewStore.getState().crowdCount,
        }),
        store: usePreviewStore,
      },
    });
  }

  private syncCrowdCount(targetCount: 1 | 20): void {
    if (!this.app || !this.bundle || !this.entitiesLayer) return;
    if (targetCount === 1) {
      for (const b of this.crowdBots) b.rig.destroy();
      this.crowdBots = [];
      return;
    }

    const needed = targetCount - 1 - this.crowdBots.length;
    const names = [
      'Lyra', 'Rowan', 'Kael', 'Vesper', 'Orin', 'Sera', 'Darius', 'Nyx', 'Garrick', 'Talia',
      'Bram', 'Isolde', 'Maren', 'Corvus', 'Elara', 'Thane', 'Sylva', 'Riven', 'Astrid',
    ];
    for (let i = 0; i < needed; i++) {
      const preset = GEAR_SET_PRESETS[i % GEAR_SET_PRESETS.length]!;
      const palette = COLOR_PRESETS[i % COLOR_PRESETS.length]!;
      const appearance: HeroAppearance = {
        bodyType: i % 2 === 0 ? 'A' : 'B',
        armorId: preset.armorId,
        helmId: i % 4 === 0 ? null : preset.helmId,
        capeId: preset.capeId,
        weaponId: preset.weaponId,
        petId: i % 3 === 0 ? preset.petId : null,
        showHelm: i % 4 !== 0,
        showCape: true,
        showPet: i % 3 === 0,
        colors: { ...palette.colors },
      };
      const rig = new SpinePaperDollRig(this.bundle, this.app.renderer, names[i] || `Hero${i + 2}`, appearance, false);
      const pos = clampPointToWalkmesh(130 + ((i + 1) * 72) % 1340, 520 + (i % 4) * 42, this.cell.walkmesh);
      rig.root.position.set(pos.x, pos.y);
      rig.root.zIndex = pos.y;
      if (i % 5 === 0) rig.playAnimation('emote_dance', true);
      this.entitiesLayer.addChild(rig.root);
      this.crowdBots.push({ rig, x: pos.x, y: pos.y, tx: pos.x, ty: pos.y, waitSec: 1 + Math.random() * 3 });
    }
  }

  destroy(): void {
    this.destroyed = true;
    usePreviewStore.getState().setCommands(null);
    for (const u of this.unsubs) u();
    this.unsubs = [];
    for (const b of this.crowdBots) b.rig.destroy();
    this.crowdBots = [];
    this.mainHero?.destroy();
    this.vfx?.destroy();
    this.bundle?.destroy();
    this.app?.destroy({ removeView: true, releaseGlobalResources: true });
    this.app = null;
  }
}
