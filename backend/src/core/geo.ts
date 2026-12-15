// Geometry helpers. All distances in NM, headings in degrees true.

import { AIRPORT } from '../../../shared/airport';

const DEG = Math.PI / 180;

export const normalizeDeg = (d: number): number => ((d % 360) + 360) % 360;

/** Signed smallest difference target - current, in (-180, 180]. */
export const headingDiff = (current: number, target: number): number => {
  let d = normalizeDeg(target) - normalizeDeg(current);
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return d;
};

export const distanceNm = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  Math.hypot(a.x - b.x, a.y - b.y);

/** Bearing from a to b, degrees true (0 = north). */
export const bearingDeg = (a: { x: number; y: number }, b: { x: number; y: number }): number =>
  normalizeDeg(Math.atan2(b.x - a.x, b.y - a.y) / DEG);

/** Velocity in NM per second from heading and ground speed. */
export const velocity = (headingDeg: number, groundSpeedKt: number) => ({
  vx: (groundSpeedKt * Math.sin(headingDeg * DEG)) / 3600,
  vy: (groundSpeedKt * Math.cos(headingDeg * DEG)) / 3600,
});

export const toLatLon = (x: number, y: number) => {
  const lat = AIRPORT.arp.lat + y / 60;
  const lon = AIRPORT.arp.lon + x / (60 * Math.cos(AIRPORT.arp.lat * DEG));
  return { lat: Math.round(lat * 1e6) / 1e6, lon: Math.round(lon * 1e6) / 1e6 };
};

export const fromLatLon = (lat: number, lon: number) => ({
  x: (lon - AIRPORT.arp.lon) * 60 * Math.cos(AIRPORT.arp.lat * DEG),
  y: (lat - AIRPORT.arp.lat) * 60,
});

/** Is a bearing inside [from, to) (handles wrap-around)? */
export const bearingInRange = (b: number, from: number, to: number): boolean => {
  const nb = normalizeDeg(b);
  if (to - from >= 360) return true;
  const f = normalizeDeg(from);
  const t = normalizeDeg(to);
  return f <= t ? nb >= f && nb < t : nb >= f || nb < t;
};

/**
 * Along-track and cross-track distance of point p relative to a line through
 * `origin` with direction `headingDeg`. Cross-track positive = right of course.
 */
export const trackOffsets = (
  p: { x: number; y: number },
  origin: { x: number; y: number },
  headingDeg: number,
) => {
  const dx = p.x - origin.x;
  const dy = p.y - origin.y;
  const ux = Math.sin(headingDeg * DEG);
  const uy = Math.cos(headingDeg * DEG);
  return { along: dx * ux + dy * uy, cross: dx * uy - dy * ux };
};

export const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));
