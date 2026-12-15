// FR-16: import flight plans and correlate them to radar tracks by squawk.

import type { FlightPlan } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import { badRequest } from '../core/errors';
import { newId, nowIso } from '../core/ids';
import type { FlightStore } from './flightStore';

const SQUAWK_RE = /^[0-7]{4}$/;

export class FlightPlanService {
  private plans = new Map<string, FlightPlan>(); // key: squawk

  constructor(
    private store: FlightStore,
    private bus: EventBus,
  ) {
    // Re-try correlation every tick so newly appearing tracks get matched.
    bus.on('sim.tick', () => this.correlate());
  }

  import(plans: FlightPlan[], actor: string): { imported: number; matched: string[] } {
    for (const p of plans) {
      if (!SQUAWK_RE.test(p.squawk)) throw badRequest(`Invalid squawk "${p.squawk}" for ${p.callsign}`);
      if (!p.callsign || !p.aircraftType || !p.origin || !p.destination) {
        throw badRequest('Each plan needs callsign, squawk, aircraftType, origin and destination');
      }
    }
    for (const p of plans) {
      this.plans.set(p.squawk, { ...p, callsign: p.callsign.toUpperCase() });
    }
    this.bus.emit('audit', {
      id: newId('aud'),
      time: nowIso(),
      actor,
      action: 'flightplan.import',
      entity: 'flight_plan',
      entityId: plans.map((p) => p.callsign).join(','),
      before: null,
      after: plans,
    });
    return { imported: plans.length, matched: this.correlate() };
  }

  list(): FlightPlan[] {
    return [...this.plans.values()];
  }

  /** Attach plans to uncorrelated tracks with the same squawk. Returns matched callsigns. */
  correlate(): string[] {
    const matched: string[] = [];
    for (const f of this.store.all()) {
      if (f.plan || f.kind === 'vehicle') continue;
      const plan = this.plans.get(f.squawk);
      if (!plan) continue;
      f.plan = plan;
      f.callsign = plan.callsign;
      matched.push(plan.callsign);
      this.store.touch(f);
    }
    return matched;
  }
}
