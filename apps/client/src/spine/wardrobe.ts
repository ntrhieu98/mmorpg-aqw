// Dresses heroes the AQW way: every item is its own picture, colour mask and JSON, loaded when worn.
// The worn items are recoloured into one texture, so a hero is still a single mesh.
import { Assets, RenderTexture, type Renderer, type Texture } from 'pixi.js';
import type { HeroColors } from '@aethelore/shared';
import { AtlasRecolorBaker, PAINT_COLORS } from './recolor-shader.js';
import { PAINTED_TEMPLATE } from './rigs/knight-rig.js';
import { assembleRig, type ItemData, type RigData } from './skeleton.js';

const DIR = '/assets/demo/items';
/** Texture pixels per rig unit in the item pictures. */
const RES = 1.5;

interface Item {
  data: ItemData;
  picture: Texture;
  baker: AtlasRecolorBaker;
}

export interface Outfit {
  rig: RigData;
  texture: RenderTexture;
}

export class Wardrobe {
  private readonly items = new Map<string, Item>();

  constructor(private readonly renderer: Renderer) {}

  async load(ids: readonly string[]): Promise<void> {
    await Promise.all([...new Set(ids)].filter((id) => !this.items.has(id)).map(async (id) => {
      const [data, picture, mask] = await Promise.all([
        Assets.load<ItemData>(`${DIR}/${id}.json`),
        Assets.load<Texture>(`${DIR}/${id}@1.5x.png`),
        Assets.load<Texture>(`${DIR}/${id}_mask@1.5x.png`),
      ]);
      this.items.set(id, { data, picture, baker: new AtlasRecolorBaker(picture, mask, PAINT_COLORS, { ...PAINT_COLORS, ...data.paint }) });
    }));
  }

  /** The caller owns the texture. Items must be loaded; a colour left out stays as each item is painted. */
  dress(ids: readonly string[], colors: Partial<HeroColors>): Outfit {
    let width = 0;
    const worn = ids.map((id) => {
      const item = this.items.get(id);
      if (!item) throw new Error(`Item '${id}' is not loaded`);
      const x = width;
      width += item.picture.width;
      return { ...item, x };
    });
    const height = Math.max(...worn.map((w) => w.picture.height));
    const texture = RenderTexture.create({ width, height, resolution: RES, autoGenerateMipmaps: true });
    for (const { baker, data, x } of worn) baker.bake(this.renderer, { ...PAINT_COLORS, ...data.paint, ...colors }, texture, x);
    texture.source.updateMipmaps();
    return { rig: assembleRig(PAINTED_TEMPLATE, worn), texture };
  }

  destroy(): void {
    for (const { baker } of this.items.values()) baker.destroy();
    this.items.clear();
  }
}
