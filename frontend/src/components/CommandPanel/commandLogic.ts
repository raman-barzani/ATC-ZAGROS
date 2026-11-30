import type { ClearanceRequest, ClearanceType } from '../../../../shared/types';
import type { CommandTarget } from './types';

export type InstructionType = 'HEADING' | 'ALTITUDE' | 'SPEED';

export const ALL_COMMANDS: ClearanceType[] = ['HEADING', 'ALTITUDE', 'SPEED', 'LANDING', 'TAKEOFF', 'GO_AROUND'];

// The scope covers the surface to FL245. The speed limits are a team assumption.
export const MAX_ALTITUDE_FT = 24500;
export const MIN_SPEED_KT = 120;
export const MAX_SPEED_KT = 350;

// Heading, altitude and speed instructions make no sense in these states.
const GROUND_STATES = ['LANDING_ROLL', 'TAXI_IN', 'PARKED'];
// SD-01 offers a go-around while the flight is still On Final, so both states allow it.
const GO_AROUND_STATES = ['ON_FINAL', 'CLEARED_TO_LAND'];

export type Validation = { ok: true; value: string } | { ok: false; error: string };

// Headings are 1 to 360. A 0 is accepted and sent as 360.
export function validateHeading(raw: string): Validation {
  const text = raw.trim();
  if (!/^\d{1,3}$/.test(text)) return { ok: false, error: 'Enter a heading from 1 to 360' };
  const n = Number(text);
  if (n > 360) return { ok: false, error: 'Heading cannot be more than 360' };
  return { ok: true, value: String(n === 0 ? 360 : n) };
}

// Altitude in feet, in steps of 100.
export function validateAltitude(raw: string): Validation {
  const text = raw.trim();
  if (!/^\d{3,5}$/.test(text)) return { ok: false, error: 'Enter an altitude in feet, for example 5000' };
  const n = Number(text);
  if (n % 100 !== 0) return { ok: false, error: 'Altitude must be a multiple of 100 ft' };
  if (n > MAX_ALTITUDE_FT) return { ok: false, error: `Altitude cannot be above ${MAX_ALTITUDE_FT} ft (FL245)` };
  return { ok: true, value: String(n) };
}

export function validateSpeed(raw: string): Validation {
  const text = raw.trim();
  if (!/^\d{2,3}$/.test(text)) return { ok: false, error: 'Enter a speed in knots, for example 180' };
  const n = Number(text);
  if (n < MIN_SPEED_KT || n > MAX_SPEED_KT) return { ok: false, error: `Speed must be ${MIN_SPEED_KT} to ${MAX_SPEED_KT} kt` };
  return { ok: true, value: String(n) };
}

export const VALIDATORS: Record<InstructionType, (raw: string) => Validation> = {
  HEADING: validateHeading,
  ALTITUDE: validateAltitude,
  SPEED: validateSpeed,
};

export interface Availability {
  enabled: boolean;
  reason?: string;
}

// Says whether a command can be used for the selected flight and, if not, why (shown as a tooltip).
export function commandAvailability(
  type: ClearanceType,
  flight: CommandTarget | null,
  activeRunway: string | undefined,
  allowed: ClearanceType[] = ALL_COMMANDS,
): Availability {
  if (!flight) return { enabled: false, reason: 'Select an aircraft first' };
  if (!allowed.includes(type)) return { enabled: false, reason: 'Not available for your role' };

  switch (type) {
    case 'HEADING':
    case 'ALTITUDE':
    case 'SPEED':
      if (GROUND_STATES.includes(flight.state)) return { enabled: false, reason: 'Aircraft is on the ground' };
      if (flight.state === 'DIVERTED') return { enabled: false, reason: 'Aircraft has left the area' };
      return { enabled: true };
    case 'LANDING':
      // Same precondition as SD-01: an arrival on final and a runway in use.
      if (flight.kind !== 'ARRIVAL') return { enabled: false, reason: 'Arrivals only' };
      if (flight.state !== 'ON_FINAL') return { enabled: false, reason: 'The flight must be on final' };
      if (!activeRunway) return { enabled: false, reason: 'No runway in use' };
      return { enabled: true };
    case 'TAKEOFF':
      if (flight.kind !== 'DEPARTURE') return { enabled: false, reason: 'Departures only' };
      if (!activeRunway) return { enabled: false, reason: 'No runway in use' };
      return { enabled: true };
    case 'GO_AROUND':
      if (flight.kind !== 'ARRIVAL' || !GO_AROUND_STATES.includes(flight.state)) {
        return { enabled: false, reason: 'Only for arrivals on final' };
      }
      return { enabled: true };
  }
}

// Wording used in the confirmation message.
export function describeRequest(request: ClearanceRequest): string {
  switch (request.type) {
    case 'HEADING':
      return `Heading ${request.value}`;
    case 'ALTITUDE':
      return `Altitude ${request.value} ft`;
    case 'SPEED':
      return `Speed ${request.value} kt`;
    case 'LANDING':
      return `Cleared to land runway ${request.runwayId}`;
    case 'TAKEOFF':
      return `Cleared for take-off runway ${request.runwayId}`;
    case 'GO_AROUND':
      return 'Go around';
  }
}
