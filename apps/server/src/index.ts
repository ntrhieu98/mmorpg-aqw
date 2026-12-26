import { fileURLToPath } from 'node:url';
// @ts-expect-error express ships no types, and one static handler does not justify another package
import express from 'express';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { DrizzlePgRepository, InMemoryTransactionalRepository, type GameRepository } from '@aethelore/db';
import { REPORT_RETENTION_DAYS } from '@aethelore/shared';
import { AuthService, MetricsCollector, mountPortalRoutes, resolveAuthSecret, type ExpressLikeApp } from './services/auth.js';
import { StructuredLogger } from './services/logger.js';
import { internalCause } from './services/public-error.js';
import { RedisBus } from './services/redis-bus.js';
import { ZoneRoom, configureZoneRoomDeps } from './rooms/ZoneRoom.js';

const SHUTDOWN_TIMEOUT_MS = 10_000;
/** Present after `pnpm build`; in development Vite serves the client instead. */
const CLIENT_DIST = fileURLToPath(new URL('../../client/dist', import.meta.url));
const DAY_MS = 24 * 60 * 60 * 1000;

export interface ServerBootstrapOptions {
  port?: number;
  host?: string;
  databaseUrl?: string;
  redisUrl?: string;
  silent?: boolean;
}

export interface RunningGameServer {
  server: Server;
  port: number;
  repo: GameRepository;
  redis: RedisBus;
  auth: AuthService;
  metrics: MetricsCollector;
  shutdown: () => Promise<void>;
}

export async function createGameServer(opts: ServerBootstrapOptions = {}): Promise<RunningGameServer> {
  const port = opts.port ?? Number(process.env.PORT ?? 2567);
  const host = opts.host ?? process.env.HOST ?? '127.0.0.1';
  const databaseUrl = opts.databaseUrl ?? process.env.DATABASE_URL;
  const redisUrl = opts.redisUrl ?? process.env.REDIS_URL;
  const logger = new StructuredLogger('aethelore-server', Boolean(opts.silent));
  // Before opening any connection, so a misconfigured server exits instead of hanging
  const authSecret = resolveAuthSecret(process.env, Boolean(databaseUrl), logger);

  let repo: GameRepository;
  if (databaseUrl) {
    const pgRepo = new DrizzlePgRepository(databaseUrl);
    await pgRepo.ensureSchema();
    repo = pgRepo;
  } else {
    repo = new InMemoryTransactionalRepository();
  }

  const redis = new RedisBus(redisUrl);
  const auth = new AuthService(repo, authSecret);
  const metrics = new MetricsCollector();

  configureZoneRoomDeps({ repo, auth, redis, metrics, logger, devCommands: process.env.ENABLE_DEV_COMMANDS === 'true' });

  const transport = new WebSocketTransport();
  const server = new Server({
    transport,
    greet: false,
    gracefullyShutdown: false,
    express: (app) => {
      mountPortalRoutes(app as unknown as ExpressLikeApp, { auth, repo, redis, metrics, logger });
      app.use(express.static(CLIENT_DIST));
    },
  });

  server.define('zone', ZoneRoom).filterBy(['instanceKey']);

  await server.listen(port, host);
  const actualAddr = transport.server?.address();
  const boundPort = typeof actualAddr === 'object' && actualAddr ? actualAddr.port : port;

  logger.info('server_listening', {
    url: `http://${host}:${boundPort}`,
    db: databaseUrl ? 'postgres' : 'memory',
    redis: redisUrl ? 'redis' : 'memory',
  });

  const purgeReports = async () => {
    try {
      await repo.social.purgeReports(new Date(Date.now() - REPORT_RETENTION_DAYS * DAY_MS));
    } catch (err) {
      logger.error('report_purge_failed', { error: internalCause(err) });
    }
  };
  // Not awaited: a slow or failing purge must not hold up startup
  void purgeReports();
  const purgeTimer = setInterval(() => void purgeReports(), DAY_MS);
  purgeTimer.unref();

  return {
    server,
    port: boundPort,
    repo,
    redis,
    auth,
    metrics,
    shutdown: async () => {
      clearInterval(purgeTimer);
      await server.gracefullyShutdown(false);
      await redis.close();
      await repo.close?.();
    },
  };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  try {
    const game = await createGameServer();
    let stopping = false;
    const stop = () => {
      // Ctrl+C can arrive twice: from the terminal and from the pnpm/tsx parent process
      if (stopping) return;
      stopping = true;
      setTimeout(() => {
        console.error('Shutdown timed out; some progress may not be saved');
        process.exit(1);
      }, SHUTDOWN_TIMEOUT_MS).unref();
      game.shutdown().then(
        () => process.exit(0),
        (err) => {
          console.error(err);
          process.exit(1);
        },
      );
    };
    process.on('SIGINT', stop);
    process.on('SIGTERM', stop);
  } catch (err) {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  }
}
