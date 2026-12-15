// Entry point: storage -> simulation -> HTTP API -> WebSocket.

import { createServer } from 'node:http';
import { createApp } from './app';
import { config } from './config';
import { createZagros } from './container';
import { AuthService } from './core/auth';
import { MemoryRepository } from './database/memoryRepository';
import { PostgresRepository } from './database/postgresRepository';
import type { Repository } from './database/repository';
import { attachRealtime } from './realtime/socket';

async function main() {
  let repo: Repository = new MemoryRepository();
  if (config.databaseUrl) {
    const pg = new PostgresRepository(config.databaseUrl);
    try {
      await pg.init();
      repo = pg;
      console.log('[db] connected to PostgreSQL');
    } catch (err) {
      console.error('[db] PostgreSQL unavailable, falling back to in-memory storage', err);
    }
  } else {
    console.log('[db] DATABASE_URL not set: using in-memory storage');
  }

  const auth = new AuthService({ secret: config.jwtSecret, expiresIn: config.jwtExpiresIn, mfaRequired: config.mfaRequired });
  auth.seed(config.seedPassword);

  const zg = createZagros({ repo });
  const app = createApp(zg, auth, config.corsOrigin);
  const server = createServer(app);
  attachRealtime(server, zg, auth, config.corsOrigin);

  server.listen(config.port, () => {
    console.log(`[zagros] API on http://localhost:${config.port}  (active runway ${zg.activeRunway()})`);
  });
  if (config.simAutostart) zg.engine.start();

  const shutdown = async () => {
    console.log('[zagros] shutting down');
    zg.engine.stop();
    server.close();
    await repo.close();
    process.exit(0);
  };
  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
