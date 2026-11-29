import { describe, expect, it } from 'vitest';
import {
  formatLevel,
  isEmergency,
  routeText,
  splitBays,
  stateLabel,
  stateTone,
} from '../frontend/src/components/FlightStrips/stripLogic';
import type { StripFlight } from '../frontend/src/components/FlightStrips/types';

const make = (callsign: string, kind: StripFlight['kind'], state = 'INBOUND', squawk = '4000'): StripFlight => ({
  callsign, kind, state, squawk,
});

describe('splitBays', () => {
  it('puts arrivals and departures in their own bays and drops overflights', () => {
    const { arrivals, departures } = splitBays([
      make('A1', 'ARRIVAL'), make('D1', 'DEPARTURE'), make('O1', 'OVERFLIGHT'), make('A2', 'ARRIVAL'),
    ]);
    expect(arrivals.map((f) => f.callsign)).toEqual(['A1', 'A2']);
    expect(departures.map((f) => f.callsign)).toEqual(['D1']);
  });
  it('moves emergencies to the front and keeps the rest in order', () => {
    const { arrivals } = splitBays([
      make('A1', 'ARRIVAL'), make('A2', 'ARRIVAL', 'INBOUND', '7700'), make('A3', 'ARRIVAL'), make('A4', 'ARRIVAL', 'EMERGENCY'),
    ]);
    expect(arrivals.map((f) => f.callsign)).toEqual(['A2', 'A4', 'A1', 'A3']);
  });
  it('does not change the input list', () => {
    const input = [make('A1', 'ARRIVAL'), make('A2', 'ARRIVAL', 'EMERGENCY')];
    splitBays(input);
    expect(input.map((f) => f.callsign)).toEqual(['A1', 'A2']);
  });
});

describe('isEmergency', () => {
  it('is true for squawk 7700 or the Emergency state', () => {
    expect(isEmergency({ squawk: '7700', state: 'INBOUND' })).toBe(true);
    expect(isEmergency({ squawk: '4000', state: 'EMERGENCY' })).toBe(true);
    expect(isEmergency({ squawk: '4000', state: 'INBOUND' })).toBe(false);
  });
});

describe('stateLabel and stateTone', () => {
  it('shows LND CLR for Cleared to Land', () => {
    expect(stateLabel('CLEARED_TO_LAND')).toBe('LND CLR');
    expect(stateTone('CLEARED_TO_LAND')).toBe('good');
  });
  it('colours go-around and emergency', () => {
    expect(stateTone('GO_AROUND')).toBe('warn');
    expect(stateTone('EMERGENCY')).toBe('danger');
    expect(stateTone('INBOUND')).toBe('neutral');
  });
  it('shows unknown states as readable text', () => {
    expect(stateLabel('LINE_UP_AND_WAIT')).toBe('LINE UP AND WAIT');
  });
});

describe('formatLevel', () => {
  it('accepts flight levels and feet', () => {
    expect(formatLevel(240)).toBe('FL240');
    expect(formatLevel(24000)).toBe('FL240');
    expect(formatLevel(90)).toBe('FL090');
  });
  it('shows dashes for a missing or invalid level', () => {
    expect(formatLevel(0)).toBe('---');
    expect(formatLevel(NaN)).toBe('---');
  });
});

describe('routeText', () => {
  it('shows origin and destination', () => {
    expect(routeText({ id: '1', origin: 'LTFM', destination: 'ORER', aircraftType: 'A321', requestedLevel: 330 })).toBe('LTFM \u2192 ORER');
  });
  it('says so when there is no flight plan', () => {
    expect(routeText(undefined)).toBe('NO FLIGHT PLAN');
  });
});
