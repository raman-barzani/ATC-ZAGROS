import { Router } from 'express';
import { z } from 'zod';
import type { Zagros } from '../container';
import { notFound } from '../core/errors';
import { ah, parse, requireRole } from '../core/http';
import { createArrival, createDeparture, createOverflight, createVehicle } from './factory';
import { computeSequence } from './sequencer';
import { nextStates } from './stateMachine';

const Squawk = z.string().regex(/^[0-7]{4}$/, '4 octal digits');

const CreateFlightBody = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('arrival'),
    callsign: z.string().min(2).max(10),
    squawk: Squawk.optional(),
    aircraftType: z.string().optional(),
    origin: z.string().optional(),
    fix: z.string().optional(),
    altitudeFt: z.number().int().min(2000).max(45000).optional(),
    speedKt: z.number().int().min(140).max(350).optional(),
  }),
  z.object({
    kind: z.literal('departure'),
    callsign: z.string().min(2).max(10),
    squawk: Squawk.optional(),
    aircraftType: z.string().optional(),
    destination: z.string().optional(),
    stand: z.string().optional(),
  }),
  z.object({
    kind: z.literal('overflight'),
    callsign: z.string().min(2).max(10),
    squawk: Squawk.optional(),
    x: z.number(),
    y: z.number(),
    headingDeg: z.number().min(0).max(360),
    altitudeFt: z.number().int().min(10000).max(45000),
  }),
  z.object({
    kind: z.literal('vehicle'),
    callsign: z.string().min(2).max(14),
    x: z.number(),
    y: z.number(),
  }),
]);

const FlightPlanBody = z.object({
  callsign: z.string().min(2),
  squawk: Squawk,
  aircraftType: z.string().min(2),
  origin: z.string().length(4),
  destination: z.string().length(4),
  requestedLevel: z.number().int().optional(),
  route: z.string().optional(),
});

export function flightRoutes(zg: Zagros): Router {
  const r = Router();
  const t = () => zg.engine.status.simTimeSec;

  r.get('/flights', (req, res) => {
    let list = zg.snapshot().flights;
    if (req.query.kind) list = list.filter((f) => f.kind === req.query.kind);
    if (req.query.state) list = list.filter((f) => f.state === req.query.state);
    res.json(list);
  });

  r.get('/flights/:id', (req, res) => {
    const f = zg.store.get(req.params.id) ?? zg.store.byCallsign(req.params.id);
    if (!f) throw notFound(`Flight ${req.params.id} not found`);
    res.json({ ...f, nextStates: nextStates(f.kind, f.state), clearances: zg.clearances.list(f.id, 50) });
  });

  // Instructor / supervisor: add traffic for training (FR-18)
  r.post('/flights', requireRole('instructor', 'supervisor'), ah((req, res) => {
    const b = parse(CreateFlightBody, req.body);
    const squawk = 'squawk' in b && b.squawk ? b.squawk : zg.scenarios.nextSquawk();
    const f =
      b.kind === 'arrival'
        ? createArrival({ ...b, squawk }, t())
        : b.kind === 'departure'
          ? createDeparture({ ...b, squawk }, t())
          : b.kind === 'overflight'
            ? createOverflight({ ...b, squawk }, t())
            : createVehicle(b, t());
    zg.store.add(f);
    res.status(201).json(f);
  }));

  r.delete('/flights/:id', requireRole('instructor', 'supervisor'), (req, res) => {
    const f = zg.store.require({ flightId: req.params.id });
    zg.store.remove(f.id);
    res.status(204).end();
  });

  // Change squawk, e.g. to simulate 7700/7600/7500 (FR-11)
  r.post('/flights/:id/squawk', requireRole('instructor', 'supervisor'), ah((req, res) => {
    const { squawk } = parse(z.object({ squawk: Squawk }), req.body);
    const f = zg.store.require({ flightId: req.params.id });
    f.squawk = squawk;
    f.emergency = squawk === '7700' || squawk === '7600' || squawk === '7500' ? squawk : null;
    zg.store.touch(f);
    res.json(f);
  }));

  // FR-17 handoff to Kirkuk ACC
  r.post('/flights/:id/handoff', requireRole('approach', 'supervisor'), (req, res) => {
    const f = zg.store.require({ flightId: req.params.id });
    res.json(zg.handoff.request(f, t()));
  });

  // FR-08 arrival sequence
  r.get('/sequence', (_req, res) => {
    res.json(computeSequence(zg.store.all(), zg.activeRunway()));
  });

  // FR-16 flight plans
  r.get('/flight-plans', (_req, res) => res.json(zg.plans.list()));
  r.post('/flight-plans', requireRole('supervisor', 'approach', 'instructor'), ah((req, res) => {
    const plans = parse(z.union([FlightPlanBody, z.array(FlightPlanBody)]), req.body);
    res.status(201).json(zg.plans.import(Array.isArray(plans) ? plans : [plans], req.user!.id));
  }));

  return r;
}
