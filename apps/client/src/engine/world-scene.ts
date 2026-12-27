// Live PixiJS v8 MMORPG World Scene:
// - Dynamically loads all 5 Biome 5-Layer HD WebP Parallax backdrops
// - Renders ALL players in the active Cell with Spine 4.3 SpinePaperDollRig + GPU RecolorMaskShader
// - Renders Inked-Vector Monsters, 3-Phase Raid Boss Malakor, NPCs, Exit Portals & Telegraphs
// - Consumes server combat_event stream directly for MeshRope Slash, Spell Bursts, 45ms Hit-Stop, Micro-Shake & 6-Color Damage Numbers
import { Application, Container, Graphics, Sprite, type Text } from 'pixi.js';
import {
  CITADEL_HUB_SQUARE_CELL,
  WORLD_MAPS,
  clampPointToWalkmesh,
  type CanonicalAnimation,
  type CellDef,
} from '@aethelore/shared';
import { loadHeroAssetBundle, SpinePaperDollRig, type HeroAssetBundle } from '../spine/paperdoll-rig.js';
import { STRIKE_SECONDS } from '../spine/humanoid-animations.js';
import { playSkillVfx, type Pt } from './skill-vfx.js';
import { VfxEngine, type DamageKind } from './vfx-engine.js';
import { WalkMotion } from './walk-motion.js';
import { assetCache } from './asset-cache.js';
import {
  createExitPortalSprite,
  createMonsterSprite,
  createNpcSprite,
  createTelegraphSprite,
  preloadEntityTextures,
  type MonsterSpriteHandle,
} from './entity-sprites.js';
import { useGameStore, type SyncedPlayer } from '../store/game-store.js';
import { npcMarker } from '../ui/quests/quest-state.js';
import { gameClient, type CombatEventPayload } from '../net/game-client.js';

/** Visible stage width follows the window's shape between these, so art is never stretched. */
const MIN_VIEW_W = 640;
const VIEW_H = 720;
const STAGE_W = 1600;
const STAGE_H = 720;

const BIOME_PARALLAX_FACTORS = [1.0, 0.96, 1.0, 1.0, 1.14] as const;

function parallaxPathsForMap(mapId: string): string[] {
  if (mapId === 'citadel-hub') {
    return CITADEL_HUB_SQUARE_CELL.parallaxLayers.map((l) => l.src);
  }
  return [
    `/assets/maps/${mapId}/l0_sky.webp`,
    `/assets/maps/${mapId}/l1_far.webp`,
    `/assets/maps/${mapId}/l2_mid.webp`,
    `/assets/maps/${mapId}/l3_ground.webp`,
    `/assets/maps/${mapId}/l4_atmo.webp`,
  ];
}

interface PlayerVisual {
  rig: SpinePaperDollRig;
  walk: WalkMotion;
  x: number;
  y: number;
  lastAnim: string;
  appearanceKey: string;
}

export class WorldScene {
  private app: Application | null = null;
  private bundle: HeroAssetBundle | null = null;
  private vfx: VfxEngine | null = null;

  private cameraRoot = new Container();
  private backParallax = new Container();
  private propsLayer = new Container();
  private entitiesLayer = new Container();
  private frontParallax = new Container();
  private telegraphLayer = new Container();

  private parallaxSprites: Array<{ sprite: Sprite; factorX: number }> = [];
  private playerVisuals = new Map<string, PlayerVisual>();
  private npcVisuals: Array<ReturnType<typeof createNpcSprite>> = [];
  private monsterVisuals = new Map<string, MonsterSpriteHandle>();
  private telegraphVisuals = new Map<string, Container>();
  private walkMarker: Graphics | null = null;
  private walkMarkerAge = 99;

  private activeMapId = '';
  private activeCellId = '';
  private camX = 800;
  private viewW = 1280;
  private destroyed = false;
  private keys = new Set<string>();
  private lastWasdSendMs = 0;
  /** Direction of the last keyboard order; empty when no key is held. */
  private wasdDir = '';
  private drawCallsThisFrame = 0;
  private lastFrameDrawCalls = 0;
  private unsubs: Array<() => void> = [];

