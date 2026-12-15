// Pure movement physics. No knowledge of clearances or runways here.

import type { Flight, Trend } from '../../../shared/apiTypes';
import { clamp, distanceNm, headingDiff, normalizeDeg, toLatLon, velocity } from '../core/geo';

export const STANDARD_TURN_DEG_S = 3;
export const CLIMB_FPM = 2000;
export const DESCENT_FPM = 1800;
export const ACCEL_KT_S = 1.5;
export const TAXI_SPEED_KT = 15;

/** Turn toward a heading at standard rate. */
export function turnToward(f: Flight, target: number, dt: number, rate = STANDARD_TURN_DEG_S) {
  const diff = headingDiff(f.track.headingDeg, target);
  const step = clamp(diff, -rate * dt, rate * dt);
  f.track.headingDeg = normalizeDeg(f.track.headingDeg + step);
}

export function adjustSpeed(f: Flight, target: number, dt: number, accel = ACCEL_KT_S) {
  const d = target - f.track.groundSpeedKt;
  f.track.groundSpeedKt = Math.max(0, f.track.groundSpeedKt + clamp(d, -accel * dt, accel * dt));
}

export function adjustAltitude(f: Flight, target: number, dt: number, climbFpm = CLIMB_FPM, descentFpm = DESCENT_FPM) {
  const d = target - f.track.altitudeFt;
  const maxUp = (climbFpm / 60) * dt;
  const maxDown = (descentFpm / 60) * dt;
  const step = clamp(d, -maxDown, maxUp);
  f.track.altitudeFt += step;
  f.track.verticalSpeedFpm = Math.round((step / dt) * 60);
}

export function moveForward(f: Flight, dt: number) {
  const v = velocity(f.track.headingDeg, f.track.groundSpeedKt);
  f.track.x += v.vx * dt;
  f.track.y += v.vy * dt;
}

/** Follow f.path at the given speed. Returns true once the path is finished. */
export function followPath(f: Flight, dt: number, speedKt = TAXI_SPEED_KT): boolean {
  let budget = (speedKt / 3600) * dt; // NM we can move this tick
  f.track.groundSpeedKt = f.path.length ? speedKt : 0;
  while (budget > 0 && f.path.length) {
    const next = f.path[0];
    const d = distanceNm(f.track, next);
    if (d > 1e-6) {
      f.track.headingDeg = Math.round(normalizeDeg((Math.atan2(next.x - f.track.x, next.y - f.track.y) * 180) / Math.PI));
    }
    if (d <= budget) {
      f.track.x = next.x;
      f.track.y = next.y;
      budget -= d;
      f.path.shift();
    } else {
      f.track.x += ((next.x - f.track.x) / d) * budget;
      f.track.y += ((next.y - f.track.y) / d) * budget;
      budget = 0;
    }
  }
  if (!f.path.length) f.track.groundSpeedKt = 0;
  return f.path.length === 0;
}

export function finishTrack(f: Flight, now: string) {
  const vs = f.track.verticalSpeedFpm;
  const trend: Trend = vs > 300 ? 'climb' : vs < -300 ? 'descend' : 'level';
  f.track.trend = trend;
  const ll = toLatLon(f.track.x, f.track.y);
  f.track.lat = ll.lat;
  f.track.lon = ll.lon;
  f.track.updatedAt = now;
}
