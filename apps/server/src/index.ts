import { fileURLToPath } from 'node:url';
import { Server } from '@colyseus/core';
import { WebSocketTransport } from '@colyseus/ws-transport';
import { DrizzlePgRepository, InMemoryTransactionalRepository, type GameRepository } from '@aethelore/db';
import { AuthService, MetricsCollector, mountPortalRoutes, type ExpressLikeApp } from './services/auth.js';
import { StructuredLogger } from './services/logger.js';
import { RedisBus } from './services/redis-bus.js';
import { ZoneRoom, configureZoneRoomDeps } from './rooms/ZoneRoom.js';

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

  let repo: GameRepository;
  if (databaseUrl) {
    const pgRepo = new DrizzlePgRepository(databaseUrl);
    await pgRepo.ensureSchema();
    repo = pgRepo;
  } else {
    repo = new InMemoryTransactionalRepository();
  }

  const redis = new RedisBus(redisUrl);
  const auth = new AuthService(repo);
  const metrics = new MetricsCollector();
  const logger = new StructuredLogger('aethelore-server', Boolean(opts.silent));

  configureZoneRoomDeps({ repo, auth, redis, metrics, logger });

  const transport = new WebSocketTransport();
  const server = new Server({
    transport,
    greet: false,
    gracefullyShutdown: false,
    express: (app) => {
      mountPortalRoutes(app as unknown as ExpressLikeApp, { auth, repo, redis, metrics });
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

  return {
    server,
    port: boundPort,
    repo,
    redis,
    auth,
    metrics,
    shutdown: async () => {
      await server.gracefullyShutdown(false);
      await redis.close();
      await repo.close?.();
    },
  };
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  void createGameServer();
}
