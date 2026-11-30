import { describe, expect, it } from 'vitest';
import {
  commandAvailability,
  describeRequest,
  validateAltitude,
  validateHeading,
  validateSpeed,
} from '../frontend/src/components/CommandPanel/commandLogic';
import type { CommandTarget } from '../frontend/src/components/CommandPanel/types';

const flight = (over: Partial<CommandTarget> = {}): CommandTarget => ({
  callsign: 'THY123', squawk: '4521', kind: 'ARRIVAL', state: 'INBOUND',
  position: { lat: 36.4, lon: 43.96 }, altitudeFt: 5000, groundSpeedKt: 200, headingDeg: 180, ...over,
});

describe('validateHeading', () => {
  it('accepts 1 to 360 and turns 0 into 360', () => {
    expect(validateHeading('270')).toEqual({ ok: true, value: '270' });
    expect(validateHeading(' 5 ')).toEqual({ ok: true, value: '5' });
    expect(validateHeading('0')).toEqual({ ok: true, value: '360' });
    expect(validateHeading('360')).toEqual({ ok: true, value: '360' });
  });
  it('rejects bad input', () => {
    expect(validateHeading('361').ok).toBe(false);
    expect(validateHeading('').ok).toBe(false);
    expect(validateHeading('abc').ok).toBe(false);
    expect(validateHeading('-10').ok).toBe(false);
    expect(validateHeading('12.5').ok).toBe(false);
  });
});

describe('validateAltitude', () => {
  it('accepts multiples of 100 up to FL245', () => {
    expect(validateAltitude('5000')).toEqual({ ok: true, value: '5000' });
    expect(validateAltitude('24500')).toEqual({ ok: true, value: '24500' });
    expect(validateAltitude('800')).toEqual({ ok: true, value: '800' });
  });
  it('rejects others', () => {
    expect(validateAltitude('5050').ok).toBe(false);
    expect(validateAltitude('24600').ok).toBe(false);
    expect(validateAltitude('50').ok).toBe(false);
    expect(validateAltitude('abc').ok).toBe(false);
  });
});

describe('validateSpeed', () => {
  it('accepts 120 to 350 kt', () => {
    expect(validateSpeed('180')).toEqual({ ok: true, value: '180' });
    expect(validateSpeed('120').ok).toBe(true);
    expect(validateSpeed('350').ok).toBe(true);
  });
  it('rejects outside the range', () => {
    expect(validateSpeed('119').ok).toBe(false);
    expect(validateSpeed('351').ok).toBe(false);
    expect(validateSpeed('').ok).toBe(false);
  });
});

describe('commandAvailability', () => {
  it('needs a selected aircraft', () => {
    expect(commandAvailability('HEADING', null, '18').enabled).toBe(false);
  });
  it('allows instructions in the air and blocks them on the ground', () => {
    expect(commandAvailability('HEADING', flight(), '18').enabled).toBe(true);
    expect(commandAvailability('SPEED', flight({ state: 'TAXI_IN' }), '18').enabled).toBe(false);
    expect(commandAvailability('ALTITUDE', flight({ state: 'DIVERTED' }), '18').enabled).toBe(false);
  });
  it('allows landing clearance only for arrivals on final with a runway in use', () => {
    expect(commandAvailability('LANDING', flight({ state: 'ON_FINAL' }), '18').enabled).toBe(true);
    expect(commandAvailability('LANDING', flight({ state: 'INBOUND' }), '18').enabled).toBe(false);
    expect(commandAvailability('LANDING', flight({ state: 'ON_FINAL' }), undefined).enabled).toBe(false);
    expect(commandAvailability('LANDING', flight({ kind: 'DEPARTURE', state: 'ON_FINAL' }), '18').enabled).toBe(false);
  });
  it('allows take-off clearance only for departures', () => {
    expect(commandAvailability('TAKEOFF', flight({ kind: 'DEPARTURE', state: 'READY' }), '18').enabled).toBe(true);
    expect(commandAvailability('TAKEOFF', flight(), '18').enabled).toBe(false);
  });
  it('allows go-around on final and when cleared to land', () => {
    expect(commandAvailability('GO_AROUND', flight({ state: 'ON_FINAL' }), '18').enabled).toBe(true);
    expect(commandAvailability('GO_AROUND', flight({ state: 'CLEARED_TO_LAND' }), '18').enabled).toBe(true);
    expect(commandAvailability('GO_AROUND', flight({ state: 'INBOUND' }), '18').enabled).toBe(false);
  });
  it('respects the allowed list for a role', () => {
    const result = commandAvailability('LANDING', flight({ state: 'ON_FINAL' }), '18', ['HEADING']);
    expect(result.enabled).toBe(false);
    expect(result.reason).toBe('Not available for your role');
  });
});

describe('describeRequest', () => {
  it('writes a readable description', () => {
    expect(describeRequest({ callsign: 'X', type: 'HEADING', value: '270' })).toBe('Heading 270');
    expect(describeRequest({ callsign: 'X', type: 'LANDING', runwayId: '18' })).toBe('Cleared to land runway 18');
    expect(describeRequest({ callsign: 'X', type: 'GO_AROUND' })).toBe('Go around');
  });
});
