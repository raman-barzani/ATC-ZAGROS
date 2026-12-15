import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';

// Load .env from the folder you run in, or the repo root when run from backend/.
loadEnv({ path: [resolve(process.cwd(), '.env'), resolve(process.cwd(), '..', '.env')] });

const env = process.env;

export const config = {
  port: Number(env.PORT ?? 4000),
  nodeEnv: env.NODE_ENV ?? 'development',
  databaseUrl: env.DATABASE_URL || null, // empty = in-memory storage
  jwtSecret: env.JWT_SECRET ?? 'dev-only-change-me',
  jwtExpiresIn: env.JWT_EXPIRES_IN ?? '8h', // one controller shift
  mfaRequired: env.MFA_REQUIRED === 'true',
  corsOrigin: (env.CORS_ORIGIN ?? 'http://localhost:5173').split(',').map((s) => s.trim()),
  simAutostart: env.SIM_AUTOSTART !== 'false',
  seedPassword: env.SEED_PASSWORD ?? 'zagros123',
};

if (config.nodeEnv === 'production' && config.jwtSecret === 'dev-only-change-me') {
  throw new Error('JWT_SECRET must be set in production');
}
