// Express application: public routes, then everything behind login.

import cors from 'cors';
import express from 'express';
import { AIRPORT, FIXES, FREQUENCIES, MSAW_SECTORS, RUNWAYS, STANDS, TAXIWAYS } from '../../shared/airport';
import { alertRoutes } from './alerts/routes';
import { clearanceRoutes } from './clearances/routes';
import type { Zagros } from './container';
import type { AuthService } from './core/auth';
import { authRoutes } from './core/authRoutes';
import { errorHandler, requireAuth } from './core/http';
import { databaseRoutes } from './database/routes';
import { flightRoutes } from './flights/routes';
import { runwayRoutes } from './runway/routes';
import { simulationRoutes } from './simulation/routes';

export function createApp(zg: Zagros, auth: AuthService, corsOrigin: string[]) {
  const app = express();
  app.disable('x-powered-by');
  app.use(cors({ origin: corsOrigin }));
  app.use(express.json({ limit: '1mb' }));

  // Public
  app.get('/health', (_req, res) =>
    res.json({ ok: true, storage: zg.repo.kind, sim: zg.engine.status, dbWriteFailures: zg.recorder.failures }),
  );
  app.use(authRoutes(auth));

  // Everything below needs a valid token (NFR-04)
  const api = express.Router();
  api.use(requireAuth(auth));
  api.get('/snapshot', (_req, res) => res.json(zg.snapshot()));
  api.get('/airport', (_req, res) =>
    res.json({ airport: AIRPORT, runways: RUNWAYS, frequencies: FREQUENCIES, taxiways: TAXIWAYS, stands: STANDS, fixes: FIXES, msawSectors: MSAW_SECTORS }),
  );
  api.use(flightRoutes(zg));
  api.use(clearanceRoutes(zg));
  api.use(runwayRoutes(zg));
  api.use(alertRoutes(zg));
  api.use(simulationRoutes(zg));
  api.use(databaseRoutes(zg));
  app.use(api);

  app.use((_req, res) => res.status(404).json({ error: 'NOT_FOUND', message: 'No such route' }));
  app.use(errorHandler);
  return app;
}
