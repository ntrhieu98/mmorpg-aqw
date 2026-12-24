import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { z } from 'zod';
import { EconomyError, type AccountRecord, type CharacterSnapshot, type GameRepository } from '@aethelore/db';
import type { RedisBus } from './redis-bus.js';

export interface TokenPayload {
  accountId: string;
  characterId: string;
  exp: number;
}

export interface ServerMetricsSnapshot {
  uptimeSec: number;
  activeRooms: number;
  onlinePlayers: number;
  totalCombatEvents: number;
  rateLimitDrops: number;
  invalidIntentDrops: number;
  tickSamples: number;
  tickLatencyMs: { p50: number; p95: number; max: number };
}

export class MetricsCollector {
  private readonly startedAt = Date.now();
  private readonly samples: number[] = [];
  private readonly maxSamples = 600;
  public totalCombatEvents = 0;
  public rateLimitDrops = 0;
  public invalidIntentDrops = 0;

  recordTickMs(durationMs: number): void {
    this.samples.push(durationMs);
    if (this.samples.length > this.maxSamples) {
      this.samples.shift();
    }
  }

  snapshot(activeRooms: number, onlinePlayers: number): ServerMetricsSnapshot {
    const sorted = [...this.samples].sort((a, b) => a - b);
    const pick = (q: number) => (sorted.length === 0 ? 0 : sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * q))]!);
    return {
      uptimeSec: Math.round((Date.now() - this.startedAt) / 1000),
      activeRooms,
      onlinePlayers,
      totalCombatEvents: this.totalCombatEvents,
      rateLimitDrops: this.rateLimitDrops,
      invalidIntentDrops: this.invalidIntentDrops,
      tickSamples: sorted.length,
      tickLatencyMs: {
        p50: Number(pick(0.5).toFixed(2)),
        p95: Number(pick(0.95).toFixed(2)),
        max: Number((sorted[sorted.length - 1] ?? 0).toFixed(2)),
      },
    };
  }

  toPrometheusText(activeRooms: number, onlinePlayers: number): string {
    const s = this.snapshot(activeRooms, onlinePlayers);
    return [
      '# HELP aethelore_uptime_seconds Server process uptime in seconds',
      '# TYPE aethelore_uptime_seconds gauge',
      `aethelore_uptime_seconds ${s.uptimeSec}`,
      '# HELP aethelore_active_rooms Active Colyseus ZoneRoom instances',
      '# TYPE aethelore_active_rooms gauge',
      `aethelore_active_rooms ${s.activeRooms}`,
      '# HELP aethelore_online_players Currently connected players',
      '# TYPE aethelore_online_players gauge',
      `aethelore_online_players ${s.onlinePlayers}`,
      '# HELP aethelore_combat_events_total Total authoritative combat events processed',
      '# TYPE aethelore_combat_events_total counter',
      `aethelore_combat_events_total ${s.totalCombatEvents}`,
      '# HELP aethelore_rate_limit_drops_total Packets rejected by sliding-window rate limits',
      '# TYPE aethelore_rate_limit_drops_total counter',
      `aethelore_rate_limit_drops_total ${s.rateLimitDrops}`,
      '# HELP aethelore_invalid_intent_drops_total Malformed client packets rejected by Zod',
      '# TYPE aethelore_invalid_intent_drops_total counter',
      `aethelore_invalid_intent_drops_total ${s.invalidIntentDrops}`,
      '# HELP aethelore_tick_latency_ms Authoritative simulation tick duration quantiles',
      '# TYPE aethelore_tick_latency_ms gauge',
      `aethelore_tick_latency_ms{quantile="0.5"} ${s.tickLatencyMs.p50}`,
      `aethelore_tick_latency_ms{quantile="0.95"} ${s.tickLatencyMs.p95}`,
      `aethelore_tick_latency_ms{quantile="1.0"} ${s.tickLatencyMs.max}`,
      '',
    ].join('\n');
  }
}

