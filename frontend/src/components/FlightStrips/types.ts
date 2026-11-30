import type { Flight, FlightPlan } from '../../../../shared/types';

/** One strip's data: the flight plus its flight plan (the plan can be missing, for example for an overflight). */
export type StripFlight = Flight & { flightPlan?: FlightPlan };

export type StripTheme = 'night' | 'day';

export interface FlightStripsProps {
  flights: StripFlight[];
  selectedCallsign?: string | null;
  /** Called with the callsign when a strip is clicked (or activated with Enter / Space). */
  onSelect?: (callsign: string) => void;
  /** Callsigns that currently have an active alert, so their strip is highlighted. */
  alertedCallsigns?: string[];
  theme?: StripTheme;
  className?: string;
}
