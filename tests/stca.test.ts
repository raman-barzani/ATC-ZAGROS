import { describe, expect, it } from 'vitest';
import { cpa, detectStca, isConflict } from '../backend/src/alerts/stca';
import type { SafetyContext } from '../backend/src/alerts/types';
import { airborne } from './helpers';

const ctx = (flights: SafetyContext['flights']): SafetyContext => ({ flights, runways: [], weather: [], activeRunway: '36' });

describe('cpa()', () => {
  it('head-on traffic meets halfway', () => {
    // 10 NM apart, each at 0.1 NM/s (360 kt) toward the other.
    const r = cpa({ x: 0, y: 0, vx: 0, vy: 0.1, alt: 5000, vs: 0 }, { x: 0, y: 10, vx: 0, vy: -0.1, alt: 5000, vs: 0 });
    expect(r.t).toBeCloseTo(50, 5);
    expect(r.miss).toBeCloseTo(0, 5);
    expect(r.vert).toBe(0);
    expect(isConflict(r)).toBe(true);
  });

  it('diverging traffic has t = 0', () => {
    const r = cpa({ x: 0, y: 0, vx: 0, vy: -0.1, alt: 5000, vs: 0 }, { x: 0, y: 10, vx: 0, vy: 0.1, alt: 5000, vs: 0 });
    expect(r.t).toBe(0);
    expect(r.miss).toBeCloseTo(10);
  });

  it('parallel same-speed traffic keeps its distance', () => {
    const r = cpa({ x: 0, y: 0, vx: 0.07, vy: 0, alt: 5000, vs: 0 }, { x: 0, y: 2, vx: 0.07, vy: 0, alt: 5000, vs: 0 });
    expect(r.t).toBe(0);
    expect(r.miss).toBeCloseTo(2);
  });

  it('accounts for vertical speed at the time of closest approach', () => {
    const r = cpa({ x: 0, y: 0, vx: 0, vy: 0.1, alt: 5000, vs: 0 }, { x: 0, y: 10, vx: 0, vy: -0.1, alt: 9000, vs: -50 });
    expect(r.vert).toBeCloseTo(1500); // 9000 - 50 * 50
  });

  it('is not a conflict beyond 90 s', () => {
    expect(isConflict({ t: 120, miss: 0, vert: 0 })).toBe(false);
  });
});

describe('detectStca', () => {
  it('raises STCA inside 3 NM and 1,000 ft', () => {
    const a = airborne('AAA1', { x: 0, y: 20, alt: 8000, hdg: 90 });
    const b = airborne('BBB2', { x: 2, y: 20, alt: 8500, hdg: 270 });
    const out = detectStca(ctx([a, b]));
    expect(out).toHaveLength(1);
    expect(out[0].type).toBe('STCA');
    expect(out[0].severity).toBe('alert');
  });

  it('does not alert with 1,000 ft vertical separation', () => {
    const a = airborne('AAA1', { x: 0, y: 20, alt: 8000, hdg: 90 });
    const b = airborne('BBB2', { x: 1, y: 20, alt: 9000, hdg: 90 });
    expect(detectStca(ctx([a, b]))).toHaveLength(0);
  });

  it('predicts a conflict within 90 s', () => {
    // 10 NM apart, closing at 500 kt total -> CPA in 72 s.
    const a = airborne('AAA1', { x: 0, y: 20, alt: 8000, hdg: 90, gs: 250 });
    const b = airborne('BBB2', { x: 10, y: 20, alt: 8000, hdg: 270, gs: 250 });
    const out = detectStca(ctx([a, b]));
    expect(out[0].type).toBe('STCA_PREDICTED');
    expect(Number(out[0].data?.inSeconds)).toBeGreaterThan(60);
    expect(Number(out[0].data?.inSeconds)).toBeLessThanOrEqual(90);
  });

  it('ignores aircraft on the ground', () => {
    const a = airborne('AAA1', { x: 0, y: 0, alt: 1341, hdg: 0 });
    a.track.onGround = true;
    const b = airborne('BBB2', { x: 0.5, y: 0, alt: 1341, hdg: 0 });
    b.track.onGround = true;
    expect(detectStca(ctx([a, b]))).toHaveLength(0);
  });

  it('gives the same key regardless of order', () => {
    const a = airborne('AAA1', { x: 0, y: 20, alt: 8000, hdg: 90 });
    const b = airborne('BBB2', { x: 1, y: 20, alt: 8000, hdg: 90 });
    expect(detectStca(ctx([a, b]))[0].key).toBe(detectStca(ctx([b, a]))[0].key);
  });
});
