import { Router } from 'express';
import type { Zagros } from '../container';
import { badRequest } from '../core/errors';
import { ah, requireRole } from '../core/http';
import { MAX_REPLAY_MS } from './repository';

function range(q: Record<string, unknown>, defaultMs: number) {
  const to = q.to ? new Date(String(q.to)) : new Date();
  const from = q.from ? new Date(String(q.from)) : new Date(to.getTime() - defaultMs);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) throw badRequest('from/to must be ISO dates');
  if (from >= to) throw badRequest('"from" must be before "to"');
  return { from, to };
}

export function databaseRoutes(zg: Zagros): Router {
  const r = Router();

  // NFR-08 audit trail
  r.get('/audit', requireRole('supervisor', 'admin'), ah(async (req, res) => {
    const { from, to } = range(req.query, 60 * 60 * 1000);
    const limit = Math.min(Number(req.query.limit ?? 500), 5000);
    res.json(await zg.repo.queryAudit(from.toISOString(), to.toISOString(), limit));
  }));

  // FR-14 replay of any 30-minute window
  r.get('/replay', requireRole('supervisor', 'instructor'), ah(async (req, res) => {
    const { from, to } = range(req.query, 5 * 60 * 1000);
    if (to.getTime() - from.getTime() > MAX_REPLAY_MS) throw badRequest('Replay window is at most 30 minutes');
    res.json(await zg.repo.replay(from.toISOString(), to.toISOString()));
  }));

  // FR-19 statistics
  r.get('/stats', (_req, res) => res.json(zg.stats.get()));

  return r;
}
