// Allowed flight state transitions, from the project brief:
//   Arrival:   Inbound -> Vectored/Holding -> Final -> Landed | GoAround -> Vacated -> TaxiIn -> OnBlocks
//   Departure: Boarding -> Cleared -> Pushback -> EngineStart -> Taxi -> HoldingPoint -> LinedUp -> TakeOffRoll -> Airborne

import type { FlightKind, FlightState } from '../../../shared/apiTypes';

const ARRIVAL: Partial<Record<FlightState, FlightState[]>> = {
  Inbound: ['Vectored', 'Holding', 'Final'],
  Vectored: ['Holding', 'Final', 'Inbound'],
  Holding: ['Vectored', 'Final', 'Inbound'],
  Final: ['Landed', 'GoAround', 'Vectored'],
  GoAround: ['Vectored', 'Holding', 'Final'],
  Landed: ['Vacated'],
  Vacated: ['TaxiIn'],
  TaxiIn: ['OnBlocks'],
  OnBlocks: [],
};

const DEPARTURE: Partial<Record<FlightState, FlightState[]>> = {
  Boarding: ['Cleared'],
  Cleared: ['Pushback'],
  Pushback: ['EngineStart'],
  EngineStart: ['Taxi'],
  Taxi: ['HoldingPoint'],
  HoldingPoint: ['LinedUp', 'Taxi'],
  LinedUp: ['TakeOffRoll', 'Taxi'],
  TakeOffRoll: ['Airborne', 'Taxi'], // Taxi = rejected take-off, vacate
  Airborne: ['HandedOff'],
  HandedOff: [],
};

const OVERFLIGHT: Partial<Record<FlightState, FlightState[]>> = {
  Enroute: ['HandedOff'],
  HandedOff: [],
};

const VEHICLE: Partial<Record<FlightState, FlightState[]>> = { Vehicle: [] };

const TABLES: Record<FlightKind, Partial<Record<FlightState, FlightState[]>>> = {
  arrival: ARRIVAL,
  departure: DEPARTURE,
  overflight: OVERFLIGHT,
  vehicle: VEHICLE,
};

export const INITIAL_STATE: Record<FlightKind, FlightState> = {
  arrival: 'Inbound',
  departure: 'Boarding',
  overflight: 'Enroute',
  vehicle: 'Vehicle',
};

export function canTransition(kind: FlightKind, from: FlightState, to: FlightState): boolean {
  return TABLES[kind][from]?.includes(to) ?? false;
}

export function nextStates(kind: FlightKind, from: FlightState): FlightState[] {
  return TABLES[kind][from] ?? [];
}

export const AIRBORNE_STATES: FlightState[] = [
  'Inbound',
  'Vectored',
  'Holding',
  'Final',
  'GoAround',
  'Airborne',
  'Enroute',
];

export const isAirborneState = (s: FlightState) => AIRBORNE_STATES.includes(s);