const GuestReqSchema = z.object({
  characterName: z.string().trim().min(2).max(24).optional(),
});

const UpgradeReqSchema = z.object({
  username: z.string().trim().min(3).max(24).regex(/^[a-zA-Z0-9_]+$/),
  password: z.string().min(6).max(72),
  email: z.string().email().optional(),
});

const LoginReqSchema = z.object({
  username: z.string().trim().min(3).max(24),
  password: z.string().min(1).max(72),
});

const ResolveRoomSchema = z.object({
  target: z.string().min(1).max(64).optional(),
  gotoPlayer: z.string().min(1).max(24).optional(),
});

export class AuthService {
  private readonly secret: string;

  constructor(
    private readonly repo: GameRepository,
    secret = process.env.AUTH_SECRET ?? 'aethelore-dev-hmac-secret-change-in-prod',
  ) {
    this.secret = secret;
  }

  signToken(payload: Omit<TokenPayload, 'exp'>, ttlSec = 60 * 60 * 24 * 7): string {
    const full: TokenPayload = { ...payload, exp: Math.floor(Date.now() / 1000) + ttlSec };
    const encoded = Buffer.from(JSON.stringify(full)).toString('base64url');
    const sig = crypto.createHmac('sha256', this.secret).update(encoded).digest('base64url');
    return `${encoded}.${sig}`;
  }

  verifyToken(token: string | undefined | null): TokenPayload | null {
    if (!token) return null;
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [encoded, sig] = parts;
    if (!encoded || !sig) return null;
    const expected = crypto.createHmac('sha256', this.secret).update(encoded).digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expected);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) return null;
    try {
      const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8')) as TokenPayload;
      if (!payload.accountId || !payload.characterId || payload.exp < Math.floor(Date.now() / 1000)) return null;
      return payload;
    } catch {
      return null;
    }
  }

  async createGuest(characterName?: string): Promise<{ token: string; account: AccountRecord; character: CharacterSnapshot }> {
    const { account, character } = await this.repo.createGuestAccount(characterName);
    const token = this.signToken({ accountId: account.id, characterId: character.id });
    return { token, account, character };
  }

  async upgradeGuest(
    token: string,
    username: string,
    password: string,
    email?: string,
  ): Promise<{ token: string; account: AccountRecord }> {
    const payload = this.verifyToken(token);
    if (!payload) throw new EconomyError('INVALID_CREDENTIALS', 'Invalid or expired bearer token');
    const account = await this.repo.upgradeGuestAccount(payload.accountId, username, password, email);
    const refreshed = this.signToken({ accountId: payload.accountId, characterId: payload.characterId });
    return { token: refreshed, account };
  }

  async login(username: string, password: string): Promise<{ token: string; account: AccountRecord; character: CharacterSnapshot }> {
    const { account, character } = await this.repo.authenticateAccount(username, password);
    const token = this.signToken({ accountId: account.id, characterId: character.id });
    return { token, account, character };
  }
}

async function readJsonBody(req: IncomingMessage): Promise<unknown> {
  if ('body' in req && req.body && typeof req.body === 'object') return req.body;
  const chunks: Buffer[] = [];
  let total = 0;
  for await (const chunk of req) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    total += buf.length;
    if (total > 32 * 1024) throw new Error('Body too large');
    chunks.push(buf);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  return raw ? JSON.parse(raw) : {};
}

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function extractBearer(req: IncomingMessage): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  return header.slice(7).trim();
}

export interface ExpressLikeApp {
  use(fn: (req: IncomingMessage, res: ServerResponse, next: () => void) => void): void;
  get(path: string, fn: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>): void;
  post(path: string, fn: (req: IncomingMessage, res: ServerResponse) => void | Promise<void>): void;
}

