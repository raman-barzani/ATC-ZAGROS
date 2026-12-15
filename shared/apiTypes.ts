// Shared domain types used by both the backend and the frontend.
// Coordinates: x/y are nautical miles east/north of the Erbil airport
// reference point (ARP). lat/lon are also provided for map rendering.

export type Role =
  | 'approach'
  | 'tower'
  | 'ground'
  | 'supervisor'
  | 'ops_readonly'
  | 'instructor'
  | 'admin';

export type Position = 'approach' | 'tower' | 'ground' | 'acc';

export type FlightKind = 'arrival' | 'departure' | 'overflight' | 'vehicle';

export type ArrivalState =
  | 'Inbound'
  | 'Vectored'
  | 'Holding'
  | 'Final'
  | 'Landed'
  | 'GoAround'
  | 'Vacated'
  | 'TaxiIn'
  | 'OnBlocks';

export type DepartureState =
  | 'Boarding'
  | 'Cleared'
  | 'Pushback'
  | 'EngineStart'
  | 'Taxi'
  | 'HoldingPoint'
  | 'LinedUp'
  | 'TakeOffRoll'
  | 'Airborne';

export type OtherState = 'Enroute' | 'Vehicle' | 'HandedOff';

export type FlightState = ArrivalState | DepartureState | OtherState;

export type Trend = 'climb' | 'descend' | 'level';

export interface Track {
  x: number; // NM east of ARP
  y: number; // NM north of ARP
  lat: number;
  lon: number;
  altitudeFt: number;
  verticalSpeedFpm: number;
  groundSpeedKt: number;
  headingDeg: number;
  trend: Trend;
  onGround: boolean;
  updatedAt: string; // ISO UTC
}

export interface FlightPlan {
  callsign: string;
  squawk: string;
  aircraftType: string;
  origin: string;
  destination: string;
  requestedLevel?: number; // flight level, e.g. 330
  route?: string;
}

export interface Targets {
  headingDeg: number;
  altitudeFt: number;
  speedKt: number;
}

export type EmergencySquawk = '7700' | '7600' | '7500';

export interface HandoffInfo {
  to: 'KIRKUK_ACC';
  status: 'pending' | 'accepted' | 'rejected';
  requestedAt: string;
  answeredAt?: string;
  reason?: string;
}

export interface Flight {
  id: string;
  callsign: string;
  squawk: string;
  kind: FlightKind;
  state: FlightState;
  plan: FlightPlan | null; // null until correlated (FR-16)
  track: Track;
  target: Targets;
  position: Position; // which controller position owns it (FR-25)
  frequency: string;
  runway: string | null; // assigned runway end, e.g. "36"
  emergency: EmergencySquawk | null;
  landingCleared: boolean;
  takeoffCleared: boolean;
  lineupCleared: boolean;
  approachCleared: boolean;
  path: Array<{ x: number; y: number }>; // ground taxi path still to follow
  taxiRoute: string[]; // named taxiways, e.g. ["A", "A1"]
  holdingPoint: string | null;
  holdingSinceSec: number | null;
  sequence: number | null; // arrival sequence number (FR-08)
  handoff: HandoffInfo | null;
  stateSince: number; // sim seconds when the current state started
  createdAt: string;
}

export type ClearanceType =
  | 'HEADING'
  | 'ALTITUDE'
  | 'SPEED'
  | 'APPROACH'
  | 'LAND'
  | 'GOAROUND'
  | 'HOLD'
  | 'RESUME'
  | 'IFR'
  | 'PUSHBACK'
  | 'TAXI'
  | 'LINEUP'
  | 'TAKEOFF'
  | 'CONTACT';

export interface ClearanceRequest {
  flightId?: string;
  callsign?: string;
  type: ClearanceType;
  value?: number; // heading deg, altitude ft, speed kt
  runway?: string; // e.g. "RWY36" or "36"
  frequency?: string;
  idempotencyKey?: string;
}

