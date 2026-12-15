// "AI assist" toggle from the prototype. When on, routine clearances are
// issued automatically through the normal ClearanceService, so they pass the
// same safety checks (runway free etc.) and appear in the radio log and audit
// trail as controller "AI-ASSIST". It backs off from any flight a human
// controller has spoken to in the last 2 minutes.

import { FIXES } from '../../../shared/airport';
import type { ClearanceRequest, Flight } from '../../../shared/apiTypes';
import type { ClearanceService } from '../clearances/clearanceService';
import type { EventBus } from '../core/bus';
import { AppError } from '../core/errors';
import { bearingDeg, distanceNm, headingDiff, trackOffsets } from '../core/geo';
import type { FlightStore } from '../flights/flightStore';
import type { HandoffService } from '../flights/handoff';
import type { SimulationEngine } from './engine';

export const AI_ID = 'AI-ASSIST';
const HUMAN_BACKOFF_SEC = 120;
const LAND_CLEARANCE_NM = 4;

export class AiAssist {
  private lastHuman = new Map<string, number>(); // flightId -> sim time

  constructor(
    bus: EventBus,
    private store: FlightStore,
    private engine: SimulationEngine,
    private clearances: ClearanceService,
    private handoff: HandoffService,
    private activeRunway: () => string,
  ) {
    bus.on('clearance.issued', (c) => {
      if (c.controllerId !== AI_ID) this.lastHuman.set(c.flightId, this.engine.status.simTimeSec);
    });
    bus.on('flight.removed', ({ id }) => this.lastHuman.delete(id));
    bus.on('sim.tick', () => {
      if (this.engine.status.aiAssist) this.run();
    });
  }

  private run() {
    const t = this.engine.status.simTimeSec;
    for (const f of this.store.all()) {
      if (t - (this.lastHuman.get(f.id) ?? -Infinity) < HUMAN_BACKOFF_SEC) continue;
      // Radio-failure (7600) aircraft still get clearances: they count as sent
      // blind / by light signal, and the readback is logged as "no reply".
      this.consider(f, t);
    }
  }

  private consider(f: Flight, t: number) {
    if (f.kind === 'arrival') {
      const end = this.engine.runwayEnd(f.runway ?? this.activeRunway());
      const fix = end.id === '18' ? FIXES.FINAL18 : FIXES.FINAL36;
      // 1. Cleared for the approach near the final approach fix, or after a go-around.
      if (!f.approachCleared && f.state === 'Inbound' && distanceNm(f.track, fix) < 3) {
        this.issue({ flightId: f.id, type: 'APPROACH', runway: end.id });
      } else if (!f.approachCleared && f.state === 'Vectored' && t - f.stateSince > 10) {
        this.issue({ flightId: f.id, type: 'APPROACH', runway: end.id });
      }
      // 2. Landing clearance inside 4 NM if the runway is free (rejected with 409 otherwise).
      if (f.state === 'Final' && !f.landingCleared) {
        const dist = -trackOffsets(f.track, end.threshold, end.headingDeg).along;
        if (dist < LAND_CLEARANCE_NM) this.issue({ flightId: f.id, type: 'LAND', runway: end.id });
      }
      // 3. Taxi to a stand after vacating.
      if (f.state === 'Vacated' && !f.path.length && t - f.stateSince > 5) {
        this.issue({ flightId: f.id, type: 'TAXI' });
      }
    }
    // 4. Hand departures and overflights to Kirkuk ACC once high and far enough.
    if (
      (f.state === 'Airborne' || f.state === 'Enroute') &&
      !f.handoff &&
      f.track.altitudeFt >= 8000 &&
      distanceNm(f.track, { x: 0, y: 0 }) > 20 &&
      Math.abs(headingDiff(f.track.headingDeg, bearingDeg({ x: 0, y: 0 }, f.track))) < 90 // outbound
    ) {
      this.handoff.request(f, t);
    }
  }

  private issue(req: ClearanceRequest) {
    try {
      this.clearances.issue(req, { controllerId: AI_ID, role: 'supervisor' });
    } catch (err) {
      // 409 runway not clear / 422 not possible yet: just try again next tick.
      if (!(err instanceof AppError)) throw err;
    }
  }
}
