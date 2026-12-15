// Runway occupancy, reservations and stop bars (FR-04, FR-07, FR-24).
// Occupancy is recomputed from track positions every tick.

import { RUNWAYS, RUNWAY_HALF_LENGTH_NM, RUNWAY_HALF_WIDTH_NM } from '../../../shared/airport';
import type { Flight, RunwayStatus } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import { badRequest } from '../core/errors';
import type { FlightStore } from '../flights/flightStore';

type ReservationKind = 'landing' | 'takeoff' | 'lineup';

export class RunwayService {
  private status = new Map<string, RunwayStatus>();

  constructor(
    private store: FlightStore,
    private bus: EventBus,
  ) {
    for (const r of RUNWAYS) {
      const stopBars: Record<string, 'red' | 'green'> = {};
      for (const e of r.ends) for (const hp of e.holdingPoints) stopBars[hp] = 'red';
      this.status.set(r.id, {
        id: r.id,
        closed: r.closed,
        lengthM: r.lengthM,
        ends: r.ends.map((e) => ({ ...e, holdingPoints: [...e.holdingPoints] })),
        occupiedBy: [],
        reservedFor: null,
        stopBars,
      });
    }
    bus.on('sim.tick', () => this.updateOccupancy());
    bus.on('flight.stateChanged', ({ flight, to }) => {
      // Release reservations once the movement is complete or abandoned.
      if (['Vacated', 'GoAround', 'Airborne', 'Taxi', 'Vectored'].includes(to)) this.release(flight.id);
      // Stop bar goes back to red once the aircraft has entered the runway.
      if (to === 'LinedUp' || to === 'TakeOffRoll') this.setAllStopBars('red');
    });
    bus.on('flight.removed', ({ id }) => this.release(id));
  }

  list(): RunwayStatus[] {
    return [...this.status.values()];
  }

  /** Runway id ("18/36") that contains a given end ("36"). */
  runwayOf(end: string): RunwayStatus {
    const clean = end.replace(/^RWY/i, '');
    for (const r of this.status.values()) if (r.ends.some((e) => e.id === clean) || r.id === clean) return r;
    throw badRequest(`Unknown runway ${end}`);
  }

  endInfo(end: string) {
    const clean = end.replace(/^RWY/i, '');
    const r = this.runwayOf(clean);
    const e = r.ends.find((x) => x.id === clean);
    if (!e) throw badRequest(`Unknown runway end ${end}`);
    return e;
  }

  /** True if nothing else is on, or has a clearance for, the runway. */
  isFreeFor(end: string, flightId: string): { free: boolean; reason?: string } {
    const r = this.runwayOf(end);
    if (r.closed) return { free: false, reason: `RUNWAY ${r.id} CLOSED` };
    const others = r.occupiedBy.filter((id) => id !== flightId);
    if (others.length) {
      const names = others.map((id) => this.store.get(id)?.callsign ?? id).join(', ');
      return { free: false, reason: `RUNWAY NOT CLEAR: occupied by ${names}` };
    }
    if (r.reservedFor && r.reservedFor.flightId !== flightId) {
      const who = this.store.get(r.reservedFor.flightId)?.callsign ?? r.reservedFor.flightId;
      return { free: false, reason: `RUNWAY NOT CLEAR: reserved for ${who} (${r.reservedFor.kind})` };
    }
    return { free: true };
  }

  reserve(end: string, flightId: string, kind: ReservationKind) {
    const r = this.runwayOf(end);
    r.reservedFor = { flightId, kind };
    this.bus.emit('runway.changed', r);
  }

  release(flightId: string) {
    for (const r of this.status.values()) {
      if (r.reservedFor?.flightId === flightId) {
        r.reservedFor = null;
        this.bus.emit('runway.changed', r);
      }
    }
  }

  setStopBar(holdingPoint: string, state: 'red' | 'green') {
    for (const r of this.status.values()) {
      if (holdingPoint in r.stopBars) {
        r.stopBars[holdingPoint] = state;
        this.bus.emit('runway.changed', r);
      }
    }
  }

  stopBar(holdingPoint: string): 'red' | 'green' {
    for (const r of this.status.values()) if (holdingPoint in r.stopBars) return r.stopBars[holdingPoint];
    return 'red';
  }

  private setAllStopBars(state: 'red' | 'green') {
    for (const r of this.status.values()) for (const hp of Object.keys(r.stopBars)) r.stopBars[hp] = state;
  }

  setClosed(runwayId: string, closed: boolean) {
    const r = this.runwayOf(runwayId);
    r.closed = closed;
    this.bus.emit('runway.changed', r);
  }

  /** Anything on the ground inside the runway strip counts as occupying it. */
  static isOnRunway(f: Flight): boolean {
    if (!f.track.onGround) return false;
    return (
      Math.abs(f.track.x) <= RUNWAY_HALF_WIDTH_NM && Math.abs(f.track.y) <= RUNWAY_HALF_LENGTH_NM + 0.05
    );
  }

  updateOccupancy() {
    // Only the main runway has real geometry in this simulator.
    const main = this.status.get('18/36');
    if (!main) return;
    const now = this.store
      .all()
      .filter((f) => RunwayService.isOnRunway(f))
      .map((f) => f.id)
      .sort();
    const changed = now.join() !== main.occupiedBy.join();
    main.occupiedBy = now;
    if (changed) this.bus.emit('runway.changed', main);
  }
}
