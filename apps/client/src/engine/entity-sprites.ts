// 2x HD Inked-Vector Sprite Loader & Animated Handles for Monsters, Raid Bosses, NPCs, Exit Portals & Telegraphs.
import { Assets, Container, Graphics, Sprite, Text, TextStyle, type Texture } from 'pixi.js';
import { MONSTERS, WORLD_MAPS } from '@aethelore/shared';

const INK = 0x120f1c;

const ENTITY_IDS = [
  ...Object.keys(MONSTERS),
  ...Object.values(WORLD_MAPS).flatMap((m) => Object.values(m.cells).flatMap((c) => c.npcs.map((n) => n.id))),
];

// shortcut: blightbark_stalker has no picture yet, so it borrows the Warden's with a violet shard tint; delete once its .webp exists.
const STAND_INS: Record<string, { id: string; tint: number }> = {
  blightbark_stalker: { id: 'gnarlroot_warden', tint: 0xb594ff },
};

// shortcut: NPCs without a painted picture are drawn in code; drop a colour once that NPC's .webp exists.
const HOOD_COLORS: Record<string, number> = { npc_maren: 0x3f7a45, npc_tobin: 0xb0762c, npc_ysolde: 0x6b4fa8 };

const entityTextures = new Map<string, Texture>();
let preloadPromise: Promise<void> | null = null;

export async function preloadEntityTextures(): Promise<void> {
  if (!preloadPromise) {
    preloadPromise = Promise.all(
      ENTITY_IDS.map(async (id) => {
        const url = `/assets/entities/${id}.webp`;
        try {
          // Pictures not painted yet are asked for first, so the loader never logs them as broken
          if (id in STAND_INS || id in HOOD_COLORS) {
            const head = await fetch(url, { method: 'HEAD' });
            if (!head.ok || head.headers.get('content-type')?.includes('text/html')) return;
          }
          entityTextures.set(id, await Assets.load<Texture>(url));
        } catch {
          // Graceful fallback if an entity texture is missing
        }
      }),
    ).then(() => undefined);
  }
  return preloadPromise;
}

export interface MonsterSpriteHandle {
  root: Container;
  body: Container;
  targetRing: Graphics;
  phaseRing: Graphics;
  hpFill: Graphics;
  hpBarW: number;
  hitFlash: number;
  attackLunge: number;
  /** Side the monster looks to; the art is painted looking left (-1). */
  facing: 1 | -1;
  baseY: number;
  update: (dt: number, elapsed: number, hp: number, maxHp: number, dead: boolean, phase: number, targeted: boolean) => void;
  triggerHit: () => void;
  triggerAttack: (dir?: 1 | -1) => void;
  destroy: () => void;
}

