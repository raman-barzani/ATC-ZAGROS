import { describe, expect, it } from 'vitest';
import {
  formatAltitude,
  hitTest,
  nmToScreen,
  predictNm,
  screenToNm,
  toNm,
  zoomAt,
} from '../frontend/src/components/RadarScope/radarMath';
import type { View } from '../frontend/src/components/RadarScope/radarMath';

const ARP = { lat: 36.2376, lon: 43.9631 };
const view: View = { widthPx: 800, heightPx: 600, rangeNm: 60, zoom: 1, pan: { x: 0, y: 0 } };

describe('toNm', () => {
  it('puts the origin at 0,0', () => {
    const n = toNm(ARP, ARP);
    expect(n.x).toBeCloseTo(0);
    expect(n.y).toBeCloseTo(0);
  });
  it('one degree north is 60 NM north', () => {
    const n = toNm({ lat: ARP.lat + 1, lon: ARP.lon }, ARP);
    expect(n.y).toBeCloseTo(60);
    expect(n.x).toBeCloseTo(0);
  });
  it('one degree east is shorter than 60 NM at this latitude', () => {
    const n = toNm({ lat: ARP.lat, lon: ARP.lon + 1 }, ARP);
    expect(n.x).toBeCloseTo(60 * Math.cos((ARP.lat * Math.PI) / 180));
  });
});

describe('screen conversion', () => {
  it('maps the airport to the centre of the canvas', () => {
    expect(nmToScreen({ x: 0, y: 0 }, view)).toEqual({ x: 400, y: 300 });
  });
  it('north is up and east is right', () => {
    const north = nmToScreen({ x: 0, y: 10 }, view);
    const east = nmToScreen({ x: 10, y: 0 }, view);
    expect(north.y).toBeLessThan(300);
    expect(east.x).toBeGreaterThan(400);
  });
  it('round-trips a point', () => {
    const back = screenToNm(nmToScreen({ x: 12.5, y: -7 }, view), view);
    expect(back.x).toBeCloseTo(12.5);
    expect(back.y).toBeCloseTo(-7);
  });
  it('the range ring fits the smaller canvas dimension at zoom 1', () => {
    const edge = nmToScreen({ x: 0, y: 60 }, view);
    expect(edge.y).toBeCloseTo(0);
  });
});

describe('predictNm', () => {
  it('120 kt due east for 60 s moves 2 NM east', () => {
    const p = predictNm({ x: 0, y: 0 }, 90, 120, 60);
    expect(p.x).toBeCloseTo(2);
    expect(p.y).toBeCloseTo(0);
  });
  it('heading 0 moves north', () => {
    const p = predictNm({ x: 0, y: 0 }, 0, 60, 60);
    expect(p.y).toBeCloseTo(1);
  });
});

describe('zoomAt', () => {
  it('keeps the point under the cursor fixed', () => {
    const anchor = { x: 250, y: 120 };
    const before = screenToNm(anchor, view);
    const next = zoomAt(view, 2, anchor);
    const after = screenToNm(anchor, { ...view, ...next });
    expect(after.x).toBeCloseTo(before.x);
    expect(after.y).toBeCloseTo(before.y);
    expect(next.zoom).toBe(2);
  });
  it('never zooms past the limits', () => {
    expect(zoomAt(view, 1000, { x: 0, y: 0 }).zoom).toBe(20);
    expect(zoomAt(view, 0.0001, { x: 0, y: 0 }).zoom).toBe(0.5);
  });
});

describe('hitTest', () => {
  const pts = [{ x: 10, y: 10 }, { x: 100, y: 100 }];
  it('finds the nearest point inside the radius', () => {
    expect(hitTest(pts, 104, 98, 14)).toBe(1);
  });
  it('returns -1 when nothing is close', () => {
    expect(hitTest(pts, 50, 50, 14)).toBe(-1);
  });
});

describe('formatAltitude', () => {
  it('shows hundreds of feet with three digits', () => {
    expect(formatAltitude(4500)).toBe('045');
    expect(formatAltitude(850)).toBe('009');
    expect(formatAltitude(35000)).toBe('350');
  });
});
