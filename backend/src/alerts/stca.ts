// FR-05: Short-Term Conflict Alert.
// Current conflict: horizontal < 3 NM AND vertical < 1,000 ft.
// Predicted conflict: closest point of approach within 90 s breaks both minima.

import { AIRPORT } from '../../../shared/airport';
import type { Flight } from '../../../shared/apiTypes';
import { velocity } from '../core/geo';
import { pairKey, type AlertCandidate, type Detector } from './types';

export const STCA_HORIZONTAL_NM = 3;
export const STCA_VERTICAL_FT = 1000;
export const STCA_LOOKAHEAD_S = 90;

/** Positions in NM, velocities in NM/s, altitude in ft, vertical speed in ft/s. */
export interface CpaTrack {
  x: number;
  y: number;
  vx: number;
  vy: number;
  alt: number;
  vs: number;
}

export interface CpaResult {
  t: number; // seconds until closest approach (0 if diverging)
  miss: number; // horizontal distance at that time, NM
  vert: number; // vertical separation at that time, ft
}

/** Time and distance of closest point of approach between two straight-line tracks. */
export function cpa(a: CpaTrack, b: CpaTrack): CpaResult {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const dvx = b.vx - a.vx;
  const dvy = b.vy - a.vy;
  const relSpeedSq = dvx * dvx + dvy * dvy;
  const t = relSpeedSq < 1e-12 ? 0 : Math.max(0, -(dx * dvx + dy * dvy) / relSpeedSq);
  const miss = Math.hypot(dx + dvx * t, dy + dvy * t);
  const vert = Math.abs(b.alt + b.vs * t - (a.alt + a.vs * t));
  return { t, miss, vert };
}

export const isConflict = (r: CpaResult) =>
  r.miss < STCA_HORIZONTAL_NM && r.vert < STCA_VERTICAL_FT && r.t <= STCA_LOOKAHEAD_S;

export function toCpaTrack(f: Flight): CpaTrack {
  const v = velocity(f.track.headingDeg, f.track.groundSpeedKt);
  return { x: f.track.x, y: f.track.y, vx: v.vx, vy: v.vy, alt: f.track.altitudeFt, vs: f.track.verticalSpeedFpm / 60 };
}

/** Aircraft STCA should look at: airborne and above 300 ft AGL. */
const eligible = (f: Flight) =>
  f.kind !== 'vehicle' && !f.track.onGround && f.track.altitudeFt > AIRPORT.elevationFt + 300;

export const detectStca: Detector = ({ flights }) => {
  const out: AlertCandidate[] = [];
  const list = flights.filter(eligible);
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const a = list[i];
      const b = list[j];
      const ta = toCpaTrack(a);
      const tb = toCpaTrack(b);
      const nowH = Math.hypot(ta.x - tb.x, ta.y - tb.y);
      const nowV = Math.abs(ta.alt - tb.alt);
      const names = [a.callsign, b.callsign];
      if (nowH < STCA_HORIZONTAL_NM && nowV < STCA_VERTICAL_FT) {
        out.push({
          key: pairKey('STCA', a.id, b.id),
          type: 'STCA',
          severity: 'alert',
          flightIds: [a.id, b.id],
          callsigns: names,
          message: `STCA ${names.join(' / ')}: ${nowH.toFixed(2)} NM, ${Math.round(nowV)} ft`,
          data: { horizontalNm: round1(nowH), verticalFt: Math.round(nowV) },
        });
        continue;
      }
      const r = cpa(ta, tb);
      if (r.t > 0 && isConflict(r)) {
        out.push({
          key: pairKey('STCA_PREDICTED', a.id, b.id),
          type: 'STCA_PREDICTED',
          severity: 'warning',
          flightIds: [a.id, b.id],
          callsigns: names,
          message: `Predicted conflict ${names.join(' / ')} in ${Math.round(r.t)} s: ${r.miss.toFixed(1)} NM, ${Math.round(r.vert)} ft`,
          data: { inSeconds: Math.round(r.t), missNm: round1(r.miss), verticalFt: Math.round(r.vert) },
        });
      }
    }
  }
  return out;
};

const round1 = (n: number) => Math.round(n * 10) / 10;
