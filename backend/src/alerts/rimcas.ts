// FR-07: runway incursion monitoring (RIMCAS). Runs every tick (1 s), so an
// incursion is flagged well inside the 2 s requirement.
// Rules:
//   1. Two or more movements on the runway at the same time.
//   2. Aircraft on final inside 2 NM while something else is on the runway.
//   3. A vehicle on the runway, or an aircraft on it without a clearance.

import { RUNWAYS } from '../../../shared/airport';
import type { Flight } from '../../../shared/apiTypes';
import { trackOffsets } from '../core/geo';
import { RunwayService } from '../runway/runwayService';
import type { AlertCandidate, Detector } from './types';

/** Is this movement allowed to be on the runway right now? */
function isAuthorised(f: Flight): boolean {
  if (f.kind === 'vehicle') return false;
  if (f.kind === 'departure') return f.lineupCleared || f.takeoffCleared;
  if (f.kind === 'arrival') return f.state === 'Landed' || f.state === 'Vacated';
  return false;
}

function shortFinal(flights: Flight[], runwayEnd: string): Flight[] {
  const end = RUNWAYS[0].ends.find((e) => e.id === runwayEnd) ?? RUNWAYS[0].ends[0];
  return flights.filter((f) => {
    if (f.kind !== 'arrival' || f.state !== 'Final') return false;
    const off = trackOffsets(f.track, end.threshold, end.headingDeg);
    return -off.along < 2 && -off.along > -0.2 && Math.abs(off.cross) < 0.5;
  });
}

export const detectRimcas: Detector = ({ flights, activeRunway }) => {
  const out: AlertCandidate[] = [];
  const onRunway = flights.filter((f) => RunwayService.isOnRunway(f));
  const finals = shortFinal(flights, activeRunway);

  if (onRunway.length >= 2) {
    out.push({
      key: `RIMCAS:multi:${onRunway.map((f) => f.id).sort().join('|')}`,
      type: 'RIMCAS',
      severity: 'alert',
      flightIds: onRunway.map((f) => f.id),
      callsigns: onRunway.map((f) => f.callsign),
      message: `RUNWAY INCURSION: ${onRunway.map((f) => f.callsign).join(', ')} on runway 18/36`,
    });
  }

  for (const arr of finals) {
    const blockers = onRunway.filter((f) => f.id !== arr.id);
    if (blockers.length) {
      out.push({
        key: `RIMCAS:final:${arr.id}`,
        type: 'RIMCAS',
        severity: 'alert',
        flightIds: [arr.id, ...blockers.map((b) => b.id)],
        callsigns: [arr.callsign, ...blockers.map((b) => b.callsign)],
        message: `RUNWAY OCCUPIED: ${arr.callsign} on short final, runway occupied by ${blockers.map((b) => b.callsign).join(', ')}`,
      });
    }
  }

  for (const f of onRunway) {
    if (isAuthorised(f)) continue;
    out.push({
      key: `RIMCAS:entry:${f.id}`,
      type: 'RIMCAS',
      severity: finals.length || onRunway.length > 1 ? 'alert' : 'warning',
      flightIds: [f.id],
      callsigns: [f.callsign],
      message: `RUNWAY INCURSION: ${f.callsign} on runway 18/36 without clearance`,
    });
  }
  return out;
};
