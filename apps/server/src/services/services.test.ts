import { describe, expect, it, vi } from 'vitest';
import { InMemoryTransactionalRepository } from '@aethelore/db';
import { RedisBus } from './redis-bus.js';
import { AuthService, MetricsCollector, resolveAuthSecret } from './auth.js';
import { StructuredLogger } from './logger.js';
import { createGameServer } from '../index.js';

describe('report retention', () => {
  it('purges at startup without failing it when the purge fails', async () => {
    const proto = Object.getPrototypeOf(new InMemoryTransactionalRepository().social);
    const purge = vi.spyOn(proto, 'purgeReports').mockRejectedValue(new Error('db down'));
    const game = await createGameServer({ port: 0, host: '127.0.0.1', silent: true });

    const before = (purge.mock.calls[0]![0] as Date).getTime();
    expect(Date.now() - before).toBeGreaterThanOrEqual(90 * 86_400_000);
    expect(Date.now() - before).toBeLessThan(91 * 86_400_000);
    await game.shutdown();
    purge.mockRestore();
  });
});

describe('resolveAuthSecret', () => {
  const logger = new StructuredLogger('test', true);

  it('uses AUTH_SECRET when it is set', () => {
    expect(resolveAuthSecret({ NODE_ENV: 'production', AUTH_SECRET: 's3cret' }, true, logger)).toBe('s3cret');
  });

  it.each([
    ['production', { NODE_ENV: 'production' }, false],
    ['a database', {}, true],
    ['a blank value', { AUTH_SECRET: ' ' }, true],
  ])('refuses to start without it: %s', (_case, env, usesDatabase) => {
    expect(() => resolveAuthSecret(env as NodeJS.ProcessEnv, usesDatabase, logger)).toThrow('AUTH_SECRET is required');
  });

  it('generates a different secret per process for in-memory development', () => {
    const generate = () => resolveAuthSecret({} as NodeJS.ProcessEnv, false, logger);
    expect(generate()).toMatch(/^[0-9a-f]{64}$/);
    expect(generate()).not.toBe(generate());
  });
});

describe('Server Services: Room Directory, Rate Limiter & Guest-to-Account Auth', () => {
  it('auto-overflows public /join rooms when publicCap is full and isolates private >= 1000 rooms', () => {
    const bus = new RedisBus();

    // Default public room 1
    expect(bus.resolveJoinTarget('oakwood-trail')).toEqual({
      mapId: 'oakwood-trail',
      roomNumber: 1,
      instanceKey: 'oakwood-trail-1',
      isPrivate: false,
    });

    // Fill oakwood-trail-1 to publicCap (6)
    bus.updateRoomDirectory({
      instanceKey: 'oakwood-trail-1',
      mapId: 'oakwood-trail',
      roomNumber: 1,
      isPrivate: false,
      clients: 6,
      publicCap: 6,
    });

    // Next public /join auto-overflows to oakwood-trail-2
    expect(bus.resolveJoinTarget('oakwood-trail')).toEqual({
      mapId: 'oakwood-trail',
      roomNumber: 2,
      instanceKey: 'oakwood-trail-2',
      isPrivate: false,
    });

    // Explicit private instance >= 1000 stays private
    expect(bus.resolveJoinTarget('fracture-rift-9999')).toEqual({
      mapId: 'fracture-rift',
      roomNumber: 9999,
      instanceKey: 'fracture-rift-9999',
      isPrivate: true,
    });

    // Unknown map returns null
    expect(bus.resolveJoinTarget('unknown-zone-1')).toBeNull();
    expect(bus.resolveJoinTarget('constructor')).toBeNull();
    expect(bus.resolveJoinTarget('citadel-hub-99999999999999999999')).toBeNull();
  });

  it('enforces sliding-window packet rate limit and resets after window expires', () => {
    const bus = new RedisBus();
    const t0 = 10000;
    expect(bus.checkRateLimit('sess1:chat', 2, 1000, t0)).toBe(true);
    expect(bus.checkRateLimit('sess1:chat', 2, 1000, t0 + 100)).toBe(true);
    expect(bus.checkRateLimit('sess1:chat', 2, 1000, t0 + 200)).toBe(false);
    expect(bus.checkRateLimit('sess1:chat', 2, 1000, t0 + 1001)).toBe(true);
  });

  it('signs and verifies HMAC bearer tokens and rejects tampered payloads', async () => {
    const repo = new InMemoryTransactionalRepository();
    const auth = new AuthService(repo, 'test-secret-key');

    const guest = await auth.createGuest('AuthTester');
    const verified = auth.verifyToken(guest.token);
    expect(verified?.accountId).toBe(guest.account.id);
    expect(verified?.characterId).toBe(guest.character.id);

    // Tampered token MUST fail verification
    const tampered = `${guest.token.slice(0, -4)}AAAA`;
    expect(auth.verifyToken(tampered)).toBeNull();

    // Guest-to-Account upgrade preserves IDs
    const upgraded = await auth.upgradeGuest(guest.token, 'auth_tester', 'Secret#99', 'auth@aethelore.dev');
    expect(upgraded.account.id).toBe(guest.account.id);
    expect(upgraded.account.isGuest).toBe(false);

    const loggedIn = await auth.login('auth_tester', 'Secret#99');
    expect(loggedIn.character.id).toBe(guest.character.id);
  });

  it('computes tick latency quantiles and exports Prometheus exposition format', () => {
    const metrics = new MetricsCollector();
    metrics.recordTickMs(0.4);
    metrics.recordTickMs(0.9);
    metrics.recordTickMs(2.5);
    metrics.totalCombatEvents = 42;
    metrics.rateLimitDrops = 3;
    metrics.invalidIntentDrops = 1;

    const prom = metrics.toPrometheusText(2, 18);
    expect(prom).toContain('aethelore_active_rooms 2');
    expect(prom).toContain('aethelore_online_players 18');
    expect(prom).toContain('aethelore_combat_events_total 42');
    expect(prom).toContain('aethelore_rate_limit_drops_total 3');
    expect(prom).toContain('aethelore_tick_latency_ms{quantile="0.95"}');
  });
});
