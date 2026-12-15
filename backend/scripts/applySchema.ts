// npm run db:schema -w backend  -> creates all tables in DATABASE_URL.

import { config } from '../src/config';
import { PostgresRepository } from '../src/database/postgresRepository';

async function main() {
  if (!config.databaseUrl) throw new Error('Set DATABASE_URL in .env first');
  const repo = new PostgresRepository(config.databaseUrl, true);
  await repo.init();
  await repo.close();
  console.log('Schema applied.');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