export function createMonsterSprite(
  defId: string,
  name: string,
  level: number,
  isBoss: boolean,
  isRaidBoss: boolean,
  onClick: () => void,
): MonsterSpriteHandle {
  const root = new Container();
  root.eventMode = 'static';
  root.cursor = 'pointer';
  root.on('pointerdown', (e) => {
    e.stopPropagation();
    onClick();
  });

  const scale = isRaidBoss ? 1.25 : isBoss ? 1.15 : 1.0;

  const shadow = new Graphics()
    .ellipse(0, 2, isRaidBoss ? 92 : isBoss ? 68 : 48, isRaidBoss ? 22 : 14)
    .fill({ color: 0x090612, alpha: 0.48 });
  root.addChild(shadow);

  const targetRing = new Graphics()
    .ellipse(0, 2, (isRaidBoss ? 108 : 58) * scale, (isRaidBoss ? 28 : 18) * scale)
    .stroke({ width: 4, color: 0xffd84d })
    .ellipse(0, 2, (isRaidBoss ? 98 : 50) * scale, (isRaidBoss ? 23 : 14) * scale)
    .stroke({ width: 2, color: 0xff5252 });
  targetRing.visible = false;
  root.addChild(targetRing);

  const phaseRing = new Graphics();
  phaseRing.visible = isRaidBoss;
  root.addChild(phaseRing);

  const body = new Container();
  root.addChild(body);

  const targetH = MONSTERS[defId]?.spriteHeight ?? 170;
  const standIn = entityTextures.has(defId) ? undefined : STAND_INS[defId];
  const tex = entityTextures.get(standIn?.id ?? defId);
  // `art` is mirrored for facing; `body` carries the motion and the hit tint.
  const art = new Container();
  body.addChild(art);
  /** Additive copy of the picture: a tint can only darken, this is what makes the flash bright. */
  let flash: Sprite | null = null;
  if (tex) {
    const picture = (): Sprite => {
      const sp = new Sprite(tex);
      sp.anchor.set(0.5, 0.96);
      sp.scale.set(targetH / Math.max(1, tex.height));
      sp.tint = standIn?.tint ?? 0xffffff;
      return art.addChild(sp);
    };
    picture();
    flash = picture();
    flash.blendMode = 'add';
    flash.visible = false;
  } else {
    const fallback = new Graphics()
      .roundRect(-36, -targetH, 72, targetH, 16)
      .fill(0x4b3b63)
      .stroke({ width: 4, color: INK });
    art.addChild(fallback);
  }

  const topY = -(targetH + 14);
  const hpBarW = isRaidBoss ? 182 : isBoss ? 132 : 96;

  const hpBg = new Graphics()
    .roundRect(-hpBarW / 2 - 2, topY + 2, hpBarW + 4, 11, 4)
    .fill(0x0d0a16)
    .stroke({ width: 2, color: INK });
  root.addChild(hpBg);

  const hpFill = new Graphics();
  hpFill.position.set(-hpBarW / 2, topY + 4);
  root.addChild(hpFill);

  const lbl = new Text({
    text: `${name} [Lv.${level}]`,
    style: new TextStyle({
      fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
      fontSize: isRaidBoss ? 15 : 12.5,
      fontWeight: '800',
      fill: isRaidBoss ? '#ff7ad9' : isBoss ? '#ffd84d' : '#f8d7da',
      stroke: { color: '#120f1c', width: 4, join: 'round' },
    }),
  });
  lbl.anchor.set(0.5, 1);
  lbl.position.set(0, topY - 2);
  root.addChild(lbl);

  let started = false;
  let wasDead = false;
  /** 0 to 1 over the fall; 1 means gone. */
  let death = 0;

  const showHud = (on: boolean): void => {
    hpBg.visible = hpFill.visible = lbl.visible = on;
    phaseRing.visible = on && isRaidBoss;
    if (!on) targetRing.visible = false;
  };

  const applyFlash = (dt: number): void => {
    handle.hitFlash = Math.max(0, handle.hitFlash - dt * 5);
    const f = handle.hitFlash;
    body.tint = f > 0 && f <= 0.65 ? 0xff7a7a : 0xffffff;
    if (flash) {
      flash.visible = f > 0;
      flash.alpha = f;
    }
  };

  const handle: MonsterSpriteHandle = {
    root,
    body,
    targetRing,
    phaseRing,
    hpFill,
    hpBarW,
    hitFlash: 0,
    attackLunge: 0,
    facing: -1,
    baseY: 0,
    triggerHit() {
      handle.hitFlash = 1;
    },
    triggerAttack(dir) {
      handle.facing = dir ?? handle.facing;
      handle.attackLunge = 1;
    },
    update(dt, elapsed, hp, maxHp, dead, phase, targeted) {
      if (dead) {
        if (!wasDead) {
          wasDead = true;
          // Already a corpse when first seen (joined late): no fall to replay
          death = started ? 0 : 1;
          root.eventMode = 'none';
          showHud(false);
        }
        started = true;
        death = Math.min(1, death + dt / 0.7);
        root.visible = death < 1;
        if (!root.visible) return;
        applyFlash(dt);
        const fall = Math.min(1, death / 0.6);
        body.position.set(0, 0);
        body.scale.set(1);
        // Topples backwards, pivoting on its feet
        body.rotation = -handle.facing * fall * fall * 1.3;
        body.alpha = shadow.alpha = Math.min(1, (1 - death) / 0.6);
        art.scale.x = -handle.facing;
        return;
      }
      started = true;
      if (wasDead) {
        wasDead = false;
        root.visible = true;
        root.eventMode = 'static';
        body.alpha = shadow.alpha = 1;
        handle.hitFlash = handle.attackLunge = 0;
        handle.facing = -1;
        showHud(true);
      }

      targetRing.visible = targeted;
      if (targeted) {
        targetRing.scale.set(1 + Math.sin(elapsed * 7) * 0.04);
      }

      if (isRaidBoss) {
        const phaseCol = phase === 3 ? 0xffc947 : phase === 2 ? 0xff2e7a : 0xa855f7;
        phaseRing.clear();
        phaseRing
          .ellipse(0, 0, 118 + Math.sin(elapsed * 4) * 8, 32)
          .stroke({ width: 4, color: phaseCol, alpha: 0.72 });
      }

      // Organic squash-and-stretch breathing idle + attack lunge!
      const breath = Math.sin(elapsed * (isRaidBoss ? 2.4 : 3.2) + level);
      body.scale.set(1 - breath * 0.018, 1 + breath * 0.025);
      body.y = breath * 2;

      // Lunge and flash run side by side so neither freezes the other
      handle.attackLunge = Math.max(0, handle.attackLunge - dt * 4.5);
      const lungeArc = Math.sin(handle.attackLunge * Math.PI);
      applyFlash(dt);
      art.scale.x = -handle.facing;
      body.x = handle.facing * lungeArc * 36 + Math.sin(elapsed * 65) * 6 * handle.hitFlash;
      body.rotation = handle.facing * lungeArc * 0.11;

      const ratio = Math.max(0, Math.min(1, hp / Math.max(1, maxHp)));
      hpFill.clear();
      if (ratio > 0) {
        hpFill.roundRect(0, 0, hpBarW * ratio, 7, 2).fill(isRaidBoss ? 0xe11d74 : 0xe53e3e);
      }
    },
    destroy() {
      root.destroy({ children: true });
    },
  };

  return handle;
}

