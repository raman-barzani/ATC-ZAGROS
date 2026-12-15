import { Router } from 'express';
import { z } from 'zod';
import type { Zagros } from '../container';
import { ah, parse, requireRole } from '../core/http';
import { SCENARIOS } from './scenarios';

const canRunSim = requireRole('instructor', 'supervisor');

export function simulationRoutes(zg: Zagros): Router {
  const r = Router();

  r.get('/sim', (_req, res) => res.json(zg.engine.status));
  r.post('/sim/start', canRunSim, (_req, res) => {
    zg.engine.start();
    res.json(zg.engine.status);
  });
  r.post('/sim/pause', canRunSim, (_req, res) => {
    zg.engine.pause();
    res.json(zg.engine.status);
  });
  r.post('/sim/speed', canRunSim, ah((req, res) => {
    const { speed } = parse(z.object({ speed: z.union([z.literal(1), z.literal(2), z.literal(4), z.literal(8)]) }), req.body);
    zg.engine.setSpeed(speed);
    res.json(zg.engine.status);
  }));
  r.post('/sim/ai-assist', canRunSim, ah((req, res) => {
    const { on } = parse(z.object({ on: z.boolean() }), req.body);
    zg.engine.setAiAssist(on);
    res.json(zg.engine.status);
  }));
  r.post('/sim/reset', canRunSim, (_req, res) => {
    zg.alerts.reset();
    zg.radio.clear();
    zg.stats.reset();
    zg.scenarios.reset();
    res.json(zg.snapshot());
  });

  // FR-18 scenarios
  r.get('/sim/scenarios', (_req, res) => res.json(SCENARIOS));
  r.post('/sim/scenarios/:name', canRunSim, (req, res) => {
    res.json(zg.scenarios.run(req.params.name, req.user!.id));
  });

  // Weather (FR-12) and wind (FR-09)
  r.get('/weather', (_req, res) => res.json({ wind: zg.weather.wind, cells: zg.weather.cells }));
  r.put('/weather/wind', canRunSim, ah((req, res) => {
    const w = parse(
      z.object({
        directionDeg: z.number().min(0).max(360),
        speedKt: z.number().min(0).max(80),
        gustKt: z.number().min(0).max(100).optional(),
      }),
      req.body,
    );
    zg.weather.setWind(w);
    res.json(zg.weather.wind);
  }));
  r.post('/weather/cells', canRunSim, ah((req, res) => {
    const c = parse(
      z.object({
        x: z.number(),
        y: z.number(),
        radiusNm: z.number().positive().max(30),
        topFt: z.number().int().min(10000).max(60000),
        driftKt: z.number().min(0).max(60).default(10),
        driftDeg: z.number().min(0).max(360).default(270),
      }),
      req.body,
    );
    res.status(201).json(zg.weather.addCell(c));
  }));
  r.delete('/weather/cells', canRunSim, (_req, res) => {
    zg.weather.clearCells();
    res.status(204).end();
  });

  return r;
}
