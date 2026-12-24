import { describe, expect, it } from 'vitest';
import { InMemoryTransactionalRepository } from '@aethelore/db';
import { RedisBus } from './redis-bus.js';
import { AuthService, MetricsCollector } from './auth.js';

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
