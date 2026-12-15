// In-memory registry of every flight/vehicle on the scope.
// The database keeps the history; this store is the live picture.

import type { Flight, FlightState } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import { badRequest, notFound } from '../core/errors';
import { canTransition } from './stateMachine';

export class FlightStore {
  private flights = new Map<string, Flight>();

  constructor(private bus: EventBus) {}

  add(flight: Flight): Flight {
    this.flights.set(flight.id, flight);
    this.bus.emit('flight.created', flight);
    return flight;
  }

  get(id: string): Flight | undefined {
    return this.flights.get(id);
  }

  byCallsign(callsign: string): Flight | undefined {
    const cs = callsign.toUpperCase().replace(/\s+/g, '');
    for (const f of this.flights.values()) if (f.callsign.replace(/\s+/g, '') === cs) return f;
    return undefined;
  }

  bySquawk(squawk: string): Flight | undefined {
    for (const f of this.flights.values()) if (f.squawk === squawk) return f;
    return undefined;
  }

  /** Find by id or callsign, throwing 404 if missing. */
  require(idOrCallsign: { flightId?: string; callsign?: string }): Flight {
    const f =
      (idOrCallsign.flightId && this.get(idOrCallsign.flightId)) ||
      (idOrCallsign.callsign && this.byCallsign(idOrCallsign.callsign));
    if (!f) throw notFound(`Flight ${idOrCallsign.flightId ?? idOrCallsign.callsign} not found`);
    return f;
  }

  all(): Flight[] {
    return [...this.flights.values()];
  }

  /** Emit an update after a discrete change (clearance, state change, plan match). */
  touch(flight: Flight): void {
    this.bus.emit('flight.updated', flight);
  }

  setState(flight: Flight, to: FlightState, simTimeSec: number): void {
    const from = flight.state;
    if (from === to) return;
    if (!canTransition(flight.kind, from, to)) {
      throw badRequest(`${flight.callsign}: cannot go from ${from} to ${to}`);
    }
    flight.state = to;
    flight.stateSince = simTimeSec;
    this.bus.emit('flight.stateChanged', { flight, from, to });
    this.bus.emit('flight.updated', flight);
  }

  remove(id: string): void {
    const f = this.flights.get(id);
    if (!f) return;
    this.flights.delete(id);
    this.bus.emit('flight.removed', { id, callsign: f.callsign });
  }

  clear(): void {
    for (const id of [...this.flights.keys()]) this.remove(id);
  }
}
