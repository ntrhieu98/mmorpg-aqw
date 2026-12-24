// Versioned IndexedDB + Memory LRU Asset Cache for PixiJS v8.
// Reads SHA-256 buildHash & per-file hashes from /assets/assets.manifest.json,
// caches WebP/PNG blobs in IndexedDB across reloads, evicts stale build hashes,
// and bounds active Biome GPU VRAM by unloading old map textures on zone switch.
import { Assets, Texture, type ImageSource } from 'pixi.js';

interface ManifestEntry {
  alias: string;
  src: string;
  sha256: string;
  width?: number;
  height?: number;
  bytes: number;
}

interface AssetManifest {
  buildHash: string;
  bundles: Record<string, { version: string; assets: ManifestEntry[] }>;
}

const DB_NAME = 'aethelore-asset-cache';
const STORE_NAME = 'blobs';
const DB_VERSION = 1;
const MAX_CACHED_BIOMES = 2;

export interface AssetCacheStats {
  buildHash: string;
  idbHits: number;
  httpFetches: number;
  activeBiomeTextures: number;
  estimatedVramMb: number;
}

class AssetCacheManager {
  private manifestPromise: Promise<AssetManifest | null> | null = null;
  private dbPromise: Promise<IDBDatabase | null> | null = null;
  private readonly biomeTextures = new Map<string, Texture[]>();
  private readonly biomeOrder: string[] = [];

  private buildHash = 'dev';
  private idbHits = 0;
  private httpFetches = 0;

  private openDb(): Promise<IDBDatabase | null> {
    if (this.dbPromise) return this.dbPromise;
    if (typeof indexedDB === 'undefined') {
      this.dbPromise = Promise.resolve(null);
      return this.dbPromise;
    }
    this.dbPromise = new Promise((resolve) => {
      try {
        const req = indexedDB.open(DB_NAME, DB_VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(STORE_NAME)) {
            db.createObjectStore(STORE_NAME, { keyPath: 'key' });
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
    return this.dbPromise;
  }

  private async readBlob(key: string): Promise<Blob | null> {
    const db = await this.openDb();
    if (!db) return null;
    return new Promise((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readonly');
        const req = tx.objectStore(STORE_NAME).get(key);
        req.onsuccess = () => resolve((req.result as { blob?: Blob } | undefined)?.blob ?? null);
        req.onerror = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }

  private async writeBlob(key: string, blob: Blob, buildHash: string): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put({ key, blob, buildHash, cachedAt: Date.now() });
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  private async pruneStaleBuildHashes(currentHash: string): Promise<void> {
    const db = await this.openDb();
    if (!db) return;
    await new Promise<void>((resolve) => {
      try {
        const tx = db.transaction(STORE_NAME, 'readwrite');
        const store = tx.objectStore(STORE_NAME);
        const cursorReq = store.openCursor();
        cursorReq.onsuccess = () => {
          const cursor = cursorReq.result;
          if (!cursor) return;
          const val = cursor.value as { buildHash?: string };
          if (val.buildHash && val.buildHash !== currentHash) {
            cursor.delete();
          }
          cursor.continue();
        };
        tx.oncomplete = () => resolve();
        tx.onerror = () => resolve();
      } catch {
        resolve();
      }
    });
  }

  async getManifest(): Promise<AssetManifest | null> {
    if (!this.manifestPromise) {
      this.manifestPromise = fetch('/assets/assets.manifest.json', { cache: 'no-cache' })
        .then(async (r) => {
          if (!r.ok) return null;
          const manifest = (await r.json()) as AssetManifest;
          this.buildHash = manifest.buildHash || 'dev';
          void this.pruneStaleBuildHashes(this.buildHash);
          return manifest;
        })
        .catch(() => null);
    }
    return this.manifestPromise;
  }

  private async fetchVersionedTexture(src: string, sha256?: string): Promise<Texture> {
    const cacheKey = sha256 ? `${src}@${sha256.slice(0, 16)}` : `${src}@${this.buildHash.slice(0, 12)}`;
    const cachedBlob = await this.readBlob(cacheKey);
    if (cachedBlob) {
      try {
        const bmp = await createImageBitmap(cachedBlob);
        this.idbHits += 1;
        return Texture.from(bmp as unknown as ImageSource);
      } catch {
        // Fall through to HTTP fetch if stored blob cannot decode
      }
    }

    try {
      const sep = src.includes('?') ? '&' : '?';
      const versionedUrl = sha256 ? `${src}${sep}v=${sha256.slice(0, 12)}` : src;
      const res = await fetch(versionedUrl, { cache: 'force-cache' });
      if (res.ok) {
        const blob = await res.blob();
        this.httpFetches += 1;
        void this.writeBlob(cacheKey, blob, this.buildHash);
        const bmp = await createImageBitmap(blob);
        return Texture.from(bmp as unknown as ImageSource);
      }
    } catch {
      // Fallback directly to PixiJS Assets loader
    }

    this.httpFetches += 1;
    return Assets.load<Texture>(src);
  }

  /**
   * Lazily loads 5 HD Parallax WebP textures for a biome via IndexedDB/HTTP cache,
   * while evicting oldest inactive biomes beyond MAX_CACHED_BIOMES to bound VRAM!
   */
  async loadBiomeParallax(mapId: string, fallbackPaths: string[]): Promise<Texture[]> {
    const existing = this.biomeTextures.get(mapId);
    if (existing) {
      // Refresh LRU order
      const idx = this.biomeOrder.indexOf(mapId);
      if (idx >= 0) this.biomeOrder.splice(idx, 1);
      this.biomeOrder.push(mapId);
      return existing;
    }

    const manifest = await this.getManifest();
    const bundleAssets = manifest?.bundles[`map-${mapId}`]?.assets;
    const targets: Array<{ src: string; sha256?: string }> =
      bundleAssets && bundleAssets.length === 5
        ? bundleAssets.map((a) => ({ src: a.src, sha256: a.sha256 }))
        : fallbackPaths.map((src) => ({ src }));

    const textures = await Promise.all(targets.map((t) => this.fetchVersionedTexture(t.src, t.sha256)));
    this.biomeTextures.set(mapId, textures);
    this.biomeOrder.push(mapId);

    // Evict oldest unused biome textures to prevent GPU VRAM growth across 5 zones
    while (this.biomeOrder.length > MAX_CACHED_BIOMES) {
      const oldest = this.biomeOrder.shift();
      if (!oldest || oldest === mapId) continue;
      const oldTexs = this.biomeTextures.get(oldest);
      if (oldTexs) {
        for (const tex of oldTexs) tex.destroy(true);
        this.biomeTextures.delete(oldest);
      }
    }

    return textures;
  }

  getStats(): AssetCacheStats {
    let texCount = 0;
    let totalPixels = 0;
    for (const list of this.biomeTextures.values()) {
      for (const tex of list) {
        texCount += 1;
        totalPixels += (tex.width || 2400) * (tex.height || 1080);
      }
    }
    // Include core 2048x1024 hero diffuse + mask + 1 default baked atlas
    const coreVramBytes = 2048 * 1024 * 4 * 3;
    const biomeVramBytes = totalPixels * 4;
    return {
      buildHash: this.buildHash.slice(0, 12),
      idbHits: this.idbHits,
      httpFetches: this.httpFetches,
      activeBiomeTextures: texCount,
      estimatedVramMb: Number(((coreVramBytes + biomeVramBytes) / (1024 * 1024)).toFixed(1)),
    };
  }
}

export const assetCache = new AssetCacheManager();