export interface Clearance {
  id: string;
  flightId: string;
  callsign: string;
  type: ClearanceType;
  value?: number;
  runway?: string;
  frequency?: string;
  controllerId: string;
  role: Role;
  issuedAt: string;
  phraseology: string;
  readback: string;
}

export type AlertType =
  | 'STCA'
  | 'STCA_PREDICTED'
  | 'MSAW'
  | 'RIMCAS'
  | 'WEATHER'
  | 'GO_AROUND'
  | 'EMERGENCY'
  | 'SYSTEM';

export type AlertSeverity = 'info' | 'warning' | 'alert';

export interface Alert {
  id: string;
  key: string; // stable identity: type + involved ids
  type: AlertType;
  severity: AlertSeverity;
  flightIds: string[];
  callsigns: string[];
  message: string;
  raisedAt: string;
  updatedAt: string;
  status: 'active' | 'cleared';
  confirmed: boolean; // false = "visible but unconfirmed" (NFR-03)
  acknowledgedBy: string | null;
  data?: Record<string, number | string>;
}

export interface RadioLogEntry {
  id: string;
  time: string; // ISO UTC
  frequency: string;
  speaker: 'controller' | 'pilot' | 'system';
  controllerId: string | null;
  callsign: string | null;
  text: string;
}

export interface AuditEvent {
  id: string;
  time: string;
  actor: string;
  action: string;
  entity: string;
  entityId: string;
  before: unknown;
  after: unknown;
}

export interface WeatherCell {
  id: string;
  x: number;
  y: number;
  radiusNm: number;
  topFt: number;
  driftKt: number;
  driftDeg: number;
}

export interface Wind {
  directionDeg: number;
  speedKt: number;
  gustKt?: number;
}

export interface RunwayEndInfo {
  id: string; // "36"
  headingDeg: number;
  threshold: { x: number; y: number };
  holdingPoints: string[];
}

export interface RunwayStatus {
  id: string; // "18/36"
  closed: boolean;
  lengthM: number;
  ends: RunwayEndInfo[];
  occupiedBy: string[]; // flight ids physically on the runway
  reservedFor: { flightId: string; kind: 'landing' | 'takeoff' | 'lineup' } | null;
  stopBars: Record<string, 'red' | 'green'>; // holding point -> state
}

export interface RunwayRecommendation {
  runway: string;
  headwindKt: number;
  crosswindKt: number;
  tailwindKt: number;
  ends: Array<{ runway: string; headwindKt: number; crosswindKt: number }>;
}

export interface SimStatus {
  running: boolean;
  speed: 1 | 2 | 4 | 8;
  simTimeSec: number;
  tick: number;
  scenario: string | null;
  aiAssist: boolean;
}

export interface Snapshot {
  sim: SimStatus;
  flights: Flight[];
  alerts: Alert[];
  runways: RunwayStatus[];
  weather: WeatherCell[];
  wind: Wind;
  recommendedRunway: RunwayRecommendation;
  time: string;
}

export interface Stats {
  movements: number;
  landings: number;
  takeoffs: number;
  goArounds: number;
  holdingTimeSec: number;
  separationLosses: number;
  alertsByType: Record<string, number>;
}

/** Event names carried over the bus and pushed to WebSocket clients. */
export interface ZagrosEvents {
  'sim.tick': { tick: number; simTimeSec: number; dt: number };
  'sim.status': SimStatus;
  'flight.created': Flight;
  'flight.updated': Flight;
  'flight.removed': { id: string; callsign: string };
  'flight.stateChanged': { flight: Flight; from: FlightState; to: FlightState };
  'clearance.issued': Clearance;
  'alert.raised': Alert;
  'alert.updated': Alert;
  'alert.cleared': Alert;
  'radio.message': RadioLogEntry;
  'runway.changed': RunwayStatus;
  'weather.changed': { cells: WeatherCell[]; wind: Wind };
  'audit': AuditEvent;
}
