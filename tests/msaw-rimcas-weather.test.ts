import { describe, expect, it } from 'vitest';
import { detectMsaw, minimumAltitudeAt, sectorAt } from '../backend/src/alerts/msaw';
import { detectEmergency, detectGoAroundRisk, detectWeather } from '../backend/src/alerts/otherDetectors';
import { detectRimcas } from '../backend/src/alerts/rimcas';
import type { SafetyContext } from '../backend/src/alerts/types';
import { airborne, onRunway } from './helpers';

const ctx = (flights: SafetyContext['flights'], extra: Partial<SafetyContext> = {}): SafetyContext => ({
  flights,
  runways: [],
  weather: [],
  activeRunway: '36',
  ...extra,
});

describe('MSAW (FR-06)', () => {
  it('finds the Zagros sector north-east of the field', () => {
    expect(sectorAt({ x: 15, y: 15 })?.name).toBe('ZAGROS NE');
    expect(minimumAltitudeAt({ x: 15, y: 15 })).toBe(10500);
    expect(minimumAltitudeAt({ x: 1, y: 1 })).toBe(3500);
  });

  it('alerts a track below the sector minimum', () => {
    const f = airborne('LOW1', { x: 15, y: 15, alt: 8000, hdg: 45 });
    const out = detectMsaw(ctx([f]));
    expect(out[0]).toMatchObject({ type: 'MSAW', severity: 'alert' });
  });

  it('warns when a descent will go below minimum within 60 s', () => {
    const f = airborne('DSC1', { x: 15, y: 15, alt: 11500, hdg: 45, vs: -2000 });
    f.target.altitudeFt = 6000; // cleared too low
    expect(detectMsaw(ctx([f]))[0]).toMatchObject({ type: 'MSAW', severity: 'warning' });
  });

  it('does not warn when the cleared level is above the minimum', () => {
    const f = airborne('DSC2', { x: 15, y: 15, alt: 12000, hdg: 45, vs: -2000 });
    f.target.altitudeFt = 11000;
    expect(detectMsaw(ctx([f]))).toHaveLength(0);
  });

  it('is inhibited for aircraft established on final', () => {
    const f = airborne('FIN1', { x: 0, y: -5, alt: 2900, hdg: 360 });
    f.state = 'Final';
    expect(detectMsaw(ctx([f]))).toHaveLength(0);
  });
});

describe('RIMCAS (FR-07)', () => {
  it('flags a vehicle on the runway', () => {
    const out = detectRimcas(ctx([onRunway('FOLLOW-ME 3')]));
    expect(out.some((a) => a.message.includes('FOLLOW-ME 3'))).toBe(true);
  });

  it('flags an aircraft on short final while the runway is occupied', () => {
    const arr = airborne('OS92', { x: 0, y: -2.5, alt: 1700, hdg: 360, gs: 140 });
    arr.state = 'Final';
    const out = detectRimcas(ctx([arr, onRunway('FOLLOW-ME 3', 0.2)]));
    expect(out.some((a) => a.key === `RIMCAS:final:${arr.id}`)).toBe(true);
  });

  it('allows a departure that was cleared to line up', () => {
    const dep = onRunway('IAW211', -1.29, 'departure');
    dep.state = 'LinedUp';
    dep.lineupCleared = true;
    expect(detectRimcas(ctx([dep]))).toHaveLength(0);
  });

  it('flags a departure that crossed the stop bar without clearance', () => {
    const dep = onRunway('IAW211', -1.29, 'departure');
    expect(detectRimcas(ctx([dep]))).toHaveLength(1);
  });
});

describe('weather, go-around and emergencies', () => {
  it('alerts a track inside a CB cell below its top (FR-12)', () => {
    const f = airborne('WX1', { x: 0, y: -9, alt: 6000, hdg: 360 });
    const cell = { id: 'cb1', x: 0, y: -9, radiusNm: 3, topFt: 38000, driftKt: 0, driftDeg: 0 };
    expect(detectWeather(ctx([f], { weather: [cell] }))[0].severity).toBe('alert');
    f.track.altitudeFt = 40000;
    expect(detectWeather(ctx([f], { weather: [cell] }))).toHaveLength(0);
  });

  it('warns at 2 NM final without landing clearance', () => {
    const f = airborne('GA1', { x: 0, y: -3.1, alt: 1900, hdg: 360, gs: 140 });
    f.state = 'Final';
    f.runway = '36';
    expect(detectGoAroundRisk(ctx([f]))).toHaveLength(1);
    f.landingCleared = true;
    expect(detectGoAroundRisk(ctx([f]))).toHaveLength(0);
  });

  it('highlights emergency squawks (FR-11)', () => {
    const codes = ['7700', '7600', '7500', '1200'].map((sq) => {
      const f = airborne(`E${sq}`, { x: 10, y: 10, alt: 9000, hdg: 0 });
      f.squawk = sq;
      return f;
    });
    expect(detectEmergency(ctx(codes))).toHaveLength(3);
  });
});
