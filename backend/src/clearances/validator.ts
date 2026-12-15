// Checks a clearance against the flight's state, the role and the runway
// before anything changes (FR-03, FR-04, FR-15). Pure: throws AppError.

import { FREQUENCIES } from '../../../shared/airport';
import type { ClearanceRequest, Flight, Role } from '../../../shared/apiTypes';
import { conflict, forbidden, unprocessable } from '../core/errors';
import { minimumAltitudeAt } from '../alerts/msaw';
import { canIssue, ROLE_POSITION } from './permissions';

export interface RunwayCheck {
  isFreeFor(end: string, flightId: string): { free: boolean; reason?: string };
  isClosed(end: string): boolean;
  exists(end: string): boolean;
}

const AIRBORNE = ['Inbound', 'Vectored', 'Holding', 'Final', 'GoAround', 'Airborne', 'Enroute'];

export function normaliseRunway(r?: string | null): string | undefined {
  return r ? r.toUpperCase().replace(/^RWY\s*/, '') : undefined;
}

export function validateClearance(
  req: ClearanceRequest,
  flight: Flight,
  role: Role,
  runways: RunwayCheck,
  activeRunway: string,
): { runway?: string } {
  if (!canIssue(role, req.type)) throw forbidden(`Role "${role}" cannot issue ${req.type}`);

  // Controllers only talk to traffic on their own frequency (emergencies excepted).
  const pos = ROLE_POSITION[role];
  if (pos && flight.position !== pos && !flight.emergency) {
    throw forbidden(`${flight.callsign} is on ${flight.position} frequency (${flight.frequency}), not ${pos}`);
  }
  if (flight.kind === 'vehicle') throw unprocessable('Vehicles are not given ATC clearances in this simulator');

  const airborne = AIRBORNE.includes(flight.state);
  const need = (cond: boolean, msg: string) => {
    if (!cond) throw unprocessable(`${flight.callsign}: ${msg}`);
  };
  const runway = normaliseRunway(req.runway) ?? flight.runway ?? activeRunway;
  const checkRunwayUsable = () => {
    need(runways.exists(runway), `unknown runway ${runway}`);
    need(!runways.isClosed(runway), `runway ${runway} is closed`);
  };
  const requireFree = () => {
    const r = runways.isFreeFor(runway, flight.id);
    if (!r.free) throw conflict('RUNWAY_NOT_CLEAR', r.reason ?? 'RUNWAY NOT CLEAR');
  };

  switch (req.type) {
    case 'HEADING':
      need(airborne, 'heading instructions are for airborne traffic');
      need(isInt(req.value) && req.value! >= 1 && req.value! <= 360, 'heading must be 1-360');
      break;
    case 'ALTITUDE': {
      need(airborne, 'altitude instructions are for airborne traffic');
      need(isInt(req.value) && req.value! >= 1000 && req.value! <= 45000, 'altitude must be 1,000-45,000 ft');
      const msa = minimumAltitudeAt(flight.track);
      need(req.value! >= msa || flight.state === 'Final', `${req.value} ft is below the minimum safe altitude ${msa} ft here`);
      break;
    }
    case 'SPEED':
      need(airborne, 'speed instructions are for airborne traffic');
      need(isInt(req.value) && req.value! >= 130 && req.value! <= 350, 'speed must be 130-350 kt');
      break;
    case 'APPROACH':
      need(flight.kind === 'arrival', 'only arrivals can be cleared for approach');
      need(['Inbound', 'Vectored', 'Holding', 'GoAround'].includes(flight.state), `cannot clear approach in state ${flight.state}`);
      checkRunwayUsable();
      break;
    case 'LAND':
      need(flight.kind === 'arrival', 'only arrivals can be cleared to land');
      need(flight.state === 'Final' || flight.approachCleared, 'aircraft must be cleared for / established on the approach');
      checkRunwayUsable();
      requireFree(); // FR-04 -> 409 RUNWAY NOT CLEAR
      break;
    case 'GOAROUND':
      need(flight.kind === 'arrival' && flight.state === 'Final', 'go-around only for aircraft on final');
      break;
    case 'HOLD':
      need(['Inbound', 'Vectored'].includes(flight.state), `cannot hold in state ${flight.state}`);
      break;
    case 'RESUME':
      need(flight.state === 'Holding', 'aircraft is not holding');
      break;
    case 'IFR':
      need(flight.kind === 'departure' && flight.state === 'Boarding', 'IFR clearance is given to departures at the stand');
      if (req.value !== undefined) need(isInt(req.value) && req.value >= 3000 && req.value <= 45000, 'initial altitude 3,000-45,000 ft');
      checkRunwayUsable();
      break;
    case 'PUSHBACK':
      need(flight.kind === 'departure' && flight.state === 'Cleared', 'pushback needs an IFR clearance first');
      break;
    case 'TAXI':
      need(
        (flight.kind === 'departure' && flight.state === 'EngineStart') ||
          (flight.kind === 'arrival' && flight.state === 'Vacated'),
        `cannot taxi in state ${flight.state}`,
      );
      if (flight.kind === 'departure') checkRunwayUsable();
      break;
    case 'LINEUP':
      need(flight.kind === 'departure' && flight.state === 'HoldingPoint', 'line-up only from the holding point');
      checkRunwayUsable();
      requireFree();
      break;
    case 'TAKEOFF':
      need(
        flight.kind === 'departure' && (flight.state === 'LinedUp' || flight.state === 'HoldingPoint'),
        'take-off only from the holding point or lined up',
      );
      checkRunwayUsable();
      requireFree(); // FR-04
      break;
    case 'CONTACT':
      need(Object.values(FREQUENCIES).includes(req.frequency ?? ''), `unknown frequency ${req.frequency}`);
      break;
  }
  return { runway };
}

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
