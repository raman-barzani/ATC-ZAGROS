// FR-08: arrival sequencing with minimum spacing on final, and automatic
// holding for arrivals that would arrive too early. Emergencies go first (FR-11).

import { FIXES, RUNWAYS } from '../../../shared/airport';
import type { Flight } from '../../../shared/apiTypes';
import { distanceNm } from '../core/geo';

export interface SequenceEntry {
  flightId: string;
  callsign: string;
  sequence: number;
  distanceNm: number;
  gapToLeaderNm: number | null;
  emergency: boolean;
}

export interface SequenceAction {
  flightId: string;
  action: 'hold' | 'release';
  reason: string;
}

export const MIN_SPACING_NM = 5;
const HOLD_ONLY_BEYOND_NM = 18; // track miles; don't hold aircraft already close in
const RELEASE_MARGIN_NM = 2;

const SEQUENCED_STATES = ['Inbound', 'Vectored', 'Holding', 'Final', 'GoAround'];

export function thresholdOf(runwayEnd: string) {
  for (const r of RUNWAYS) for (const e of r.ends) if (e.id === runwayEnd) return e.threshold;
  return RUNWAYS[0].ends[0].threshold;
}

export function computeSequence(
  flights: Flight[],
  runwayEnd: string,
): { entries: SequenceEntry[]; actions: SequenceAction[] } {
  const thr = thresholdOf(runwayEnd);
  const faf = runwayEnd === '18' ? FIXES.FINAL18 : FIXES.FINAL36;
  const finalLength = distanceNm(faf, thr);
  // Track miles: on final = straight to the threshold, otherwise via the final approach fix.
  const trackMiles = (f: Flight) =>
    f.state === 'Final' ? distanceNm(f.track, thr) : distanceNm(f.track, faf) + finalLength;
  const arrivals = flights
    .filter((f) => f.kind === 'arrival' && SEQUENCED_STATES.includes(f.state))
    .map((f) => ({ f, d: trackMiles(f) }))
    .sort((a, b) => a.d - b.d); // physical order along the arrival flow

  const actions: SequenceAction[] = [];
  const gaps = new Map<string, number | null>();
  let lastFlowingDistance: number | null = null; // last aircraft ahead that is not holding

  for (const { f, d } of arrivals) {
    const gap = lastFlowingDistance === null ? null : d - lastFlowingDistance;
    gaps.set(f.id, gap);
    if (f.emergency) {
      // FR-11: emergencies are never held.
      if (f.state === 'Holding') actions.push({ flightId: f.id, action: 'release', reason: 'emergency priority' });
      lastFlowingDistance = d;
      continue;
    }
    if (f.state === 'Inbound' && gap !== null && gap < MIN_SPACING_NM && d > HOLD_ONLY_BEYOND_NM) {
      actions.push({ flightId: f.id, action: 'hold', reason: `only ${gap.toFixed(1)} NM behind the aircraft ahead` });
      continue; // a holding aircraft is not a leader for the next one
    }
    if (f.state === 'Holding') {
      if (gap === null || gap >= MIN_SPACING_NM + RELEASE_MARGIN_NM) {
        actions.push({ flightId: f.id, action: 'release', reason: 'spacing available' });
        lastFlowingDistance = d;
      }
      continue;
    }
    lastFlowingDistance = d;
  }

  // Landing order shown to controllers: emergencies first, then distance.
  const entries: SequenceEntry[] = [...arrivals]
    .sort((a, b) => Number(!!b.f.emergency) - Number(!!a.f.emergency) || a.d - b.d)
    .map(({ f, d }, i) => {
      const gap = gaps.get(f.id) ?? null;
      return {
        flightId: f.id,
        callsign: f.callsign,
        sequence: i + 1,
        distanceNm: Math.round(d * 10) / 10,
        gapToLeaderNm: gap === null ? null : Math.round(gap * 10) / 10,
        emergency: !!f.emergency,
      };
    });

  return { entries, actions };
}
