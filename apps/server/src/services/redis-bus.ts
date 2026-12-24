import { EventEmitter } from 'node:events';
import { Redis } from 'ioredis';
import { WORLD_MAPS } from '@aethelore/shared';

export interface RoomDirectoryEntry {
  instanceKey: string;
  mapId: string;
  roomNumber: number;
  isPrivate: boolean;
  clients: number;
  publicCap: number;
}

export interface PlayerPresenceEntry {
  characterId: string;
  name: string;
  sessionId: string;
  instanceKey: string;
  mapId: string;
  cellId: string;
  partyId: string;
  guildTag: string;
}

export interface CrossRoomMessage {
  channel: 'whisper' | 'party' | 'guild';
  fromName: string;
  targetName?: string;
  partyId?: string;
  guildTag?: string;
  text: string;
  sentAt: number;
}

export interface JoinResolution {
  mapId: string;
  roomNumber: number;
  instanceKey: string;
  isPrivate: boolean;
  targetCell?: string;
  targetPad?: string;
}

const PRIVATE_ROOM_MIN = 1000;

/**
 * Redis-backed (with zero-config in-memory fallback) service handling:
 * - Room Directory & /join <map>-<N> public auto-overflow vs private instancing
 * - Online player lookup for /goto <player> & whispers
 * - Sliding-window packet rate limiting
 * - Cross-room Pub/Sub for whisper/party/guild chat
 */
export class RedisBus {
  private readonly pub: Redis | null = null;
  private readonly sub: Redis | null = null;
  private readonly localEmitter = new EventEmitter();
  private readonly rooms = new Map<string, RoomDirectoryEntry>();
  private readonly presenceByName = new Map<string, PlayerPresenceEntry>();
  private readonly rateBuckets = new Map<string, { count: number; resetAt: number }>();

  constructor(redisUrl?: string) {
    if (redisUrl) {
      this.pub = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
      this.sub = new Redis(redisUrl, { lazyConnect: true, maxRetriesPerRequest: 1 });
      this.pub.on('error', () => {
        // Non-fatal in local dev; memory structures remain consistent
      });
      this.sub.on('error', () => {});
      void this.connectRedis();
    }
  }

  private async connectRedis(): Promise<void> {
    if (!this.pub || !this.sub) return;
    try {
      await Promise.all([this.pub.connect(), this.sub.connect()]);
      await this.sub.subscribe('aethelore:chat');
      this.sub.on('message', (_channel, payload) => {
        try {
          const parsed = JSON.parse(payload) as CrossRoomMessage;
          this.localEmitter.emit('chat', parsed);
        } catch {
          // Ignore malformed pubsub payload
        }
      });
    } catch {
      // Gracefully operate on local fallback if Redis isn't running
    }
  }

  /**
   * Sliding-window rate limiter per client key (e.g., 30 intents/sec or 5 chat msgs/5s).
   */
  checkRateLimit(key: string, limit: number, windowMs: number, nowMs = Date.now()): boolean {
    const bucket = this.rateBuckets.get(key);
    if (!bucket || nowMs >= bucket.resetAt) {
      this.rateBuckets.set(key, { count: 1, resetAt: nowMs + windowMs });
      return true;
    }
    if (bucket.count >= limit) return false;
    bucket.count += 1;
    return true;
  }

  clearRateLimit(keyPrefix: string): void {
    for (const k of this.rateBuckets.keys()) {
      if (k.startsWith(keyPrefix)) this.rateBuckets.delete(k);
    }
  }

  updateRoomDirectory(entry: RoomDirectoryEntry): void {
    if (entry.clients <= 0) {
      this.rooms.delete(entry.instanceKey);
    } else {
      this.rooms.set(entry.instanceKey, { ...entry });
    }
    if (this.pub?.status === 'ready') {
      if (entry.clients <= 0) {
        void this.pub.hdel('aethelore:rooms', entry.instanceKey);
      } else {
        void this.pub.hset('aethelore:rooms', entry.instanceKey, JSON.stringify(entry));
      }
    }
  }

  listRooms(): RoomDirectoryEntry[] {
    return [...this.rooms.values()];
  }

  setPlayerPresence(entry: PlayerPresenceEntry): void {
    const norm = entry.name.toLowerCase();
    this.presenceByName.set(norm, { ...entry });
    if (this.pub?.status === 'ready') {
      void this.pub.hset('aethelore:presence', norm, JSON.stringify(entry));
    }
  }

  removePlayerPresence(name: string): void {
    const norm = name.toLowerCase();
    this.presenceByName.delete(norm);
    if (this.pub?.status === 'ready') {
      void this.pub.hdel('aethelore:presence', norm);
    }
  }

  findPlayerByName(name: string): PlayerPresenceEntry | null {
    return this.presenceByName.get(name.trim().toLowerCase()) ?? null;
  }

  /**
   * Resolves `/join <map>[-<roomNumber>]` according to AQW instancing parity:
   * - No number: pick lowest public instance (`-1`, `-2`, ...) with `clients < publicCap`.
   * - Explicit number >= 1000: private solo/party room (`isPrivate = true`).
   * - Explicit number 1..999: join that public room if below cap, otherwise auto-overflow.
   */
  resolveJoinTarget(rawTarget: string): JoinResolution | null {
    const cleaned = rawTarget.trim().toLowerCase().replace(/^\//, '');
    const match = cleaned.match(/^([a-z0-9-]+?)(?:-(\d+))?$/);
    if (!match) return null;

    let mapId = match[1]!;
    let requestedNum: number | null = match[2] ? Number.parseInt(match[2], 10) : null;

    // Handle hyphenated map names when no numeric suffix was supplied (e.g. "citadel-hub")
    if (!WORLD_MAPS[mapId] && WORLD_MAPS[cleaned]) {
      mapId = cleaned;
      requestedNum = null;
    }

    const mapDef = WORLD_MAPS[mapId];
    if (!mapDef) return null;

    if (requestedNum !== null && requestedNum >= PRIVATE_ROOM_MIN) {
      return {
        mapId,
        roomNumber: requestedNum,
        instanceKey: `${mapId}-${requestedNum}`,
        isPrivate: true,
      };
    }

    const startNum = requestedNum !== null && requestedNum >= 1 ? requestedNum : 1;
    let candidate = startNum;
    while (candidate < PRIVATE_ROOM_MIN) {
      const key = `${mapId}-${candidate}`;
      const existing = this.rooms.get(key);
      if (!existing || existing.clients < mapDef.publicCap) {
        return {
          mapId,
          roomNumber: candidate,
          instanceKey: key,
          isPrivate: false,
        };
      }
      candidate += 1;
    }

    const overflow = PRIVATE_ROOM_MIN + Math.floor(Math.random() * 8000);
    return {
      mapId,
      roomNumber: overflow,
      instanceKey: `${mapId}-${overflow}`,
      isPrivate: true,
    };
  }

  publishChat(msg: CrossRoomMessage): void {
    if (this.pub?.status === 'ready') {
      void this.pub.publish('aethelore:chat', JSON.stringify(msg));
    } else {
      this.localEmitter.emit('chat', msg);
    }
  }

  onChat(handler: (msg: CrossRoomMessage) => void): () => void {
    this.localEmitter.on('chat', handler);
    return () => this.localEmitter.off('chat', handler);
  }

  async close(): Promise<void> {
    this.localEmitter.removeAllListeners();
    if (this.pub) this.pub.disconnect();
    if (this.sub) this.sub.disconnect();
  }
}
