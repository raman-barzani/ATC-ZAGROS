// FR-06: Minimum Safe Altitude Warning. Alerts when an airborne track is
// (or within 60 s will be) below the minimum altitude of the sector it is in.
// Aircraft established on final, going around or just departed are exempt
// near the airport, as in real MSAW inhibition areas.

import { MSAW_SECTORS } from '../../../shared/airport';
import type { Flight } from '../../../shared/apiTypes';
import { bearingDeg, bearingInRange, distanceNm, velocity } from '../core/geo';
import type { AlertCandidate, Detector } from './types';

const LOOKAHEAD_S = 60;
const ARP = { x: 0, y: 0 };

export function sectorAt(p: { x: number; y: number }) {
  const d = distanceNm(p, ARP);
  const b = bearingDeg(ARP, p);
  return MSAW_SECTORS.find((s) => d >= s.minNm && d < s.maxNm && bearingInRange(b, s.fromBearing, s.toBearing)) ?? null;
}

export function minimumAltitudeAt(p: { x: number; y: number }): number {
  return sectorAt(p)?.minAltFt ?? 0;
}

function inhibited(f: Flight): boolean {
  const d = distanceNm(f.track, ARP);
  if (f.state === 'Final' || f.state === 'Landed') return true;
  if ((f.state === 'GoAround' || f.state === 'TakeOffRoll') && d < 10) return true;
  // Departures climbing at a normal rate are inhibited out to 20 NM.
  if (f.kind === 'departure' && f.state === 'Airborne' && d < 20 && f.track.verticalSpeedFpm >= 1000) return true;
  return false;
}

export const detectMsaw: Detector = ({ flights }) => {
  const out: AlertCandidate[] = [];
  for (const f of flights) {
    if (f.kind === 'vehicle' || f.track.onGround || inhibited(f)) continue;
    const sector = sectorAt(f.track);
    if (!sector) continue;
    if (f.track.altitudeFt < sector.minAltFt) {
      out.push({
        key: `MSAW:${f.id}`,
        type: 'MSAW',
        severity: 'alert',
        flightIds: [f.id],
        callsigns: [f.callsign],
        message: `MSAW ${f.callsign}: ${Math.round(f.track.altitudeFt)} ft, minimum ${sector.minAltFt} ft (${sector.name})`,
        data: { altitudeFt: Math.round(f.track.altitudeFt), minimumFt: sector.minAltFt, sector: sector.name },
      });
      continue;
    }
    // Predictive: where will it be in 60 s?
    const v = velocity(f.track.headingDeg, f.track.groundSpeedKt);
    const future = { x: f.track.x + v.vx * LOOKAHEAD_S, y: f.track.y + v.vy * LOOKAHEAD_S };
    // Projected altitude, but not below the cleared level the aircraft will level off at.
    const projected = f.track.altitudeFt + (f.track.verticalSpeedFpm / 60) * LOOKAHEAD_S;
    const clearedFloor = Math.min(f.track.altitudeFt, f.target.altitudeFt);
    const futureAlt = Math.max(projected, clearedFloor);
    const fs = sectorAt(future);
    if (fs && futureAlt < fs.minAltFt) {
      out.push({
        key: `MSAW:${f.id}`,
        type: 'MSAW',
        severity: 'warning',
        flightIds: [f.id],
        callsigns: [f.callsign],
        message: `MSAW predicted ${f.callsign}: below ${fs.minAltFt} ft (${fs.name}) within ${LOOKAHEAD_S} s`,
        data: { predictedAltFt: Math.round(futureAlt), minimumFt: fs.minAltFt, sector: fs.name },
      });
    }
  }
  return out;
};