  async mount(containerEl: HTMLElement): Promise<void> {
    const app = new Application();
    await app.init({
      width: this.viewW,
      height: VIEW_H,
      background: '#111524',
      antialias: true,
      preference: 'webgl',
    });

    if (this.destroyed) {
      app.destroy({ removeView: true, releaseGlobalResources: true });
      return;
    }

    this.app = app;
    containerEl.innerHTML = '';
    app.canvas.style.display = 'block';
    containerEl.appendChild(app.canvas);
    app.canvas.addEventListener('contextmenu', (e) => e.preventDefault());

    // Fills the window without distortion, and draws at its pixel count or text looks blurred
    const sizeObserver = new ResizeObserver(() => {
      const { clientWidth: w, clientHeight: h } = containerEl;
      if (!w || !h) return;
      this.viewW = Math.round(Math.max(MIN_VIEW_W, Math.min(STAGE_W, (VIEW_H * w) / h)));
      const scale = Math.min(w / this.viewW, h / VIEW_H);
      app.canvas.style.width = `${this.viewW * scale}px`;
      app.canvas.style.height = `${VIEW_H * scale}px`;
      app.renderer.resize(this.viewW, VIEW_H, Math.min(2, Math.max(1, scale * (window.devicePixelRatio || 1))));
    });
    sizeObserver.observe(containerEl);
    this.unsubs.push(() => sizeObserver.disconnect());

    // Instrument WebGL drawElements/drawArrays for live draw-call telemetry (zero render overhead)
    const gl = (app.renderer as unknown as { gl?: WebGL2RenderingContext }).gl;
    if (gl && !(gl as unknown as { __aetheloreHooked?: boolean }).__aetheloreHooked) {
      (gl as unknown as { __aetheloreHooked?: boolean }).__aetheloreHooked = true;
      const origDrawElements = gl.drawElements.bind(gl);
      const origDrawArrays = gl.drawArrays.bind(gl);
      gl.drawElements = ((...args: Parameters<WebGL2RenderingContext['drawElements']>) => {
        this.drawCallsThisFrame += 1;
        return origDrawElements(...args);
      }) as WebGL2RenderingContext['drawElements'];
      gl.drawArrays = ((...args: Parameters<WebGL2RenderingContext['drawArrays']>) => {
        this.drawCallsThisFrame += 1;
        return origDrawArrays(...args);
      }) as WebGL2RenderingContext['drawArrays'];
    }

    this.entitiesLayer.sortableChildren = true;

    // Load shared Spine 4.3 hero atlas + GPU RecolorMaskShader baker + 2x HD entity textures once
    const [loadedBundle] = await Promise.all([
      loadHeroAssetBundle({
        base: '#b8293d',
        trim: '#e2b548',
        acc: '#3ec6ff',
        hair: '#2a1d17',
        skin: '#f2c7a4',
        eye: '#38bdf8',
      }),
      preloadEntityTextures(),
    ]);
    this.bundle = loadedBundle;
    if (this.destroyed) return;

    this.vfx = new VfxEngine(app.renderer, CITADEL_HUB_SQUARE_CELL);
    this.cameraRoot.addChild(
      this.backParallax,
      this.vfx.lightLayer,
      this.propsLayer,
      this.telegraphLayer,
      this.entitiesLayer,
      this.vfx.fxLayer,
      this.frontParallax,
      this.vfx.numberLayer,
    );
    app.stage.addChild(this.cameraRoot);

    // Click-to-move ground plane, under everything else so NPCs and doors get their own clicks
    const hitArea = new Graphics().rect(0, 0, STAGE_W, VIEW_H).fill({ color: 0, alpha: 0.001 });
    hitArea.eventMode = 'static';
    hitArea.cursor = 'crosshair';
    app.stage.addChildAt(hitArea, 0);

    const marker = new Graphics();
    marker.visible = false;
    marker.zIndex = -999;
    this.walkMarker = marker;
    this.entitiesLayer.addChild(marker);

    hitArea.on('pointerdown', (ev) => {
      const s = useGameStore.getState();
      const mapDef = WORLD_MAPS[s.mapId];
      const cellDef = mapDef?.cells[s.cellId];
      if (!cellDef) return;
      const local = ev.getLocalPosition(this.entitiesLayer);
      const clamped = clampPointToWalkmesh(local.x, local.y, cellDef.walkmesh);
      this.walkMe(clamped);
      marker.clear();
      marker.ellipse(0, 0, 24, 8).stroke({ width: 3, color: 0xffe066 });
      marker.position.set(clamped.x, clamped.y);
      marker.visible = true;
      this.walkMarkerAge = 0;
    });

    // Subscribe to combat events directly (zero React re-render overhead!)
    this.unsubs.push(gameClient.onCombatEvent((ev) => this.handleCombatEvent(ev)));

    // Subscribe to map/cell transitions
    this.unsubs.push(
      useGameStore.subscribe((next, prev) => {
        if (next.privateData !== prev.privateData) this.refreshQuestMarkers();
        if (next.mapId !== this.activeMapId || next.cellId !== this.activeCellId) {
          void this.loadMapAndCell(next.mapId, next.cellId);
        }
      }),
    );

    const initial = useGameStore.getState();
    await this.loadMapAndCell(initial.mapId, initial.cellId);

    // Keyboard controls (WASD, 1-6 Skills, Tab Target, Esc Clear/Close, R Rest)
    const onKeyDown = (e: KeyboardEvent) => {
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') {
        if (e.key === 'Escape') (document.activeElement as HTMLElement).blur();
        return;
      }
      const key = e.key.toLowerCase();
      this.keys.add(key);

      if (key >= '1' && key <= '6') {
        gameClient.sendIntent({ type: 'cast_skill', slot: Number(key) });
      } else if (e.key === 'Tab') {
        e.preventDefault();
        this.cycleTarget();
      } else if (e.key === 'Escape') {
        const st = useGameStore.getState();
        if (st.activeModal) st.setModal(null);
        else gameClient.sendIntent({ type: 'select_target', targetId: null });
      } else if (key === 'r') {
        gameClient.sendIntent({ type: 'rest' });
      } else if (key === 'm') {
        const st = useGameStore.getState();
        st.setModal(st.activeModal === 'world_map' ? null : 'world_map');
      } else if (key === 'i') {
        const st = useGameStore.getState();
        st.setModal(st.activeModal === 'inventory_bank' ? null : 'inventory_bank');
      } else if (e.key === 'F3') {
        e.preventDefault();
        useGameStore.getState().togglePerfOverlay();
      }
    };
    const onKeyUp = (e: KeyboardEvent) => this.keys.delete(e.key.toLowerCase());
    // A key released in another window never reports it
    const onBlur = () => this.keys.clear();
    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    this.unsubs.push(() => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
    });

    // 60 FPS Main Render & Interpolation Loop
    let elapsed = 0;
    let fpsTimer = 0;
    let fpsFrames = 0;
    const frameSamples: number[] = [];

    app.ticker.add((ticker) => {
      this.lastFrameDrawCalls = this.drawCallsThisFrame;
      this.drawCallsThisFrame = 0;

      const dt = Math.min(ticker.deltaMS / 1000, 0.1);
      elapsed += dt;
      fpsTimer += dt;
      fpsFrames += 1;
      frameSamples.push(ticker.deltaMS);
      if (frameSamples.length > 120) frameSamples.shift();

      const store = useGameStore.getState();
      this.vfx?.update(dt, elapsed, STAGE_W, STAGE_H);
      const frozen = (this.vfx?.hitStopRemaining ?? 0) > 0;

      this.syncPlayersVisuals(store.players, store.mySessionId, dt, frozen);
      // After the sync, so that an order never starts from where the hero was before a respawn or a portal
      this.processWasdInput(store.players[store.mySessionId ?? ''], store.mapId, store.cellId);
      this.syncMonstersVisuals(store.monsters, store.players[store.mySessionId ?? '']?.targetId ?? '', dt, frozen, elapsed);
      for (const npc of this.npcVisuals) npc.update(frozen ? 0 : dt);
      this.syncTelegraphsVisuals(store.telegraphs, elapsed);

      // Walk marker decay
      if (this.walkMarker?.visible) {
        this.walkMarkerAge += dt;
        this.walkMarker.alpha = Math.max(0, 1 - this.walkMarkerAge / 0.45);
        this.walkMarker.scale.set(0.8 + this.walkMarkerAge * 0.85);
        if (this.walkMarkerAge >= 0.45) this.walkMarker.visible = false;
      }

      // Smooth Camera Tracking + 5-Layer Parallax Scroll
      const meVis = store.mySessionId ? this.playerVisuals.get(store.mySessionId) : undefined;
      const desiredCamX = meVis ? meVis.x : 800;
      this.camX += (desiredCamX - this.camX) * (meVis?.walk.snapped ? 1 : 1 - Math.exp(-8 * dt));
      const clampedCamX = Math.max(this.viewW / 2, Math.min(STAGE_W - this.viewW / 2, this.camX));

      this.cameraRoot.position.set(
        this.viewW / 2 - clampedCamX + (this.vfx?.shakeOffsetX ?? 0),
        this.vfx?.shakeOffsetY ?? 0,
      );

      const camOffset = clampedCamX - STAGE_W / 2;
      for (const layer of this.parallaxSprites) {
        layer.sprite.x = camOffset * (1 - layer.factorX);
      }

      if (fpsTimer >= 0.5) {
        const sorted = [...frameSamples].sort((a, b) => a - b);
        const p50 = sorted[Math.floor(sorted.length * 0.5)] ?? 16.7;
        const p95 = sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))] ?? 16.7;
        const cache = assetCache.getStats();
        const perRigVramMb = (2048 * 1024 * 4 * this.playerVisuals.size) / (1024 * 1024);
        useGameStore.getState().setPerfStats({
          fps: Math.round(fpsFrames / fpsTimer),
          frameMsP50: Number(p50.toFixed(1)),
          frameMsP95: Number(p95.toFixed(1)),
          drawCalls: this.lastFrameDrawCalls,
          renderedRigs: this.playerVisuals.size,
          vramMb: Number((cache.estimatedVramMb + perRigVramMb).toFixed(1)),
          idbHits: cache.idbHits,
          httpFetches: cache.httpFetches,
          buildHash: cache.buildHash,
        });
        fpsTimer = 0;
        fpsFrames = 0;
      }
    });

    // Expose read-only E2E inspection handle for GATE 3/4 automated playtests & perf profiling
    Object.assign(window, {
      __game: {
        getState: () => {
          const s = useGameStore.getState();
          return {
            status: s.status,
            mySessionId: s.mySessionId,
            mapId: s.mapId,
            instanceKey: s.instanceKey,
            cellId: s.cellId,
            playerCount: Object.keys(s.players).length,
            players: s.players,
            monsters: s.monsters,
            telegraphs: s.telegraphs,
            privateData: s.privateData,
            fps: s.fps,
            perfStats: s.perfStats,
            cacheStats: assetCache.getStats(),
            renderedPlayerRigs: this.playerVisuals.size,
            renderedMonsters: this.monsterVisuals.size,
          };
        },
        client: gameClient,
        store: useGameStore,
      },
    });
  }

  private async loadMapAndCell(mapId: string, cellId: string): Promise<void> {
    if (!this.app) return;
    const mapChanged = mapId !== this.activeMapId;
    this.activeMapId = mapId;
    this.activeCellId = cellId;

    if (mapChanged) {
      const paths = parallaxPathsForMap(mapId);
      const textures = await assetCache.loadBiomeParallax(mapId, paths);
      if (this.destroyed || this.activeMapId !== mapId) return;

      this.backParallax.removeChildren().forEach((c) => c.destroy());
      this.frontParallax.removeChildren().forEach((c) => c.destroy());
      this.parallaxSprites = [];

      textures.forEach((tex, idx) => {
        const sp = new Sprite(tex);
        sp.width = STAGE_W;
        sp.height = STAGE_H;
        const parent = idx === 4 ? this.frontParallax : this.backParallax;
        if (idx === 4) sp.alpha = 0.78;
        parent.addChild(sp);
        this.parallaxSprites.push({ sprite: sp, factorX: BIOME_PARALLAX_FACTORS[idx] ?? 1.0 });
      });

      // Refresh biome lights cleanly
      if (this.vfx) {
        this.cameraRoot.removeChild(this.vfx.lightLayer, this.vfx.fxLayer, this.vfx.numberLayer);
        this.vfx.destroy();
        this.vfx = new VfxEngine(this.app.renderer, {
          ...CITADEL_HUB_SQUARE_CELL,
          lights: WORLD_MAPS[mapId]?.lights ?? [],
        });
        this.cameraRoot.addChildAt(this.vfx.lightLayer, 1);
        this.cameraRoot.addChildAt(this.vfx.fxLayer, 5);
        this.cameraRoot.addChild(this.vfx.numberLayer);
      }
    }

    // Rebuild interactive NPCs & Exit Portals for active Cell
    this.propsLayer.removeChildren().forEach((c) => c.destroy({ children: true }));
    this.npcVisuals = [];
    // The cell can change while the backdrop loads, so cellId may be stale here
    const cellDef = WORLD_MAPS[mapId]?.cells[this.activeCellId];
    if (!cellDef) return;

    for (const npc of cellDef.npcs) {
      const sp = createNpcSprite(npc.id, npc.name, npc.role, () => {
        gameClient.sendIntent({ type: 'npc_interact', npcId: npc.id });
      });
      sp.root.label = npc.id;
      sp.root.position.set(npc.x, npc.y);
      this.propsLayer.addChild(sp.root);
      this.npcVisuals.push(sp);
    }

    for (const exit of cellDef.exits) {
      const portal = createExitPortalSprite(exit.label, () => {
        gameClient.sendIntent({ type: 'cell_exit', exitId: exit.id });
      });
      portal.position.set(exit.x, exit.y);
      this.propsLayer.addChild(portal);
    }
    this.refreshQuestMarkers();
  }

  private refreshQuestMarkers(): void {
    const me = useGameStore.getState().privateData;
    const npcs = WORLD_MAPS[this.activeMapId]?.cells[this.activeCellId]?.npcs ?? [];
    for (const npc of npcs) {
      const badge = this.propsLayer.getChildByLabel(npc.id)?.getChildByLabel('badge') as Text | undefined;
      if (me && badge && npc.role === 'quest') badge.text = npcMarker(npc.id, me.level, me.quests, Date.now());
    }
  }

  private syncPlayersVisuals(
    players: Record<string, SyncedPlayer>,
    mySessionId: string | null,
    dt: number,
    frozen: boolean,
  ): void {
    if (!this.app || !this.bundle) return;

    // Remove players who left cell/room
    for (const [sid, vis] of this.playerVisuals.entries()) {
      if (!players[sid]) {
        this.entitiesLayer.removeChild(vis.rig.root);
        vis.rig.destroy();
        this.playerVisuals.delete(sid);
      }
    }

    const blocked = useGameStore.getState().social?.blocked ?? [];
    for (const [sid, p] of Object.entries(players)) {
      let vis = this.playerVisuals.get(sid);
      const appKey = JSON.stringify(p.appearance);
      const isMe = sid === mySessionId;
      const label = `${p.guildTag ? `[${p.guildTag}] ` : ''}${p.name}${isMe ? ' (You)' : ''}`;

      if (!vis) {
        const rig = new SpinePaperDollRig(
          this.bundle,
          this.app.renderer,
          label,
          p.appearance,
          isMe,
        );
        rig.root.position.set(p.x, p.y);
        rig.root.zIndex = p.y;
        rig.setFacing(p.facing);
        if (!isMe) {
          rig.root.eventMode = 'static';
          rig.root.cursor = 'pointer';
          rig.root.on('pointerdown', (e) => {
            e.stopPropagation();
            gameClient.sendIntent({ type: 'inspect_player', sessionId: sid });
          });
        }
        this.entitiesLayer.addChild(rig.root);
        vis = { rig, walk: new WalkMotion(p.x, p.y), x: p.x, y: p.y, lastAnim: p.anim, appearanceKey: appKey };
        this.playerVisuals.set(sid, vis);
      } else {
        if (vis.appearanceKey !== appKey) {
          vis.appearanceKey = appKey;
          vis.rig.applyAppearance(p.appearance);
        }
        vis.rig.setName(label);
        if (p.dead) vis.walk.cancelOrder();
        vis.walk.update(dt, p);
        vis.x = vis.walk.x;
        vis.y = vis.walk.y;
        vis.rig.root.position.set(vis.x, vis.y);
        vis.rig.root.zIndex = vis.y;
        vis.rig.setFacing(vis.walk.facing ?? p.facing);

        // The emote is in the shared room state, so hiding a blocked player's has to happen here
        const hidden = p.anim.startsWith('emote_') && blocked.some((b) => b.characterId === p.characterId);
        const anim = hidden ? 'idle' : p.anim;
        if (p.dead) {
          if (vis.lastAnim !== 'death') {
            vis.rig.playAnimation('death', false);
            vis.lastAnim = 'death';
          }
        } else if (anim !== vis.lastAnim && anim !== 'idle' && anim !== 'run') {
          const isLoopEmote = anim === 'emote_dance';
          vis.rig.playAnimation(anim as CanonicalAnimation, isLoopEmote);
          vis.lastAnim = anim;
        } else {
          vis.rig.setBaseLoop(vis.walk.moving ? 'run' : 'idle');
          if (anim === 'idle' || anim === 'run') vis.lastAnim = anim;
        }
      }

      vis.rig.update(dt, frozen);
    }
  }

  private syncMonstersVisuals(
    monsters: Record<string, ReturnType<typeof useGameStore.getState>['monsters'][string]>,
    selectedTargetId: string,
    dt: number,
    frozen: boolean,
    elapsed: number,
  ): void {
    for (const [mid, handle] of this.monsterVisuals.entries()) {
      if (!monsters[mid]) {
        this.entitiesLayer.removeChild(handle.root);
        handle.destroy();
        this.monsterVisuals.delete(mid);
      }
    }

    for (const [mid, m] of Object.entries(monsters)) {
      let handle = this.monsterVisuals.get(mid);
      if (!handle) {
        handle = createMonsterSprite(m.defId, m.name, m.level, m.isBoss, m.isRaidBoss, () => {
          gameClient.sendIntent({ type: 'select_target', targetId: mid });
          gameClient.sendIntent({ type: 'cast_skill', slot: 1 });
        });
        handle.root.position.set(m.x, m.y);
        handle.root.zIndex = m.y;
        this.entitiesLayer.addChild(handle.root);
        this.monsterVisuals.set(mid, handle);
      }
      handle.root.position.set(m.x, m.y);
      handle.root.zIndex = m.y;
      handle.update(dt, frozen, elapsed, m.hp, m.maxHp, m.dead, m.phase, selectedTargetId === mid);
    }
  }

  private syncTelegraphsVisuals(
    telegraphs: Record<string, ReturnType<typeof useGameStore.getState>['telegraphs'][string]>,
    elapsed: number,
  ): void {
    for (const [tid, sp] of this.telegraphVisuals.entries()) {
      if (!telegraphs[tid]) {
        this.telegraphLayer.removeChild(sp);
        sp.destroy({ children: true });
        this.telegraphVisuals.delete(tid);
      }
    }
    for (const [tid, tg] of Object.entries(telegraphs)) {
      let sp = this.telegraphVisuals.get(tid);
      if (!sp) {
        sp = createTelegraphSprite(tg.label, tg.radius, tg.kind);
        sp.position.set(tg.kind === 'nuke_cleave' ? 800 : tg.x, tg.kind === 'nuke_cleave' ? 210 : tg.y);
        this.telegraphLayer.addChild(sp);
        this.telegraphVisuals.set(tid, sp);
      }
      sp.alpha = 0.72 + 0.28 * Math.sin(elapsed * 14);
    }
  }

  private processWasdInput(me: SyncedPlayer | undefined, mapId: string, cellId: string): void {
    if (!me || me.dead) {
      this.wasdDir = '';
      return;
    }
    const sinceLast = performance.now() - this.lastWasdSendMs;
    // The server takes 15 orders per second
    if (sinceLast < 70) return;

    const kx = (this.keys.has('d') || this.keys.has('arrowright') ? 1 : 0) - (this.keys.has('a') || this.keys.has('arrowleft') ? 1 : 0);
    const ky = (this.keys.has('s') || this.keys.has('arrowdown') ? 1 : 0) - (this.keys.has('w') || this.keys.has('arrowup') ? 1 : 0);
    const dir = kx === 0 && ky === 0 ? '' : `${kx},${ky}`;
    // A held key renews its order now and then; a change of keys, letting go included, counts at once
    if (dir === this.wasdDir && (dir === '' || sinceLast < 130)) return;
    this.wasdDir = dir;

    const cellDef = WORLD_MAPS[mapId]?.cells[cellId];
    if (!cellDef) return;
    const { x, y } = this.playerVisuals.get(me.sessionId) ?? me;
    this.lastWasdSendMs = performance.now();
    this.walkMe(clampPointToWalkmesh(x + kx * 115, y + ky * 75, cellDef.walkmesh));
  }

  private walkMe(point: Pt): void {
    const s = useGameStore.getState();
    const me = s.players[s.mySessionId ?? ''];
    const spot = { x: Math.round(point.x), y: Math.round(point.y) };
    // The server refuses these two in silence, so the hero must not start either
    if (me && !me.dead && !me.auras.some((a) => a.kind === 'STUN')) this.playerVisuals.get(me.sessionId)?.walk.walkTo(spot);
    gameClient.sendIntent({ type: 'move_to', ...spot });
  }

  private cycleTarget(): void {
    const s = useGameStore.getState();
    const living = Object.values(s.monsters).filter((m) => !m.dead);
    if (living.length === 0) return;
    const current = s.players[s.mySessionId ?? '']?.targetId ?? '';
    const idx = living.findIndex((m) => m.id === current);
    const next = living[(idx + 1) % living.length]!;
    gameClient.sendIntent({ type: 'select_target', targetId: next.id });
  }

  private handleCombatEvent(ev: CombatEventPayload): void {
    if (!this.vfx) return;
    const srcPlayer = this.playerVisuals.get(ev.sourceId);
    const srcMonster = this.monsterVisuals.get(ev.sourceId);
    const dstPlayer = this.playerVisuals.get(ev.targetId);
    const dstMonster = this.monsterVisuals.get(ev.targetId);

    const to: Pt | undefined = dstMonster ? { x: dstMonster.root.x, y: dstMonster.root.y } : dstPlayer ? { x: dstPlayer.x, y: dstPlayer.y } : undefined;
    if (srcMonster && (ev.kind === 'damage' || ev.kind === 'crit' || ev.kind === 'dodge')) {
      srcMonster.triggerAttack(to ? (to.x >= srcMonster.root.x ? 1 : -1) : undefined);
    }
    const tx = to?.x ?? 800;
    const ty = to?.y ?? 600;

    if (srcPlayer && ev.anim) {
      srcPlayer.rig.playAnimation(ev.anim as CanonicalAnimation, false);
    }

    // Seconds until the effect reaches the target; reaction and number wait for it
    let impact = srcMonster ? STRIKE_SECONDS : 0;
    if (ev.vfx) {
      const played = playSkillVfx(this.vfx, {
        vfx: ev.vfx,
        kind: ev.kind,
        sourceId: ev.sourceId,
        targetId: ev.targetId,
        anim: ev.anim,
        crit: ev.crit,
        classId: useGameStore.getState().players[ev.sourceId]?.classId,
        from: srcPlayer ? { x: srcPlayer.x, y: srcPlayer.y } : srcMonster ? { x: srcMonster.root.x, y: srcMonster.root.y } : undefined,
        to,
        facing: srcPlayer?.rig.getFacing(),
        follow: () => this.playerVisuals.get(ev.targetId),
      });
      if (played !== null) {
        impact = played;
      } else if (ev.vfx.includes('slash') || ev.vfx.includes('cleave')) {
        const sx = srcPlayer ? srcPlayer.x : tx - 80;
        const sy = srcPlayer ? srcPlayer.y : ty;
        const facing = srcPlayer ? srcPlayer.rig.getFacing() : 1;
        this.vfx.spawnSlashRibbon(sx, sy, facing, '#ffd466', ev.crit ? 1.35 : 1.0);
      } else {
        const colMap: Record<string, string> = {
          water_burst: '#3fb8ff',
          sand_burst: '#e8b85a',
        };
        this.vfx.spawnSpellBurst(tx, ty, colMap[ev.vfx] ?? '#66eaff');
      }
    }

    const vfx = this.vfx;
    vfx.after(impact, () => {
      // Looked up again: either side may have left the cell while the effect travelled
      if (ev.kind === 'crit' || ev.kind === 'damage') {
        if (ev.kind === 'crit') {
          vfx.triggerHitStop(0.042);
          vfx.addTrauma(0.55);
        }
        this.monsterVisuals.get(ev.targetId)?.triggerHit();
        this.playerVisuals.get(ev.targetId)?.rig.triggerHitFlash();
      }

      const numKind: DamageKind | null =
        ev.kind === 'damage'
          ? 'normal'
          : ev.kind === 'crit'
            ? 'crit'
            : ev.kind === 'heal'
              ? 'heal'
              : ev.kind === 'dot'
                ? 'dot'
                : ev.kind === 'mana'
                  ? 'mana'
                  : ev.kind === 'dodge'
                    ? 'dodge'
                    : null;
      if (numKind) {
        vfx.spawnDamageNumber(tx, ty, numKind, ev.amount);
      }
    });
  }

  destroy(): void {
    this.destroyed = true;
    for (const u of this.unsubs) u();
    this.unsubs = [];
    for (const v of this.playerVisuals.values()) v.rig.destroy();
    this.playerVisuals.clear();
    for (const m of this.monsterVisuals.values()) m.destroy();
    this.monsterVisuals.clear();
    this.vfx?.destroy();
    this.bundle?.destroy();
    this.app?.destroy({ removeView: true, releaseGlobalResources: true });
    this.app = null;
  }
}
