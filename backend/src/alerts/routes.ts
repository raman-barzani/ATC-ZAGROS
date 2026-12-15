import { Router } from 'express';
import type { Zagros } from '../container';
import { requireRole } from '../core/http';

export function alertRoutes(zg: Zagros): Router {
  const r = Router();

  r.get('/alerts', (_req, res) => res.json(zg.alerts.list()));

  r.get('/alerts/history', (req, res) => {
    res.json(zg.alerts.recent(Math.min(Number(req.query.limit ?? 100), 2000)));
  });

  r.post('/alerts/:id/ack', requireRole('approach', 'tower', 'ground', 'supervisor'), (req, res) => {
    res.json(zg.alerts.acknowledge(req.params.id, req.user!.id));
  });

  return r;
}