/** Cloaked figure, drawn 200 units tall with the feet at y = 0. */
function drawHoodedFigure(color: number, height: number): Graphics {
  const ink = { width: 5, color: INK, join: 'round' as const };
  const g = new Graphics()
    .roundRect(-26, -16, 20, 18, 6).roundRect(6, -16, 20, 18, 6).fill(0x3a2a20).stroke(ink)
    .poly([-30, -134, 30, -134, 52, -10, 18, -18, 0, -8, -18, -18, -52, -10]).fill(color).stroke(ink)
    .poly([-12, -126, 12, -126, 18, -20, 0, -12, -18, -20]).fill({ color: INK, alpha: 0.35 })
    .roundRect(-24, -84, 48, 10, 3).fill(0x8a6a3a).stroke(ink)
    .circle(0, -79, 7).fill(0xf0c55a).stroke(ink)
    .moveTo(0, -198).quadraticCurveTo(40, -184, 40, -130).quadraticCurveTo(0, -112, -40, -130).quadraticCurveTo(-40, -184, 0, -198).fill(color).stroke(ink)
    .ellipse(0, -150, 22, 26).fill(0x171020)
    .ellipse(0, -140, 15, 13).fill(0xd9a878)
    .circle(-7, -148, 2.6).circle(7, -148, 2.6).fill(0xfff3c4);
  g.scale.set(height / 200);
  return g;
}

