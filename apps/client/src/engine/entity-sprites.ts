// 2x HD Inked-Vector Sprite Loader & Animated Handles for Monsters, Raid Bosses, NPCs, Exit Portals & Telegraphs.
import { Assets, Container, Graphics, Sprite, Text, TextStyle, type Texture } from 'pixi.js';

const INK = 0x120f1c;

const ENTITY_IDS = [
  'verdant_slime',
  'briar_goblin',
  'gnarlroot_warden',
  'sunspire_sentinel',
  'dread_skeleton',
  'malakor_rift_boss',
  'npc_rowan',
  'npc_sera',
  'npc_orin',
  'npc_garrick',
  'npc_pip',
] as const;

const entityTextures = new Map<string, Texture>();
let preloadPromise: Promise<void> | null = null;

export async function preloadEntityTextures(): Promise<void> {
  if (!preloadPromise) {
    preloadPromise = Promise.all(
      ENTITY_IDS.map(async (id) => {
        try {
          const tex = await Assets.load<Texture>(`/assets/entities/${id}.webp`);
          entityTextures.set(id, tex);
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
  baseY: number;
  update: (dt: number, elapsed: number, hp: number, maxHp: number, dead: boolean, phase: number, targeted: boolean) => void;
  triggerHit: () => void;
  triggerAttack: () => void;
  destroy: () => void;
}

const MONSTER_HEIGHTS: Record<string, number> = {
  verdant_slime: 108,
  briar_goblin: 156,
  gnarlroot_warden: 240,
  sunspire_sentinel: 192,
  dread_skeleton: 198,
  malakor_rift_boss: 325,
};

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

  const targetH = MONSTER_HEIGHTS[defId] ?? 170;
  const tex = entityTextures.get(defId);
  if (tex) {
    const sp = new Sprite(tex);
    sp.anchor.set(0.5, 0.96);
    const k = targetH / Math.max(1, tex.height);
    sp.scale.set(k);
    body.addChild(sp);
  } else {
    const fallback = new Graphics()
      .roundRect(-36, -targetH, 72, targetH, 16)
      .fill(0x4b3b63)
      .stroke({ width: 4, color: INK });
    body.addChild(fallback);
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

  const handle: MonsterSpriteHandle = {
    root,
    body,
    targetRing,
    phaseRing,
    hpFill,
    hpBarW,
    hitFlash: 0,
    attackLunge: 0,
    baseY: 0,
    triggerHit() {
      handle.hitFlash = 1;
    },
    triggerAttack() {
      handle.attackLunge = 1;
    },
    update(dt, elapsed, hp, maxHp, dead, phase, targeted) {
      root.visible = !dead;
      if (dead) return;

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

      if (handle.attackLunge > 0) {
        handle.attackLunge = Math.max(0, handle.attackLunge - dt * 4.5);
        const lungeArc = Math.sin(handle.attackLunge * Math.PI);
        body.x = -lungeArc * 36;
        body.rotation = -lungeArc * 0.11;
      } else if (handle.hitFlash > 0) {
        handle.hitFlash = Math.max(0, handle.hitFlash - dt * 9);
        body.tint = handle.hitFlash > 0.35 ? 0xffffff : 0xff9999;
        body.x = Math.sin(elapsed * 65) * 6 * handle.hitFlash;
        body.rotation = 0;
      } else {
        body.tint = 0xffffff;
        body.x = 0;
        body.rotation = 0;
      }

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
    const g = new Graphics().roundRect(-24, -140, 48, 140, 12).fill(0x52527a).stroke({ width: 4, color: INK });
    root.addChild(g);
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