export function mountPortalRoutes(
  app: ExpressLikeApp,
  deps: { auth: AuthService; repo: GameRepository; redis: RedisBus; metrics: MetricsCollector },
): void {
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    if (req.method === 'OPTIONS') {
      res.statusCode = 204;
      res.end();
      return;
    }
    next();
  });

  app.get('/health', (_req, res) => {
    sendJson(res, 200, { ok: true, service: 'aethelore-server', ts: Date.now() });
  });

  app.get('/metrics', (_req, res) => {
    const rooms = deps.redis.listRooms();
    const online = rooms.reduce((acc, r) => acc + r.clients, 0);
    sendJson(res, 200, {
      ...deps.metrics.snapshot(rooms.length, online),
      rooms,
    });
  });

  app.get('/metrics/prometheus', (_req, res) => {
    const rooms = deps.redis.listRooms();
    const online = rooms.reduce((acc, r) => acc + r.clients, 0);
    res.statusCode = 200;
    res.setHeader('Content-Type', 'text/plain; version=0.0.4; charset=utf-8');
    res.end(deps.metrics.toPrometheusText(rooms.length, online));
  });

  app.post('/api/auth/guest', async (req, res) => {
    try {
      const parsed = GuestReqSchema.parse(await readJsonBody(req));
      const result = await deps.auth.createGuest(parsed.characterName);
      sendJson(res, 201, result);
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Bad request' });
    }
  });

  app.post('/api/auth/upgrade', async (req, res) => {
    try {
      const token = extractBearer(req);
      if (!token) return sendJson(res, 401, { error: 'Missing Authorization Bearer token' });
      const parsed = UpgradeReqSchema.parse(await readJsonBody(req));
      const result = await deps.auth.upgradeGuest(token, parsed.username, parsed.password, parsed.email);
      sendJson(res, 200, result);
    } catch (err) {
      const status = err instanceof EconomyError && err.code === 'INVALID_CREDENTIALS' ? 401 : 400;
      sendJson(res, status, { error: err instanceof Error ? err.message : 'Upgrade failed', code: err instanceof EconomyError ? err.code : undefined });
    }
  });

  app.post('/api/auth/login', async (req, res) => {
    try {
      const parsed = LoginReqSchema.parse(await readJsonBody(req));
      const result = await deps.auth.login(parsed.username, parsed.password);
      sendJson(res, 200, result);
    } catch (err) {
      sendJson(res, 401, { error: err instanceof Error ? err.message : 'Invalid credentials' });
    }
  });

  app.get('/api/auth/me', async (req, res) => {
    const payload = deps.auth.verifyToken(extractBearer(req));
    if (!payload) return sendJson(res, 401, { error: 'Unauthorized' });
    const [account, character] = await Promise.all([
      deps.repo.getAccountById(payload.accountId),
      deps.repo.loadCharacter(payload.characterId),
    ]);
    if (!account || !character) return sendJson(res, 404, { error: 'Profile not found' });
    sendJson(res, 200, { account, character });
  });

  app.post('/api/rooms/resolve', async (req, res) => {
    try {
      const parsed = ResolveRoomSchema.parse(await readJsonBody(req));
      if (parsed.gotoPlayer) {
        const found = deps.redis.findPlayerByName(parsed.gotoPlayer);
        if (!found) return sendJson(res, 404, { error: `Player "${parsed.gotoPlayer}" is offline` });
        const numMatch = found.instanceKey.match(/-(\d+)$/);
        const roomNumber = numMatch ? Number.parseInt(numMatch[1]!, 10) : 1;
        return sendJson(res, 200, {
          mapId: found.mapId,
          roomNumber,
          instanceKey: found.instanceKey,
          isPrivate: roomNumber >= 1000,
          targetCell: found.cellId,
        });
      }
      const resolved = deps.redis.resolveJoinTarget(parsed.target ?? 'citadel-hub');
      if (!resolved) return sendJson(res, 404, { error: `Unknown map "${parsed.target}"` });
      sendJson(res, 200, resolved);
    } catch (err) {
      sendJson(res, 400, { error: err instanceof Error ? err.message : 'Invalid resolve payload' });
    }
  });
}
