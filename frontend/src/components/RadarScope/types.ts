import type { Flight, Point, Runway, Track } from '../../../../shared/types';

/** One aircraft on the scope: the flight data and its current radar track together. */
export type RadarTrack = Flight & Track;

export interface ScopeAirport {
  /** Airport reference point (the centre of the scope). */
  arp: Point;
  runways: Runway[];
  /** Designator of the runway in use, for example "18". */
  activeRunway?: string;
}

export type ScopeAlertType =
  | 'CONFLICT_PREDICTED'
  | 'CONFLICT'
  | 'TERRAIN'
  | 'RUNWAY_INCURSION'
  | 'WEATHER';

/** An alert as the scope needs it: what kind, and which flights it concerns (1 or 2 callsigns). */
export interface ScopeAlert {
  type: ScopeAlertType;
  callsigns: string[];
}

export type ScopeTheme = 'night' | 'day';

export interface RadarScopeProps {
  tracks: RadarTrack[];
  airport: ScopeAirport;
  alerts?: ScopeAlert[];
  /** Terrain outlines (for example the Zagros mountains) as lists of points. */
  terrain?: Point[][];
  selectedCallsign?: string | null;
  /** Called with the callsign of the clicked aircraft, or null when empty space is clicked. */
  onSelect?: (callsign: string | null) => void;
  /** Range (radius) of the scope in NM at zoom 1. Default 60. */
  rangeNm?: number;
  /** Distance between range rings in NM. Default 10. */
  ringSpacingNm?: number;
  showRings?: boolean;
  showLabels?: boolean;
  showTerrain?: boolean;
  theme?: ScopeTheme;
  className?: string;
}
