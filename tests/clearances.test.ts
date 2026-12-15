import { beforeEach, describe, expect, it } from 'vitest';
import { telephony } from '../backend/src/clearances/phraseology';
import { createZagros, type Zagros } from '../backend/src/container';
import { AppError } from '../backend/src/core/errors';
import { createArrival, createDeparture, createVehicle } from '../backend/src/flights/factory';
import { APP, GND, SUP, TWR } from './helpers';

let zg: Zagros;

function expectError(fn: () => unknown, status: number) {
  try {
    fn();
  } catch (e) {
    expect(e).toBeInstanceOf(AppError);
    expect((e as AppError).status).toBe(status);
    return e as AppError;
  }
  throw new Error(`expected an error with status ${status}`);
}

beforeEach(() => {
  zg = createZagros({ loadDefaultTraffic: false });
  zg.engine.setAiAssist(false);
});

describe('clearance service', () => {
  it('FR-03: heading clearance updates the target and is logged with controller id', () => {
    const f = zg.store.add(createArrival({ callsign: 'PGT1831', squawk: '4101', fix: 'KIRKU' }));
    const { clearance } = zg.clearances.issue({ callsign: 'PGT1831', type: 'HEADING', value: 30 }, APP);
    expect(f.target.headingDeg).toBe(30);
    expect(f.state).toBe('Vectored');
    expect(clearance.controllerId).toBe('APP1');
    expect(clearance.issuedAt).toMatch(/Z$/);
    expect(clearance.phraseology).toContain('Sunturk 1831');
    const radio = zg.radio.list({ callsign: 'PGT1831' });
    expect(radio.map((r) => r.speaker)).toEqual(['controller', 'pilot']);
  });

  it('FR-04: landing clearance is refused with 409 when the runway is occupied', () => {
    const f = zg.store.add(createArrival({ callsign: 'OS92', squawk: '4102', x: 0, y: -6, altitudeFt: 3000 }));
    f.state = 'Final';
    f.approachCleared = true;
    f.position = 'tower';
    zg.store.add(createVehicle({ callsign: 'FOLLOW-ME 3', x: 0, y: 0.2 }));
    zg.runways.updateOccupancy();
    const err = expectError(() => zg.clearances.issue({ callsign: 'OS92', type: 'LAND', runway: 'RWY36' }, TWR), 409);
    expect(err.message).toMatch(/RUNWAY NOT CLEAR/);
    expect(f.landingCleared).toBe(false);
  });

  it('FR-04: a landing clearance reserves the runway against a take-off', () => {
    const arr = zg.store.add(createArrival({ callsign: 'OS92', squawk: '4102', x: 0, y: -6, altitudeFt: 3000 }));
    arr.state = 'Final';
    arr.approachCleared = true;
    arr.position = 'tower';
    const dep = zg.store.add(createDeparture({ callsign: 'IAW211', squawk: '4103' }));
    dep.state = 'HoldingPoint';
    dep.position = 'tower';
    zg.clearances.issue({ callsign: 'OS92', type: 'LAND', runway: '36' }, TWR);
    expectError(() => zg.clearances.issue({ callsign: 'IAW211', type: 'TAKEOFF', runway: '36' }, TWR), 409);
  });

  it('FR-15: a ground controller cannot clear for take-off', () => {
    const dep = zg.store.add(createDeparture({ callsign: 'IAW211', squawk: '4103' }));
    dep.state = 'LinedUp';
    expectError(() => zg.clearances.issue({ callsign: 'IAW211', type: 'TAKEOFF' }, GND), 403);
  });

  it('controllers can only talk to traffic on their frequency', () => {
    zg.store.add(createArrival({ callsign: 'PGT1831', squawk: '4101' })); // on approach
    expectError(() => zg.clearances.issue({ callsign: 'PGT1831', type: 'SPEED', value: 200 }, TWR), 403);
  });

  it('refuses an altitude below the minimum safe altitude', () => {
    zg.store.add(createArrival({ callsign: 'A3967', squawk: '4104', x: 15, y: 15, altitudeFt: 12000 }));
    expectError(() => zg.clearances.issue({ callsign: 'A3967', type: 'ALTITUDE', value: 6000 }, APP), 422);
    zg.clearances.issue({ callsign: 'A3967', type: 'ALTITUDE', value: 11000 }, APP);
  });

  it('NFR-06: the same idempotency key never creates a duplicate', () => {
    zg.store.add(createArrival({ callsign: 'PGT1831', squawk: '4101' }));
    const a = zg.clearances.issue({ callsign: 'PGT1831', type: 'SPEED', value: 210, idempotencyKey: 'k-1' }, APP);
    const b = zg.clearances.issue({ callsign: 'PGT1831', type: 'SPEED', value: 210, idempotencyKey: 'k-1' }, APP);
    expect(b.duplicate).toBe(true);
    expect(b.clearance.id).toBe(a.clearance.id);
    expect(zg.clearances.list()).toHaveLength(1);
  });

  it('rejects clearances that make no sense for the state', () => {
    zg.store.add(createDeparture({ callsign: 'IAW211', squawk: '4103' }));
    expectError(() => zg.clearances.issue({ callsign: 'IAW211', type: 'PUSHBACK' }, GND), 422); // no IFR yet
    expectError(() => zg.clearances.issue({ callsign: 'NOPE1', type: 'PUSHBACK' }, GND), 404);
    zg.clearances.issue({ callsign: 'IAW211', type: 'IFR' }, GND);
    zg.clearances.issue({ callsign: 'IAW211', type: 'PUSHBACK' }, GND);
  });

  it('FR-22: taxi clearance builds a one-way route to the departure holding point', () => {
    const dep = zg.store.add(createDeparture({ callsign: 'IAW211', squawk: '4103', stand: 'S4' }));
    zg.clearances.issue({ callsign: 'IAW211', type: 'IFR', runway: '36' }, SUP);
    dep.state = 'EngineStart';
    const { clearance } = zg.clearances.issue({ callsign: 'IAW211', type: 'TAXI' }, GND);
    expect(dep.taxiRoute).toEqual(['K', 'A', 'A1']);
    expect(clearance.phraseology).toContain('holding point A1 runway 36');
  });
});

describe('phraseology', () => {
  it('uses airline telephony designators', () => {
    expect(telephony('PGT1831')).toBe('Sunturk 1831');
    expect(telephony('OS92')).toBe('Austrian 92');
    expect(telephony('A3967')).toBe('Aegean 967');
    expect(telephony('FOLLOW-ME 3')).toBe('FOLLOW ME 3');
  });
});
