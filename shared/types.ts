// Shared types used by both the frontend and the backend.
// They follow the design-level class diagram in the Part A report (Flight, Track, Runway).
// If shared/types.ts already exists in the repo, merge these in instead of replacing the file.

/** A position on Earth in decimal degrees (WGS84). */
export interface Point {
  lat: number;
  lon: number;
}

export type FlightKind = 'ARRIVAL' | 'DEPARTURE' | 'OVERFLIGHT';

/** Arrival states: INBOUND, VECTORED, HOLDING, ON_FINAL, CLEARED_TO_LAND, GO_AROUND, EMERGENCY, LANDING_ROLL, TAXI_IN, PARKED. */
export type FlightState = string;

export interface Flight {
  callsign: string;
  squawk: string;
  kind: FlightKind;
  state: FlightState;
}

export interface Track {
  position: Point;
  altitudeFt: number;
  groundSpeedKt: number;
  headingDeg: number;
}

export interface Runway {
  designator: string; // "18" or "36"
  headingTrue: number; // degrees true, direction of landing / take-off
  lengthM: number;
  occupied?: boolean;
}

export interface FlightPlan {
  id: string;
  origin: string; // ICAO code, for example "LTFM"
  destination: string; // ICAO code, for example "ORER"
  aircraftType: string; // for example "A321"
  requestedLevel: number; // flight level (240 = FL240) or feet (24000); the strips accept both
}

export type ClearanceType = 'HEADING' | 'ALTITUDE' | 'SPEED' | 'LANDING' | 'TAKEOFF' | 'GO_AROUND';

export interface ClearanceRequest {
  callsign: string;
  type: ClearanceType;
  value?: string; // heading in degrees, altitude in feet or speed in knots
  runwayId?: string; // for LANDING and TAKEOFF
}

export interface ClearanceResult {
  accepted: boolean;
  reason?: string;
}
