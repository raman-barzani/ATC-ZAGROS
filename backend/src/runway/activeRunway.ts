// FR-09: recommend the active runway from headwind and crosswind components.

import { RUNWAYS } from '../../../shared/airport';
import type { RunwayRecommendation, Wind } from '../../../shared/apiTypes';

const DEG = Math.PI / 180;
export const MAX_TAILWIND_KT = 5;
export const MAX_CROSSWIND_KT = 25;

export function windComponents(wind: Wind, runwayHeadingDeg: number) {
  const angle = (wind.directionDeg - runwayHeadingDeg) * DEG;
  const speed = wind.gustKt ?? wind.speedKt;
  const headwind = speed * Math.cos(angle); // negative = tailwind
  const crosswind = Math.abs(speed * Math.sin(angle));
  return { headwind: Math.round(headwind * 10) / 10, crosswind: Math.round(crosswind * 10) / 10 };
}

export function recommendRunway(wind: Wind): RunwayRecommendation {
  const ends = RUNWAYS.filter((r) => !r.closed).flatMap((r) =>
    r.ends.map((e) => {
      const c = windComponents(wind, e.headingDeg);
      return { runway: e.id, headwindKt: c.headwind, crosswindKt: c.crosswind };
    }),
  );
  // Prefer ends within limits, then the most headwind.
  const usable = ends.filter((e) => -e.headwindKt <= MAX_TAILWIND_KT && e.crosswindKt <= MAX_CROSSWIND_KT);
  const pool = usable.length ? usable : ends;
  const best = [...pool].sort((a, b) => b.headwindKt - a.headwindKt)[0];
  return {
    runway: best.runway,
    headwindKt: Math.max(0, best.headwindKt),
    tailwindKt: Math.max(0, -best.headwindKt),
    crosswindKt: best.crosswindKt,
    ends,
  };
}
