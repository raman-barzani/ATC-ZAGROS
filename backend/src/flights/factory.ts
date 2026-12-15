// Builders for arrivals, departures, overflights and airport vehicles.

import { AIRPORT, FIXES, FREQUENCIES, STANDS } from '../../../shared/airport';
import type { Flight, FlightKind, FlightPlan, Position, Track } from '../../../shared/apiTypes';
import { bearingDeg, toLatLon } from '../core/geo';
import { newId, nowIso } from '../core/ids';
import { INITIAL_STATE } from './stateMachine';

export function makeTrack(p: {
  x: number;
  y: number;
  altitudeFt: number;
  headingDeg: number;
  groundSpeedKt: number;
  onGround?: boolean;
}): Track {
  return {
    x: p.x,
    y: p.y,
    ...toLatLon(p.x, p.y),
    altitudeFt: p.altitudeFt,
    verticalSpeedFpm: 0,
    groundSpeedKt: p.groundSpeedKt,
    headingDeg: p.headingDeg,
    trend: 'level',
    onGround: p.onGround ?? false,
    updatedAt: nowIso(),
  };
}

function base(
  kind: FlightKind,
  callsign: string,
  squawk: string,
  track: Track,
  position: Position,
  plan: FlightPlan | null,
  simTimeSec: number,
): Flight {
  return {
    id: newId(kind === 'vehicle' ? 'veh' : 'flt'),
    callsign: callsign.toUpperCase(),
    squawk,
    kind,
    state: INITIAL_STATE[kind],
    plan,
    track,
    target: { headingDeg: track.headingDeg, altitudeFt: track.altitudeFt, speedKt: track.groundSpeedKt },
    position,
    frequency: FREQUENCIES[position],
    runway: null,
    emergency: null,
    landingCleared: false,
    takeoffCleared: false,
    lineupCleared: false,
    approachCleared: false,
    path: [],
    taxiRoute: [],
    holdingPoint: null,
    holdingSinceSec: null,
    sequence: null,
    handoff: null,
    stateSince: simTimeSec,
    createdAt: nowIso(),
  };
}

export interface ArrivalInput {
  callsign: string;
  squawk: string;
  aircraftType?: string;
  origin?: string;
  fix?: keyof typeof FIXES | string;
  x?: number;
  y?: number;
  altitudeFt?: number;
  speedKt?: number;
  correlated?: boolean; // false = track only, plan must be matched by squawk (FR-16)
}

export function createArrival(i: ArrivalInput, simTimeSec = 0): Flight {
  const fix = FIXES[i.fix ?? 'KIRKU'] ?? FIXES.KIRKU;
  const x = i.x ?? fix.x;
  const y = i.y ?? fix.y;
  const heading = bearingDeg({ x, y }, { x: 0, y: 0 });
  const track = makeTrack({
    x,
    y,
    altitudeFt: i.altitudeFt ?? 12000,
    headingDeg: Math.round(heading),
    groundSpeedKt: i.speedKt ?? 250,
  });
  const plan: FlightPlan | null =
    i.correlated === false
      ? null
      : {
          callsign: i.callsign.toUpperCase(),
          squawk: i.squawk,
          aircraftType: i.aircraftType ?? 'A320',
          origin: i.origin ?? 'LTFJ',
          destination: AIRPORT.icao,
        };
  return base('arrival', i.callsign, i.squawk, track, 'approach', plan, simTimeSec);
}

export interface DepartureInput {
  callsign: string;
  squawk: string;
  aircraftType?: string;
  destination?: string;
  stand?: keyof typeof STANDS | string;
  requestedLevel?: number;
}

export function createDeparture(i: DepartureInput, simTimeSec = 0): Flight {
  const stand = STANDS[i.stand ?? 'S4'] ?? STANDS.S4;
  const track = makeTrack({
    x: stand.x,
    y: stand.y,
    altitudeFt: AIRPORT.elevationFt,
    headingDeg: 270,
    groundSpeedKt: 0,
    onGround: true,
  });
  const plan: FlightPlan = {
    callsign: i.callsign.toUpperCase(),
    squawk: i.squawk,
    aircraftType: i.aircraftType ?? 'B738',
    origin: AIRPORT.icao,
    destination: i.destination ?? 'OMDB',
    requestedLevel: i.requestedLevel ?? 330,
  };
  const f = base('departure', i.callsign, i.squawk, track, 'ground', plan, simTimeSec);
  f.target = { headingDeg: 270, altitudeFt: AIRPORT.elevationFt, speedKt: 0 };
  return f;
}

export function createOverflight(
  i: { callsign: string; squawk: string; x: number; y: number; headingDeg: number; altitudeFt: number; speedKt?: number; aircraftType?: string },
  simTimeSec = 0,
): Flight {
  const track = makeTrack({
    x: i.x,
    y: i.y,
    altitudeFt: i.altitudeFt,
    headingDeg: i.headingDeg,
    groundSpeedKt: i.speedKt ?? 460,
  });
  const plan: FlightPlan = {
    callsign: i.callsign.toUpperCase(),
    squawk: i.squawk,
    aircraftType: i.aircraftType ?? 'B77W',
    origin: 'EGLL',
    destination: 'OMDB',
    requestedLevel: Math.round(i.altitudeFt / 100),
  };
  return base('overflight', i.callsign, i.squawk, track, 'approach', plan, simTimeSec);
}

export function createVehicle(
  i: { callsign: string; x: number; y: number; headingDeg?: number; speedKt?: number },
  simTimeSec = 0,
): Flight {
  const track = makeTrack({
    x: i.x,
    y: i.y,
    altitudeFt: AIRPORT.elevationFt,
    headingDeg: i.headingDeg ?? 270,
    groundSpeedKt: i.speedKt ?? 0,
    onGround: true,
  });
  const f = base('vehicle', i.callsign, '0000', track, 'ground', null, simTimeSec);
  f.target.speedKt = i.speedKt ?? 0;
  return f;
}
