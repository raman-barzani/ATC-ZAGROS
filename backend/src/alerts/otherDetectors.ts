// FR-12 weather penetration, go-around alert (no landing clearance at 2 NM)
// and FR-11 emergency squawks.

import { RUNWAYS } from '../../../shared/airport';
import type { EmergencySquawk } from '../../../shared/apiTypes';
import { distanceNm, trackOffsets, velocity } from '../core/geo';
import type { AlertCandidate, Detector } from './types';

const WX_LOOKAHEAD_S = 60;

export const detectWeather: Detector = ({ flights, weather }) => {
  const out: AlertCandidate[] = [];
  for (const f of flights) {
    if (f.kind === 'vehicle' || f.track.onGround) continue;
    const v = velocity(f.track.headingDeg, f.track.groundSpeedKt);
    const future = { x: f.track.x + v.vx * WX_LOOKAHEAD_S, y: f.track.y + v.vy * WX_LOOKAHEAD_S };
    for (const c of weather) {
      if (f.track.altitudeFt > c.topFt) continue;
      const inside = distanceNm(f.track, c) <= c.radiusNm;
      const soon = distanceNm(future, c) <= c.radiusNm;
      if (!inside && !soon) continue;
      out.push({
        key: `WEATHER:${f.id}:${c.id}`,
        type: 'WEATHER',
        severity: inside ? 'alert' : 'warning',
        flightIds: [f.id],
        callsigns: [f.callsign],
        message: inside
          ? `${f.callsign} inside thunderstorm cell ${c.id}`
          : `${f.callsign} will enter thunderstorm cell ${c.id} within ${WX_LOOKAHEAD_S} s`,
        data: { cell: c.id },
      });
    }
  }
  return out;
};

export const detectGoAroundRisk: Detector = ({ flights }) => {
  const out: AlertCandidate[] = [];
  for (const f of flights) {
    if (f.kind !== 'arrival' || f.state !== 'Final' || f.landingCleared) continue;
    const end = RUNWAYS[0].ends.find((e) => e.id === f.runway) ?? RUNWAYS[0].ends[0];
    const dist = -trackOffsets(f.track, end.threshold, end.headingDeg).along;
    if (dist <= 2) {
      out.push({
        key: `GO_AROUND:${f.id}`,
        type: 'GO_AROUND',
        severity: 'warning',
        flightIds: [f.id],
        callsigns: [f.callsign],
        message: `${f.callsign} ${dist.toFixed(1)} NM final without landing clearance`,
        data: { distanceNm: Math.round(dist * 10) / 10 },
      });
    }
  }
  return out;
};

const EMERGENCY_TEXT: Record<EmergencySquawk, string> = {
  '7700': 'EMERGENCY (7700)',
  '7600': 'RADIO FAILURE (7600)',
  '7500': 'UNLAWFUL INTERFERENCE (7500)',
};

export const detectEmergency: Detector = ({ flights }) =>
  flights
    .filter((f) => f.squawk in EMERGENCY_TEXT)
    .map((f) => ({
      key: `EMERGENCY:${f.id}`,
      type: 'EMERGENCY' as const,
      severity: 'alert' as const,
      flightIds: [f.id],
      callsigns: [f.callsign],
      message: `${f.callsign} ${EMERGENCY_TEXT[f.squawk as EmergencySquawk]}`,
      data: { squawk: f.squawk },
    }));
