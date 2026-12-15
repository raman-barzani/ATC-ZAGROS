// FR-22: automatic one-way taxi routing. Departures always flow along
// taxiway A toward the departure end of the active runway; arrivals exit
// the runway and taxi back along A to a stand.

import { RUNWAYS, STANDS, TAXIWAYS, TAXIWAY_A_X } from '../../../shared/airport';
import type { Flight } from '../../../shared/apiTypes';
import { badRequest } from '../core/errors';
import { distanceNm } from '../core/geo';

type Pt = { x: number; y: number };

export interface TaxiRoute {
  names: string[];
  path: Pt[];
  destination: string; // holding point or stand
}

export function holdingPointFor(runwayEnd: string): string {
  for (const r of RUNWAYS) {
    const e = r.ends.find((x) => x.id === runwayEnd);
    if (e) {
      if (r.closed) throw badRequest(`Runway ${r.id} is closed`);
      if (!e.holdingPoints[0]) throw badRequest(`No holding point for runway ${runwayEnd}`);
      return e.holdingPoints[0];
    }
  }
  throw badRequest(`Unknown runway ${runwayEnd}`);
}

/** Stand -> connector -> A -> holding point of the departure runway. */
export function departureRoute(from: Pt, runwayEnd: string): TaxiRoute {
  const hp = holdingPointFor(runwayEnd);
  const hpPt = TAXIWAYS[hp];
  const connector = nearestConnector(from);
  const c = TAXIWAYS[connector];
  return {
    names: [connector, 'A', hp],
    destination: hp,
    path: [
      { x: c.x, y: from.y },
      { x: c.x, y: c.y },
      { x: TAXIWAY_A_X, y: c.y },
      { x: TAXIWAY_A_X, y: hpPt.y },
      { x: hpPt.x, y: hpPt.y },
    ],
  };
}

/** Runway exit -> A -> connector -> stand. */
export function arrivalRoute(from: Pt, stand: string): TaxiRoute {
  const s = STANDS[stand];
  if (!s) throw badRequest(`Unknown stand ${stand}`);
  const c = TAXIWAYS[s.via];
  return {
    names: ['A', s.via, stand],
    destination: stand,
    path: [
      { x: TAXIWAY_A_X, y: from.y },
      { x: TAXIWAY_A_X, y: c.y },
      { x: c.x, y: c.y },
      { x: c.x, y: s.y },
      { x: s.x, y: s.y },
    ],
  };
}

/** Pick the first stand nobody is standing on or taxiing to. */
export function freeStand(flights: Flight[]): string {
  const taken = new Set<string>();
  for (const f of flights) {
    const last = f.taxiRoute[f.taxiRoute.length - 1];
    if (last && STANDS[last]) taken.add(last);
    for (const [name, s] of Object.entries(STANDS)) {
      if (f.track.onGround && distanceNm(f.track, s) < 0.03) taken.add(name);
    }
  }
  return Object.keys(STANDS).find((s) => !taken.has(s)) ?? 'S1';
}

function nearestConnector(p: Pt): 'K' | 'K1' | 'K2' {
  const options: Array<'K' | 'K1' | 'K2'> = ['K', 'K1', 'K2'];
  return options.sort((a, b) => Math.abs(TAXIWAYS[a].y - p.y) - Math.abs(TAXIWAYS[b].y - p.y))[0];
}

/** The runway exit point an arrival should use (first connector after slowing down). */
export function exitPoint(y: number, runwayHeadingDeg: number): Pt {
  const exits = ['A2', 'A3', 'A4', 'A5'].map((n) => TAXIWAYS[n]);
  const northbound = runwayHeadingDeg === 360 || runwayHeadingDeg === 0;
  const ahead = exits
    .filter((e) => (northbound ? e.y >= y : e.y <= y))
    .sort((a, b) => Math.abs(a.y - y) - Math.abs(b.y - y));
  const chosen = ahead[0] ?? (northbound ? TAXIWAYS.A6 : TAXIWAYS.A1);
  return { x: chosen.x, y: chosen.y };
}
