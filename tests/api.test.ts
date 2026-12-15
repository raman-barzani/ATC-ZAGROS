// HTTP-level tests with supertest: login, role checks and status codes.

import request from 'supertest';
import { beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../backend/src/app';
import { createZagros } from '../backend/src/container';
import { AuthService } from '../backend/src/core/auth';
import { createArrival, createVehicle } from '../backend/src/flights/factory';

const auth = new AuthService({ secret: 'test', expiresIn: '1h', mfaRequired: false });
auth.seed('zagros123');
const zg = createZagros({ loadDefaultTraffic: false });
const app = createApp(zg, auth, ['http://localhost:5173']);
const tokens: Record<string, string> = {};

beforeAll(async () => {
  for (const u of ['tower', 'ops', 'approach', 'instructor']) {
    const res = await request(app).post('/auth/login').send({ username: u, password: 'zagros123' });
    tokens[u] = res.body.token;
  }
});

const as = (user: string) => ({ Authorization: `Bearer ${tokens[user]}` });

describe('API', () => {
  it('health is public, everything else needs a token', async () => {
    expect((await request(app).get('/health')).status).toBe(200);
    expect((await request(app).get('/snapshot')).status).toBe(401);
    expect((await request(app).get('/snapshot').set(as('tower'))).status).toBe(200);
  });

  it('wrong password gives 401', async () => {
    const res = await request(app).post('/auth/login').send({ username: 'tower', password: 'x' });
    expect(res.status).toBe(401);
  });

  it('read-only users get 403 on any command', async () => {
    const res = await request(app).post('/clearances').set(as('ops')).send({ callsign: 'X', type: 'LAND' });
    expect(res.status).toBe(403);
  });

  it('POST /clearances returns 409 RUNWAY NOT CLEAR', async () => {
    const f = zg.store.add(createArrival({ callsign: 'OS92', squawk: '4102', x: 0, y: -5, altitudeFt: 2900 }));
    f.state = 'Final';
    f.approachCleared = true;
    f.position = 'tower';
    const car = zg.store.add(createVehicle({ callsign: 'FOLLOW-ME 3', x: 0, y: 0 }));
    zg.runways.updateOccupancy();

    const res = await request(app).post('/clearances').set(as('tower')).send({ callsign: 'OS92', type: 'LAND', runway: 'RWY36' });
    expect(res.status).toBe(409);
    expect(res.body.message).toMatch(/RUNWAY NOT CLEAR/);

    zg.store.remove(car.id);
    zg.runways.updateOccupancy();
    const ok = await request(app)
      .post('/clearances')
      .set(as('tower'))
      .set('Idempotency-Key', 'land-os92-1')
      .send({ callsign: 'OS92', type: 'LAND', runway: 'RWY36' });
    expect(ok.status).toBe(201);
    expect(ok.body.clearance.phraseology).toMatch(/cleared to land/);

    const again = await request(app)
      .post('/clearances')
      .set(as('tower'))
      .set('Idempotency-Key', 'land-os92-1')
      .send({ callsign: 'OS92', type: 'LAND', runway: 'RWY36' });
    expect(again.status).toBe(200);
    expect(again.body.duplicate).toBe(true);
  });

  it('validates request bodies', async () => {
    const res = await request(app).post('/clearances').set(as('approach')).send({ type: 'FLY_TO_MOON' });
    expect(res.status).toBe(400);
  });

  it('only instructors and supervisors run scenarios', async () => {
    expect((await request(app).post('/sim/scenarios/WIND_SHIFT').set(as('tower'))).status).toBe(403);
    const res = await request(app).post('/sim/scenarios/WIND_SHIFT').set(as('instructor'));
    expect(res.status).toBe(200);
    expect(zg.activeRunway()).toBe('18');
  });

  it('replay is limited to 30 minutes', async () => {
    const to = new Date();
    const from = new Date(to.getTime() - 31 * 60 * 1000);
    const res = await request(app)
      .get('/replay')
      .query({ from: from.toISOString(), to: to.toISOString() })
      .set(as('instructor'));
    expect(res.status).toBe(400);
  });
});
