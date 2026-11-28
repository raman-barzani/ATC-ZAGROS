import type { Point } from '../../../../shared/types';

/** A position in nautical miles relative to the airport: x = east, y = north. */
export interface Nm {
  x: number;
  y: number;
}

export interface ScreenPoint {
  x: number;
  y: number;
}

/** Everything needed to convert between nautical miles and canvas pixels. */
export interface View {
  widthPx: number;
  heightPx: number;
  /** The range (in NM) that fits the radius of the scope at zoom 1. */
  rangeNm: number;
  zoom: number;
  /** The point (in NM from the airport) shown at the centre of the canvas. */
  pan: Nm;
}

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 20;
const NM_PER_DEG_LAT = 60;
const M_PER_NM = 1852;

export function clampZoom(zoom: number): number {
  return Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));
}

/** Converts a lat/lon to NM east/north of the origin (flat-earth, accurate enough for a 60 NM scope). */
export function toNm(p: Point, origin: Point): Nm {
  const x = (p.lon - origin.lon) * Math.cos((origin.lat * Math.PI) / 180) * NM_PER_DEG_LAT;
  const y = (p.lat - origin.lat) * NM_PER_DEG_LAT;
  return { x, y };
}

export function metresToNm(m: number): number {
  return m / M_PER_NM;
}

/** Pixels per nautical mile for the current view. */
export function pxPerNm(view: View): number {
  return ((Math.min(view.widthPx, view.heightPx) / 2) / view.rangeNm) * view.zoom;
}

export function nmToScreen(n: Nm, view: View): ScreenPoint {
  const s = pxPerNm(view);
  return {
    x: view.widthPx / 2 + (n.x - view.pan.x) * s,
    y: view.heightPx / 2 - (n.y - view.pan.y) * s,
  };
}

export function screenToNm(p: ScreenPoint, view: View): Nm {
  const s = pxPerNm(view);
  return {
    x: view.pan.x + (p.x - view.widthPx / 2) / s,
    y: view.pan.y - (p.y - view.heightPx / 2) / s,
  };
}

/** Unit vector for a heading in degrees (0 = north, 90 = east). */
export function headingToUnit(headingDeg: number): Nm {
  const r = (headingDeg * Math.PI) / 180;
  return { x: Math.sin(r), y: Math.cos(r) };
}

/** Where an aircraft will be after `seconds` if it keeps its heading and speed. */
export function predictNm(pos: Nm, headingDeg: number, speedKt: number, seconds: number): Nm {
  const d = headingToUnit(headingDeg);
  const distNm = (speedKt / 3600) * seconds;
  return { x: pos.x + d.x * distNm, y: pos.y + d.y * distNm };
}

export function distanceNm(a: Nm, b: Nm): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

/**
 * Zooms the view by `factor` while keeping the point under `anchor` (a canvas pixel) fixed.
 * Returns the new zoom and pan.
 */
export function zoomAt(view: View, factor: number, anchor: ScreenPoint): { zoom: number; pan: Nm } {
  const before = screenToNm(anchor, view);
  const zoom = clampZoom(view.zoom * factor);
  const after = screenToNm(anchor, { ...view, zoom });
  return { zoom, pan: { x: view.pan.x + (before.x - after.x), y: view.pan.y + (before.y - after.y) } };
}

/** Returns the index of the nearest point within `radiusPx` of (x, y), or -1 if none. */
export function hitTest(points: ScreenPoint[], x: number, y: number, radiusPx: number): number {
  let best = -1;
  let bestDist = radiusPx;
  points.forEach((p, i) => {
    const d = Math.hypot(p.x - x, p.y - y);
    if (d <= bestDist) {
      bestDist = d;
      best = i;
    }
  });
  return best;
}

/** Altitude in hundreds of feet, three digits: 4500 ft -> "045". */
export function formatAltitude(ft: number): string {
  return String(Math.max(0, Math.round(ft / 100))).padStart(3, '0');
}

export function formatSpeed(kt: number): string {
  return String(Math.round(kt));
}
