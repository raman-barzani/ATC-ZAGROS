// FR-17: electronic handoff to Kirkuk ACC with accept / reject.
// The ACC side is simulated: it answers after a few seconds.

import { FREQUENCIES } from '../../../shared/airport';
import type { Flight } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import { badRequest } from '../core/errors';
import { distanceNm } from '../core/geo';
import { newId, nowIso } from '../core/ids';
import type { FlightStore } from './flightStore';

const ACC_RESPONSE_SEC = 5;
const ACC_MIN_ALT_FT = 7000;

export class HandoffService {
  private pending = new Map<string, number>(); // flightId -> sim time requested

  constructor(
    private store: FlightStore,
    private bus: EventBus,
  ) {
    bus.on('sim.tick', ({ simTimeSec }) => this.tick(simTimeSec));
  }

  request(flight: Flight, simTimeSec: number): Flight {
    if (!['Airborne', 'Enroute'].includes(flight.state)) {
      throw badRequest(`${flight.callsign} must be an airborne departure or overflight to hand off`);
    }
    if (flight.handoff?.status === 'pending') return flight; // idempotent
    flight.handoff = { to: 'KIRKUK_ACC', status: 'pending', requestedAt: nowIso() };
    this.pending.set(flight.id, simTimeSec);
    this.store.touch(flight);
    return flight;
  }

  /** Simulated ACC decision. */
  private tick(simTimeSec: number) {
    for (const [id, requestedAt] of this.pending) {
      if (simTimeSec - requestedAt < ACC_RESPONSE_SEC) continue;
      this.pending.delete(id);
      const f = this.store.get(id);
      if (!f || !f.handoff) continue;
      const ok = f.track.altitudeFt >= ACC_MIN_ALT_FT && distanceNm(f.track, { x: 0, y: 0 }) > 10;
      f.handoff.status = ok ? 'accepted' : 'rejected';
      f.handoff.answeredAt = nowIso();
      if (ok) {
        f.position = 'acc';
        f.frequency = FREQUENCIES.acc;
        this.store.setState(f, 'HandedOff', simTimeSec);
      } else {
        f.handoff.reason = `ACC requires at least ${ACC_MIN_ALT_FT} ft and 10 NM from the field`;
        this.store.touch(f);
      }
      this.bus.emit('radio.message', {
        id: newId('rad'),
        time: nowIso(),
        frequency: FREQUENCIES.acc,
        speaker: 'system',
        controllerId: null,
        callsign: f.callsign,
        text: ok
          ? `HANDOFF ${f.callsign} ACCEPTED by Kirkuk ACC`
          : `HANDOFF ${f.callsign} REJECTED by Kirkuk ACC: ${f.handoff.reason}`,
      });
    }
  }
}
