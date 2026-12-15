// FR-19: movements, go-arounds, holding time and separation losses.

import type { Stats } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import type { FlightStore } from '../flights/flightStore';

export class Statistics {
  private s: Stats = emptyStats();

  constructor(bus: EventBus, store: FlightStore) {
    bus.on('flight.stateChanged', ({ to }) => {
      if (to === 'Landed') {
        this.s.landings += 1;
        this.s.movements += 1;
      }
      if (to === 'Airborne') {
        this.s.takeoffs += 1;
        this.s.movements += 1;
      }
      if (to === 'GoAround') this.s.goArounds += 1;
    });
    bus.on('alert.raised', (a) => {
      this.s.alertsByType[a.type] = (this.s.alertsByType[a.type] ?? 0) + 1;
      if (a.type === 'STCA') this.s.separationLosses += 1;
    });
    bus.on('sim.tick', ({ dt }) => {
      this.s.holdingTimeSec += store.all().filter((f) => f.state === 'Holding').length * dt;
    });
  }

  get(): Stats {
    return { ...this.s, alertsByType: { ...this.s.alertsByType } };
  }

  reset() {
    this.s = emptyStats();
  }
}

function emptyStats(): Stats {
  return { movements: 0, landings: 0, takeoffs: 0, goArounds: 0, holdingTimeSec: 0, separationLosses: 0, alertsByType: {} };
}
