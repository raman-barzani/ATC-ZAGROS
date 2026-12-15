// Small builders shared by the tests.

import { AIRPORT } from '../shared/airport';
import type { Flight } from '../shared/apiTypes';
import { createArrival, createDeparture, createVehicle, makeTrack } from '../backend/src/flights/factory';

export function airborne(
  callsign: string,
  p: { x: number; y: number; alt: number; hdg: number; gs?: number; vs?: number },
): Flight {
  const f = createArrival({ callsign, squawk: '1200', x: p.x, y: p.y, altitudeFt: p.alt, speedKt: p.gs ?? 250 });
  f.track = makeTrack({ x: p.x, y: p.y, altitudeFt: p.alt, headingDeg: p.hdg, groundSpeedKt: p.gs ?? 250 });
  f.track.verticalSpeedFpm = p.vs ?? 0;
  f.target = { headingDeg: p.hdg, altitudeFt: p.alt, speedKt: p.gs ?? 250 };
  return f;
}

export function onRunway(callsign: string, y = 0, kind: 'vehicle' | 'departure' = 'vehicle'): Flight {
  if (kind === 'vehicle') return createVehicle({ callsign, x: 0, y });
  const f = createDeparture({ callsign, squawk: '2001' });
  f.track = makeTrack({ x: 0, y, altitudeFt: AIRPORT.elevationFt, headingDeg: 360, groundSpeedKt: 0, onGround: true });
  return f;
}

export const SUP = { controllerId: 'SUP1', role: 'supervisor' as const };
export const TWR = { controllerId: 'TWR1', role: 'tower' as const };
export const APP = { controllerId: 'APP1', role: 'approach' as const };
export const GND = { controllerId: 'GND1', role: 'ground' as const };
