import { describe, expect, it } from 'vitest';
import { createZagros } from '../backend/src/container';
import { createArrival, createDeparture } from '../backend/src/flights/factory';
import { canTransition } from '../backend/src/flights/stateMachine';
import { recommendRunway } from '../backend/src/runway/activeRunway';
import { GND, SUP, TWR } from './helpers';

const run = (zg: ReturnType<typeof createZagros>, seconds: number) => {
  for (let i = 0; i < seconds; i++) zg.engine.step(1);
};

describe('state machine', () => {
  it('follows the departure and arrival sequences from the brief', () => {
    expect(canTransition('departure', 'Boarding', 'Cleared')).toBe(true);
    expect(canTransition('departure', 'Boarding', 'Taxi')).toBe(false);
    expect(canTransition('arrival', 'Final', 'GoAround')).toBe(true);
    expect(canTransition('arrival', 'Landed', 'Final')).toBe(false);
  });
});

describe('active runway (FR-09)', () => {
  it('picks the runway with the most headwind', () => {
    expect(recommendRunway({ directionDeg: 340, speedKt: 10 }).runway).toBe('36');
    expect(recommendRunway({ directionDeg: 170, speedKt: 10 }).runway).toBe('18');
  });

  it('reports crosswind', () => {
    expect(recommendRunway({ directionDeg: 90, speedKt: 20 }).crosswindKt).toBeCloseTo(20);
  });
});

describe('simulation', () => {
  it('flies a departure from the stand to airborne', () => {
    const zg = createZagros({ loadDefaultTraffic: false });
    const dep = zg.store.add(createDeparture({ callsign: 'IAW211', squawk: '4103', stand: 'S4' }));
    zg.clearances.issue({ callsign: 'IAW211', type: 'IFR' }, GND);
    zg.clearances.issue({ callsign: 'IAW211', type: 'PUSHBACK' }, GND);
    run(zg, 25);
    expect(dep.state).toBe('EngineStart');
    zg.clearances.issue({ callsign: 'IAW211', type: 'TAXI' }, GND);
    run(zg, 500);
    expect(dep.state).toBe('HoldingPoint');
    expect(dep.position).toBe('tower'); // automatic frequency change (FR-25)
    zg.clearances.issue({ callsign: 'IAW211', type: 'TAKEOFF' }, TWR);
    run(zg, 200); // line up (~60 s), take-off roll (~50 s), initial climb
    expect(dep.state).toBe('Airborne');
    expect(dep.track.altitudeFt).toBeGreaterThan(3000);
    expect(zg.stats.get().takeoffs).toBe(1);
  });

  it('lands an arrival with AI assist and taxis it to a stand', () => {
    const zg = createZagros({ loadDefaultTraffic: false });
    const arr = zg.store.add(createArrival({ callsign: 'PGT1831', squawk: '4101', fix: 'KIRKU', altitudeFt: 11000 }));
    run(zg, 1200);
    expect(['TaxiIn', 'OnBlocks']).toContain(arr.state);
    expect(zg.stats.get().landings).toBe(1);
  });

  it('goes around when nobody clears it to land', () => {
    const zg = createZagros({ loadDefaultTraffic: false });
    zg.engine.setAiAssist(false);
    const arr = zg.store.add(createArrival({ callsign: 'PGT1831', squawk: '4101', x: 0, y: -14, altitudeFt: 5000, speedKt: 180 }));
    arr.target.headingDeg = 0;
    zg.clearances.issue({ callsign: 'PGT1831', type: 'APPROACH', runway: '36' }, SUP);
    run(zg, 400);
    expect(zg.stats.get().goArounds).toBe(1);
  });

  it('FR-07: runway incursion is alerted within 2 s of the vehicle entering', () => {
    const zg = createZagros({ loadDefaultTraffic: false });
    zg.scenarios.run('RUNWAY_INCURSION', 'INS1');
    const car = zg.store.byCallsign('FOLLOW-ME 3')!;
    let entered = -1;
    let alerted = -1;
    for (let t = 1; t <= 120 && alerted < 0; t++) {
      zg.engine.step(1);
      if (entered < 0 && Math.abs(car.track.x) <= 0.04) entered = t;
      if (zg.alerts.list().some((a) => a.type === 'RIMCAS')) alerted = t;
    }
    expect(entered).toBeGreaterThan(0);
    expect(alerted - entered).toBeLessThanOrEqual(2);
  });

  it('FR-08: holds an arrival that is too close behind another', () => {
    const zg = createZagros({ loadDefaultTraffic: false });
    zg.store.add(createArrival({ callsign: 'IAW412', squawk: '4105', fix: 'KIRKU' }));
    const second = zg.store.add(createArrival({ callsign: 'FDB215', squawk: '4106', fix: 'KIRKU' }));
    second.track.y -= 2;
    run(zg, 10);
    expect(second.state).toBe('Holding');
  });

  it('FR-16: correlates an imported flight plan by squawk', () => {
    const zg = createZagros({ loadDefaultTraffic: false });
    const f = zg.store.add(createArrival({ callsign: 'A4321', squawk: '4321', fix: 'ZAGRO', correlated: false }));
    expect(f.plan).toBeNull();
    zg.plans.import([{ callsign: 'IAW145', squawk: '4321', aircraftType: 'B738', origin: 'OEJN', destination: 'ORER' }], 'APP1');
    expect(f.callsign).toBe('IAW145');
    expect(f.plan?.aircraftType).toBe('B738');
  });

  it('FR-14: records track frames for replay', async () => {
    const zg = createZagros();
    const from = new Date(Date.now() - 1000).toISOString();
    run(zg, 5);
    const replay = await zg.repo.replay(from, new Date(Date.now() + 1000).toISOString());
    expect(replay.frames.length).toBe(5);
    expect(replay.frames[0].tracks.length).toBeGreaterThan(0);
  });
});
