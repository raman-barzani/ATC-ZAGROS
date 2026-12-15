import type { AlertSeverity, AlertType, Flight, RunwayStatus, WeatherCell } from '../../../shared/apiTypes';

/** What a detector reports; the alert engine turns these into Alerts. */
export interface AlertCandidate {
  key: string;
  type: AlertType;
  severity: AlertSeverity;
  flightIds: string[];
  callsigns: string[];
  message: string;
  data?: Record<string, number | string>;
}

export interface SafetyContext {
  flights: Flight[];
  runways: RunwayStatus[];
  weather: WeatherCell[];
  activeRunway: string;
}

export type Detector = (ctx: SafetyContext) => AlertCandidate[];

export const pairKey = (type: string, a: string, b: string) => `${type}:${[a, b].sort().join('|')}`;
