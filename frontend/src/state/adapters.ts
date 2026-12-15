// Converts backend data (shared/apiTypes.ts) into the shapes the UI components expect
// (shared/types.ts). The backend and the components were written separately, so this
// file is the one place where the two vocabularies meet.

import type {
  Alert,
  ClearanceRequest as ApiClearanceRequest,
  Flight as ApiFlight,
  Role,
  Snapshot,
} from '../../../shared/apiTypes';
import type { ClearanceRequest, ClearanceType, FlightKind } from '../../../shared/types';
import { AIRPORT } from '../../../shared/airport';
import type { RadarTrack, ScopeAirport, ScopeAlert, ScopeAlertType } from '../components/RadarScope';
import type { StripFlight } from '../components/FlightStrips';
import type { CommandTarget } from '../components/CommandPanel';

const KIND: Record<ApiFlight['kind'], FlightKind> = {
  arrival: 'ARRIVAL',
  departure: 'DEPARTURE',
  overflight: 'OVERFLIGHT',
  vehicle: 'OVERFLIGHT',
};

const STATE: Record<string, string> = {
  Inbound: 'INBOUND',
  Vectored: 'VECTORED',
  Holding: 'HOLDING',
  Final: 'ON_FINAL',
  Landed: 'LANDING_ROLL',
  GoAround: 'GO_AROUND',
  Vacated: 'VACATED',
  TaxiIn: 'TAXI_IN',
  OnBlocks: 'PARKED',
  Boarding: 'BOARDING',
  Cleared: 'CLEARED',
  Pushback: 'PUSHBACK',
  EngineStart: 'ENGINE_START',
  Taxi: 'TAXI_OUT',
  HoldingPoint: 'HOLDING_POINT',
  LinedUp: 'LINED_UP',
  TakeOffRoll: 'TAKEOFF_ROLL',
  Airborne: 'AIRBORNE',
  Enroute: 'ENROUTE',
  Vehicle: 'VEHICLE',
  HandedOff: 'HANDED_OFF',
};

/** Backend state name -> the UPPER_CASE names used by the strips and the command panel. */
export function uiState(f: ApiFlight): string {
  if (f.state === 'Final' && f.landingCleared) return 'CLEARED_TO_LAND';
  return STATE[f.state] ?? f.state.toUpperCase();
}

function base(f: ApiFlight) {
  return { callsign: f.callsign, squawk: f.squawk, kind: KIND[f.kind], state: uiState(f) };
}

export function toRadarTrack(f: ApiFlight): RadarTrack {
  return {
    ...base(f),
    position: { lat: f.track.lat, lon: f.track.lon },
    altitudeFt: f.track.altitudeFt,
    groundSpeedKt: f.track.groundSpeedKt,
    headingDeg: f.track.headingDeg,
  };
}

export function toStrip(f: ApiFlight): StripFlight {
  return {
    ...base(f),
    flightPlan: f.plan
      ? {
          id: f.plan.callsign,
          origin: f.plan.origin,
          destination: f.plan.destination,
          aircraftType: f.plan.aircraftType,
          requestedLevel: f.plan.requestedLevel ?? 0,
        }
      : undefined,
  };
}

export function toCommandTarget(f: ApiFlight | undefined): CommandTarget | null {
  return f ? toRadarTrack(f) : null;
}

const SCOPE_ALERT: Partial<Record<Alert['type'], ScopeAlertType>> = {
  STCA: 'CONFLICT',
  STCA_PREDICTED: 'CONFLICT_PREDICTED',
  MSAW: 'TERRAIN',
  RIMCAS: 'RUNWAY_INCURSION',
  WEATHER: 'WEATHER',
};

export function toScopeAlerts(alerts: Alert[]): ScopeAlert[] {
  return alerts.flatMap((a) => {
    const type = SCOPE_ALERT[a.type];
    return a.status === 'active' && type ? [{ type, callsigns: a.callsigns }] : [];
  });
}

export function scopeAirport(snapshot: Snapshot | null): ScopeAirport {
  const rwy = snapshot?.runways[0];
  const lengthM = rwy?.lengthM ?? 4800;
  return {
    arp: { lat: AIRPORT.arp.lat, lon: AIRPORT.arp.lon },
    runways: [
      { designator: '36', headingTrue: 360, lengthM, occupied: !!rwy?.occupiedBy.length },
      { designator: '18', headingTrue: 180, lengthM, occupied: !!rwy?.occupiedBy.length },
    ],
    activeRunway: snapshot?.recommendedRunway.runway,
  };
}

/** The command panel's request -> the backend's POST /clearances body. */
export function toApiClearance(r: ClearanceRequest): ApiClearanceRequest {
  const type = ({ LANDING: 'LAND', GO_AROUND: 'GOAROUND' } as const)[r.type as 'LANDING' | 'GO_AROUND'] ?? r.type;
  return {
    callsign: r.callsign,
    type: type as ApiClearanceRequest['type'],
    value: r.value !== undefined ? Number(r.value) : undefined,
    runway: r.runwayId ? `RWY${r.runwayId}` : undefined,
  };
}

/** Which command-panel buttons each role may use (same rules as docs/API.md). */
export function allowedCommands(role: Role | undefined, f: ApiFlight | undefined): ClearanceType[] {
  let list: ClearanceType[];
  if (role === 'approach') list = ['HEADING', 'ALTITUDE', 'SPEED', 'GO_AROUND'];
  else if (role === 'tower' || role === 'supervisor') list = ['HEADING', 'ALTITUDE', 'SPEED', 'LANDING', 'TAKEOFF', 'GO_AROUND'];
  else list = [];
  // No vectors for aircraft on the ground.
  if (f?.track.onGround) list = list.filter((t) => t !== 'HEADING' && t !== 'ALTITUDE' && t !== 'SPEED');
  return list;
}

/** Roles that may run the simulation (pause, speed, scenarios). */
export const canRunSim = (role: Role | undefined) => role === 'instructor' || role === 'supervisor';
