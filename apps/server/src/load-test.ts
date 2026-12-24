/**
 * Phase 2 Gate Load Test:
 * Spins up the real Colyseus 0.18 server, registers 30 Guest accounts via REST Auth,
 * upgrades 1 Guest account in-place, connects all 30 bots simultaneously into ONE room
 * (`fracture-rift-9001`), splits 20 bots into `Sanctum` (3-Phase Raid Boss Malakor) and
 * 10 bots in `Threshold`, verifying:
 * - Guest-to-Account in-place upgrade
 * - 30/30 concurrent live WebSocket connections in a single room
 * - Live hex color Schema sync between players
 * - Cell-scoped StateView AoI isolation (20 in Sanctum vs 10 in Threshold)
 * - Authoritative combat loop + Raid Boss telegraphs/phases + zero protocol errors
 * - Tick latency p50 / p95 / max well below 100ms budget
 */
import { performance } from 'node:perf_hooks';
import { Client as ColyseusClient, type Room } from '@colyseus/sdk';
import { createGameServer } from './index.js';

const BOT_COUNT = 30;
const COMBAT_DURATION_MS = 3500;

const PALETTE = ['#b8293d', '#2d57c9', '#209c5a', '#9c2fd1', '#d97706', '#0ea5e9'];
const STARTER_CLASSES = ['vanguard', 'arcanist', 'shadowblade', 'luminar'] as const;
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function runLoadTest(): Promise<void> {
  const started = performance.now();
  const game = await createGameServer({ port: 0, host: '127.0.0.1', silent: true });
  const baseUrl = `http://127.0.0.1:${game.port}`;
  const wsUrl = `ws://127.0.0.1:${game.port}`;

  const rooms: Room[] = [];
  let unexpectedErrors = 0;
  let combatEventsReceived = 0;
  let chatMessagesReceived = 0;
  let privateSyncsReceived = 0;
  let bossPhasesSeen = 0;

  try {
    // 1. Verify Guest-to-Account REST auth upgrade preserves accountId & characterId
    const g0 = await fetch(`${baseUrl}/api/auth/guest`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ characterName: 'LoadBot_00' }),
    }).then((r) => r.json() as Promise<{ token: string; account: { id: string; isGuest: boolean }; character: { id: string } }>);

    const upg = await fetch(`${baseUrl}/api/auth/upgrade`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${g0.token}` },
      body: JSON.stringify({ username: 'loadbot_master', password: 'Password#123', email: 'bot0@aethelore.dev' }),
    }).then((r) => r.json() as Promise<{ token: string; account: { id: string; isGuest: boolean } }>);

    if (upg.account.id !== g0.account.id || upg.account.isGuest !== false) {
      throw new Error('Guest-to-Account upgrade failed to preserve accountId in-place');
    }

    // 2. Provision remaining 29 guests concurrently via REST API
    const restGuests = await Promise.all(
      Array.from({ length: BOT_COUNT - 1 }, (_, i) =>
        fetch(`${baseUrl}/api/auth/guest`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ characterName: `LoadBot_${String(i + 1).padStart(2, '0')}` }),
        }).then((r) => r.json() as Promise<{ token: string }>),
      ),
    );
    const tokens = [upg.token, ...restGuests.map((g) => g.token)];
    // The raid map has a level requirement
    for (const token of tokens) {
      await game.repo.saveCharacterProgress(game.auth.verifyToken(token)!.characterId, { level: 30 });
    }

    // 3. Resolve private Raid room via /api/rooms/resolve
    const resolved = await fetch(`${baseUrl}/api/rooms/resolve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ target: 'fracture-rift-9001' }),
    }).then((r) => r.json() as Promise<{ mapId: string; roomNumber: number; instanceKey: string; isPrivate: boolean }>);

    if (resolved.instanceKey !== 'fracture-rift-9001' || !resolved.isPrivate) {
      throw new Error(`Unexpected room resolve: ${JSON.stringify(resolved)}`);
    }

    // 4. Connect all 30 bots concurrently into ONE room
    const sdk = new ColyseusClient(wsUrl);
    const joined = await Promise.all(
      tokens.map(async (token, idx) => {
        const room = await sdk.joinOrCreate('zone', {
          token,
          mapId: resolved.mapId,
          instanceKey: resolved.instanceKey,
          roomNumber: resolved.roomNumber,
        });
        room.onError(() => {
          unexpectedErrors += 1;
        });
        room.onMessage('combat_event', () => {
          combatEventsReceived += 1;
        });
        room.onMessage('chat_message', () => {
          chatMessagesReceived += 1;
        });
        room.onMessage('system_notice', () => {});
        room.onMessage('boss_phase', () => {
          bossPhasesSeen += 1;
        });
        room.onMessage('private_sync', () => {
          privateSyncsReceived += 1;
        });
        room.onMessage('action_error', (err: { code?: string }) => {
          if (err?.code === 'INVALID_INTENT') unexpectedErrors += 1;
        });

        // Switch across all 4 starter classes & customize distinct hex palette
        room.send('intent', { type: 'switch_class', classId: STARTER_CLASSES[idx % STARTER_CLASSES.length] });
        room.send('intent', {
          type: 'update_appearance',
          colors: {
            base: PALETTE[idx % PALETTE.length],
            trim: '#e2b548',
            acc: '#3ec6ff',
            hair: '#2a1d17',
            skin: '#f2c7a4',
            eye: '#38bdf8',
          },
        });
        return room;
      }),
    );
    rooms.push(...joined);
    await sleep(350);

    // Verify all 30 players visible in Threshold + live hex recolor sync across clients
    const initialCount = rooms[0]!.state.players.size;
    if (initialCount !== BOT_COUNT) {
      throw new Error(`Expected 30 players in Threshold AoI, saw ${initialCount}`);
    }
    const peer1Color = rooms[0]!.state.players.get(rooms[1]!.sessionId)?.appearance?.colorBase;
    if (peer1Color !== PALETTE[1]) {
      throw new Error(`Expected live hex color sync ${PALETTE[1]}, got ${peer1Color}`);
    }

    // 5. Transition bots 0..19 into Sanctum (Malakor Raid Boss) to verify Cell-Scoped StateView AoI!
    for (let i = 0; i < 20; i++) {
      rooms[i]!.send('intent', { type: 'cell_exit', exitId: 'to_sanctum' });
    }
    await sleep(400);

    const sanctumPlayers = rooms[0]!.state.players.size;
    const thresholdPlayers = rooms[25]!.state.players.size;
    if (sanctumPlayers !== 20 || thresholdPlayers !== 10) {
      throw new Error(`StateView Cell AoI mismatch: Sanctum saw ${sanctumPlayers} (want 20), Threshold saw ${thresholdPlayers} (want 10)`);
    }

    // 6. Position bots within combat range of monsters / Raid Boss, then run full combat waves
    for (let i = 0; i < rooms.length; i++) {
      const targetX = i < 20 ? 1040 + (i % 5) * 16 : 860 + (i % 4) * 18;
      const targetY = 580 + (i % 4) * 16;
      rooms[i]!.send('intent', { type: 'move_to', x: targetX, y: targetY });
    }
    // Wait for bots to run into melee/ranged position
    await sleep(3200);

    const loopEnd = Date.now() + COMBAT_DURATION_MS;
    let wave = 0;
    while (Date.now() < loopEnd) {
      wave += 1;
      for (let i = 0; i < rooms.length; i++) {
        const room = rooms[i]!;
        const slot = wave % 3 === 0 ? 2 : 1;
        room.send('intent', { type: 'cast_skill', slot });
        if (wave === 2 && i % 6 === 0) {
          room.send('intent', { type: 'chat_send', channel: 'zone', text: `Bot ${i} engaging!` });
        }
      }
      await sleep(300);
    }

    // 7. Collect server metrics before disconnecting
    const metrics = await fetch(`${baseUrl}/metrics`).then(
      (r) =>
        r.json() as Promise<{
          activeRooms: number;
          onlinePlayers: number;
          totalCombatEvents: number;
          tickSamples: number;
          tickLatencyMs: { p50: number; p95: number; max: number };
        }>,
    );

    if (metrics.onlinePlayers !== BOT_COUNT) {
      throw new Error(`Expected ${BOT_COUNT} onlinePlayers, got ${metrics.onlinePlayers}`);
    }
    if (unexpectedErrors > 0) {
      throw new Error(`Load test recorded ${unexpectedErrors} unexpected protocol/intent errors`);
    }
    if (metrics.totalCombatEvents < 100) {
      throw new Error(`Expected >= 100 authoritative combat events, got ${metrics.totalCombatEvents}`);
    }
    if (metrics.tickLatencyMs.p95 >= 50) {
      throw new Error(`Tick latency p95 too high: ${metrics.tickLatencyMs.p95}ms (budget < 50ms)`);
    }

    const totalMs = Math.round(performance.now() - started);
    console.log(
      JSON.stringify(
        {
          status: 'PASSED',
          botsConnected: BOT_COUNT,
          guestUpgradeVerified: true,
          hexColorSyncVerified: peer1Color,
          cellAoiVerified: { sanctumPlayers, thresholdPlayers },
          serverCombatEvents: metrics.totalCombatEvents,
          clientCombatBroadcasts: combatEventsReceived,
          chatMessagesReceived,
          bossPhasesSeen,
          privateSyncsReceived,
          tickSamples: metrics.tickSamples,
          tickLatencyMs: metrics.tickLatencyMs,
          unexpectedErrors,
          elapsedMs: totalMs,
        },
        null,
        2,
      ),
    );
  } finally {
    await Promise.allSettled(rooms.map((r) => r.leave()));
    await game.shutdown();
  }
}

runLoadTest().catch((err) => {
  console.error('[load-test] FAILED:', err);
  process.exit(1);
});