export function createNpcSprite(
  npcId: string,
  name: string,
  role: string,
  onClick: () => void,
): Container {
  const root = new Container();
  root.eventMode = 'static';
  root.cursor = 'pointer';
  root.on('pointerdown', (e) => {
    e.stopPropagation();
    onClick();
  });

  const badgeMap: Record<string, string> = {
    quest: '!',
    salon: '✦',
    bank: 'Vault',
    merge: 'Forge',
    travel: 'Portal',
    shop: 'Shop',
    inn: 'Inn',
  };
  const badgeText = badgeMap[role] ?? '!';

  const shadow = new Graphics()
    .ellipse(0, 2, 36, 11)
    .fill({ color: 0x0a0712, alpha: 0.44 });
  root.addChild(shadow);

  const tex = entityTextures.get(npcId);
  const targetH = npcId === 'npc_pip' ? 132 : npcId === 'npc_garrick' ? 208 : 196;
  if (tex) {
    const sp = new Sprite(tex);
    sp.anchor.set(0.5, 0.96);
    sp.scale.set(targetH / Math.max(1, tex.height));
    root.addChild(sp);
  } else {
    root.addChild(drawHoodedFigure(HOOD_COLORS[npcId] ?? 0x52527a, targetH));
  }

  const badge = new Text({
    text: badgeText,
    style: new TextStyle({
      fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
      fontSize: badgeText.length <= 2 ? 22 : 12,
      fontWeight: '900',
      fill: '#ffe066',
      stroke: { color: '#120f1c', width: 4, join: 'round' },
    }),
  });
  badge.anchor.set(0.5, 1);
  badge.position.set(0, -(targetH + 22));
  root.addChild(badge);

  const lbl = new Text({
    text: name,
    style: new TextStyle({
      fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
      fontSize: 13,
      fontWeight: '800',
      fill: '#8ef5ff',
      stroke: { color: '#120f1c', width: 4, join: 'round' },
    }),
  });
  lbl.anchor.set(0.5, 1);
  lbl.position.set(0, -(targetH + 2));
  root.addChild(lbl);

  return root;
}

export function createExitPortalSprite(label: string, onClick: () => void): Container {
  const root = new Container();
  root.eventMode = 'static';
  root.cursor = 'pointer';
  root.on('pointerdown', (e) => {
    e.stopPropagation();
    onClick();
  });

  const g = new Graphics()
    .ellipse(0, 0, 44, 15)
    .fill({ color: 0xfacc15, alpha: 0.28 })
    .stroke({ width: 3, color: 0xffe066 })
    .roundRect(-68, -56, 136, 30, 8)
    .fill({ color: 0x120f1c, alpha: 0.85 })
    .stroke({ width: 2.5, color: 0xfacc15 });
  root.addChild(g);

  const txt = new Text({
    text: label,
    style: new TextStyle({
      fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
      fontSize: 12.5,
      fontWeight: '800',
      fill: '#ffe066',
    }),
  });
  txt.anchor.set(0.5);
  txt.position.set(0, -41);
  root.addChild(txt);

  return root;
}

export function createTelegraphSprite(label: string, radius: number, kind: string): Container {
  const root = new Container();
  const isNuke = kind === 'nuke_cleave';
  const g = new Graphics();
  if (isNuke) {
    g.roundRect(-210, -28, 420, 56, 12)
      .fill({ color: 0x7f1d1d, alpha: 0.85 })
      .stroke({ width: 4, color: 0xffd84d });
  } else {
    g.ellipse(0, 0, radius, radius * 0.36)
      .fill({ color: 0xe11d48, alpha: 0.32 })
      .stroke({ width: 4, color: 0xff4d6d });
  }
  root.addChild(g);

  const txt = new Text({
    text: `⚠ ${label}`,
    style: new TextStyle({
      fontFamily: '"Trebuchet MS", "Segoe UI", sans-serif',
      fontSize: isNuke ? 18 : 14,
      fontWeight: '900',
      fill: '#fff176',
      stroke: { color: '#120f1c', width: 4, join: 'round' },
    }),
  });
  txt.anchor.set(0.5);
  txt.position.set(0, isNuke ? 0 : -radius * 0.42);
  root.addChild(txt);
  return root;
}
