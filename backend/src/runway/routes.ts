import { Router } from 'express';
import { z } from 'zod';
import type { Zagros } from '../container';
import { ah, parse, requireRole } from '../core/http';
import { newId, nowIso } from '../core/ids';
import { recommendRunway } from './activeRunway';
import { departureRoute } from './taxiRouting';

// URLs can't contain "18/36", so the API uses "18-36".
const fromUrl = (id: string) => id.replace('-', '/');

export function runwayRoutes(zg: Zagros): Router {
  const r = Router();

  r.get('/runways', (_req, res) => {
    res.json({ active: zg.activeRunway(), runways: zg.runways.list() });
  });

  // FR-09
  r.get('/runways/recommendation', (_req, res) => {
    res.json({ ...recommendRunway(zg.weather.wind), wind: zg.weather.wind, inUse: zg.activeRunway() });
  });

  // Override the recommended runway (null = follow the wind again)
  r.put('/runways/active', requireRole('supervisor', 'tower'), ah((req, res) => {
    const { runway } = parse(z.object({ runway: z.string().nullable() }), req.body);
    zg.setActiveRunway(runway);
    audit(zg, req.user!.id, 'runway.active', 'runway', runway ?? 'auto', { active: zg.activeRunway() });
    res.json({ active: zg.activeRunway() });
  }));

  r.post('/runways/:id/close', requireRole('supervisor'), (req, res) => {
    zg.runways.setClosed(fromUrl(req.params.id), true);
    audit(zg, req.user!.id, 'runway.close', 'runway', fromUrl(req.params.id), { closed: true });
    res.json(zg.runways.runwayOf(fromUrl(req.params.id)));
  });

  r.post('/runways/:id/open', requireRole('supervisor'), (req, res) => {
    zg.runways.setClosed(fromUrl(req.params.id), false);
    audit(zg, req.user!.id, 'runway.open', 'runway', fromUrl(req.params.id), { closed: false });
    res.json(zg.runways.runwayOf(fromUrl(req.params.id)));
  });

  // FR-22 preview of the automatic taxi route for a departure
  r.get('/taxi-route/:flightId', (req, res) => {
    const f = zg.store.require({ flightId: req.params.flightId });
    res.json(departureRoute(f.track, f.runway ?? zg.activeRunway()));
  });

  return r;
}

function audit(zg: Zagros, actor: string, action: string, entity: string, entityId: string, after: unknown) {
  zg.bus.emit('audit', { id: newId('aud'), time: nowIso(), actor, action, entity, entityId, before: null, after });
}
