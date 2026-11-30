import type { FlightPlan } from '../../../../shared/types';
import type { StripFlight } from './types';

export const EMERGENCY_SQUAWK = '7700';

/** A flight in an emergency: squawking 7700 or in the Emergency state. */
export function isEmergency(f: Pick<StripFlight, 'squawk' | 'state'>): boolean {
  return f.squawk === EMERGENCY_SQUAWK || f.state === 'EMERGENCY';
}

/** Puts emergencies first and keeps the original order inside each group. */
function emergenciesFirst(list: StripFlight[]): StripFlight[] {
  return [...list.filter(isEmergency), ...list.filter((f) => !isEmergency(f))];
}

/** Splits flights into the arrival and departure bays. Overflights do not get a strip. */
export function splitBays(flights: StripFlight[]): { arrivals: StripFlight[]; departures: StripFlight[] } {
  return {
    arrivals: emergenciesFirst(flights.filter((f) => f.kind === 'ARRIVAL')),
    departures: emergenciesFirst(flights.filter((f) => f.kind === 'DEPARTURE')),
  };
}

const STATE_LABELS: Record<string, string> = {
  INBOUND: 'INBOUND',
  VECTORED: 'VECTORS',
  HOLDING: 'HOLDING',
  ON_FINAL: 'FINAL',
  CLEARED_TO_LAND: 'LND CLR', // the label used in the Part A report (SD-01 and SD-03)
  GO_AROUND: 'GO AROUND',
  EMERGENCY: 'MAYDAY',
  LANDING_ROLL: 'LANDING',
  TAXI_IN: 'TAXI IN',
  PARKED: 'ON BLOCKS',
  DIVERTED: 'DIVERTED',
};

/** Text shown on the state badge. Unknown states are shown as their name with spaces. */
export function stateLabel(state: string): string {
  return STATE_LABELS[state] ?? state.replace(/_/g, ' ');
}

export type StateTone = 'good' | 'warn' | 'danger' | 'neutral';

export function stateTone(state: string): StateTone {
  if (state === 'CLEARED_TO_LAND') return 'good';
  if (state === 'GO_AROUND') return 'warn';
  if (state === 'EMERGENCY') return 'danger';
  return 'neutral';
}

/** Requested level as a flight level. Values of 1000 or more are treated as feet: 24000 -> FL240, 240 -> FL240. */
export function formatLevel(level: number): string {
  if (!Number.isFinite(level) || level <= 0) return '---';
  const fl = level >= 1000 ? Math.round(level / 100) : Math.round(level);
  return `FL${String(fl).padStart(3, '0')}`;
}

export function routeText(plan?: FlightPlan): string {
  if (!plan) return 'NO FLIGHT PLAN';
  return `${plan.origin} \u2192 ${plan.destination}`;
}
