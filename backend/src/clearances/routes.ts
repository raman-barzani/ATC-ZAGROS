import { Router } from 'express';
import { z } from 'zod';
import type { Zagros } from '../container';
import { ah, parse } from '../core/http';

const ClearanceBody = z
  .object({
    flightId: z.string().optional(),
    callsign: z.string().optional(),
    type: z.enum([
      'HEADING', 'ALTITUDE', 'SPEED', 'APPROACH', 'LAND', 'GOAROUND', 'HOLD', 'RESUME',
      'IFR', 'PUSHBACK', 'TAXI', 'LINEUP', 'TAKEOFF', 'CONTACT',
    ]),
    value: z.number().int().optional(),
    runway: z.string().optional(), // "RWY36" or "36"
    frequency: z.string().optional(),
    idempotencyKey: z.string().max(100).optional(),
  })
  .refine((b) => b.flightId || b.callsign, { message: 'flightId or callsign is required' });

export function clearanceRoutes(zg: Zagros): Router {
  const r = Router();

  /**
   * POST /clearances  e.g. { "callsign": "PGT1831", "type": "LAND", "runway": "RWY36" }
   * Header "Idempotency-Key" (or body.idempotencyKey) makes retries safe (NFR-06).
   * 201 issued | 200 duplicate | 403 wrong role | 404 no flight | 409 RUNWAY NOT CLEAR | 422 not allowed now
   */
  r.post('/clearances', ah((req, res) => {
    const body = parse(ClearanceBody, req.body);
    const key = (req.header('Idempotency-Key') ?? body.idempotencyKey) || undefined;
    const { clearance, duplicate } = zg.clearances.issue(
      { ...body, idempotencyKey: key },
      { controllerId: req.user!.id, role: req.user!.role },
    );
    res.status(duplicate ? 200 : 201).json({ clearance, duplicate });
  }));

  r.get('/clearances', (req, res) => {
    const limit = Math.min(Number(req.query.limit ?? 200), 1000);
    res.json(zg.clearances.list(req.query.flightId as string | undefined, limit));
  });

  // FR-13 radio log
  r.get('/radio', (req, res) => {
    res.json(
      zg.radio.list({
        callsign: req.query.callsign as string | undefined,
        frequency: req.query.frequency as string | undefined,
        limit: Math.min(Number(req.query.limit ?? 200), 1000),
      }),
    );
  });

  return r;
}
