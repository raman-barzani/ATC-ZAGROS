// Issues clearances: validate -> apply to the flight -> radio log -> event.
// NFR-06: idempotent. The same Idempotency-Key always returns the first
// result and never creates a duplicate clearance.

import { FREQUENCIES, STANDS } from '../../../shared/airport';
import type { Clearance, ClearanceRequest, Flight, Position, Role } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import { newId, nowIso } from '../core/ids';
import type { FlightStore } from '../flights/flightStore';
import type { RunwayService } from '../runway/runwayService';
import { arrivalRoute, departureRoute, freeStand } from '../runway/taxiRouting';
import type { SimulationEngine } from '../simulation/engine';
import type { WeatherService } from '../simulation/weather';
import { buildPhraseology } from './phraseology';
import type { RadioLog } from './radioLog';
import { validateClearance, type RunwayCheck } from './validator';

export interface Actor {
  controllerId: string;
  role: Role;
}

const IDEMPOTENCY_TTL_MS = 10 * 60 * 1000;
const DEFAULT_INITIAL_ALT = 12000;

export class ClearanceService {
  private issued: Clearance[] = [];
  private idempotency = new Map<string, { at: number; clearance: Clearance }>();

  constructor(
    private bus: EventBus,
    private store: FlightStore,
    private runways: RunwayService,
    private weather: WeatherService,
    private radio: RadioLog,
    private engine: SimulationEngine,
    private activeRunway: () => string,
  ) {}

  issue(req: ClearanceRequest, actor: Actor): { clearance: Clearance; duplicate: boolean } {
    this.expireKeys();
    if (req.idempotencyKey) {
      const hit = this.idempotency.get(req.idempotencyKey);
      if (hit) return { clearance: hit.clearance, duplicate: true };
    }

    const flight = this.store.require(req);
    const before = snapshotOf(flight);
    const { runway } = validateClearance(req, flight, actor.role, this.runwayCheck(), this.activeRunway());

    const ctx = this.apply(req, flight, runway);

    const partial = { type: req.type, value: req.value, runway, frequency: req.frequency };
    const words = buildPhraseology(partial, flight, { wind: this.weather.wind, ...ctx });

    const clearance: Clearance = {
      id: newId('clr'),
      flightId: flight.id,
      callsign: flight.callsign,
      type: req.type,
      value: req.value,
      runway,
      frequency: req.frequency,
      controllerId: actor.controllerId,
      role: actor.role,
      issuedAt: nowIso(),
      phraseology: words.instruction,
      readback: words.readback,
    };

    // Radio log: the instruction, then the readback (FR-13).
    const freq = ctx.radioFrequency ?? flight.frequency;
    this.radio.say({ frequency: freq, speaker: 'controller', controllerId: actor.controllerId, callsign: flight.callsign, text: words.instruction });
    this.radio.say({ frequency: freq, speaker: 'pilot', controllerId: null, callsign: flight.callsign, text: words.readback });

    this.issued.push(clearance);
    if (this.issued.length > 5000) this.issued.shift();
    if (req.idempotencyKey) this.idempotency.set(req.idempotencyKey, { at: Date.now(), clearance });

    this.store.touch(flight);
    this.bus.emit('clearance.issued', clearance);
    this.bus.emit('audit', {
      id: newId('aud'),
      time: clearance.issuedAt,
      actor: actor.controllerId,
      action: `clearance.${req.type.toLowerCase()}`,
      entity: 'flight',
      entityId: flight.id,
      before,
      after: snapshotOf(flight),
    });
    return { clearance, duplicate: false };
  }

  list(flightId?: string, limit = 200): Clearance[] {
    const list = flightId ? this.issued.filter((c) => c.flightId === flightId) : this.issued;
    return list.slice(-limit);
  }

  /** Change the flight so the simulator carries out the instruction. */
  private apply(req: ClearanceRequest, f: Flight, runway?: string): { taxiRoute?: string[]; destination?: string; radioFrequency?: string } {
    const t = this.engine.status.simTimeSec;
    switch (req.type) {
      case 'HEADING':
        f.target.headingDeg = req.value!;
        f.approachCleared = false;
        if (['Inbound', 'GoAround', 'Holding'].includes(f.state)) this.store.setState(f, 'Vectored', t);
        if (f.state === 'Final') this.store.setState(f, 'Vectored', t);
        f.landingCleared = false;
        break;
      case 'ALTITUDE':
        f.target.altitudeFt = req.value!;
        break;
      case 'SPEED':
        f.target.speedKt = req.value!;
        break;
      case 'APPROACH':
        f.approachCleared = true;
        f.runway = runway ?? null;
        if (f.state === 'GoAround') this.store.setState(f, 'Vectored', t);
        break;
      case 'LAND':
        f.landingCleared = true;
        f.runway = runway ?? f.runway;
        this.runways.reserve(runway!, f.id, 'landing');
        break;
      case 'GOAROUND':
        this.engine.goAround(f, 'instructed by ATC');
        this.runways.release(f.id);
        break;
      case 'HOLD':
        f.holdingSinceSec = t;
        this.store.setState(f, 'Holding', t);
        break;
      case 'RESUME':
        f.holdingSinceSec = null;
        this.store.setState(f, 'Inbound', t);
        break;
      case 'IFR':
        f.runway = runway ?? null;
        f.target.altitudeFt = req.value ?? DEFAULT_INITIAL_ALT;
        this.store.setState(f, 'Cleared', t);
        break;
      case 'PUSHBACK': {
        // Push straight back (east) off the stand.
        f.path = [{ x: f.track.x + 0.03, y: f.track.y }];
        this.store.setState(f, 'Pushback', t);
        break;
      }
      case 'TAXI': {
        if (f.kind === 'departure') {
          const route = departureRoute(f.track, runway!);
          f.path = route.path;
          f.taxiRoute = route.names;
          f.runway = runway ?? f.runway;
          this.store.setState(f, 'Taxi', t);
          return { taxiRoute: route.names };
        }
        const stand = freeStand(this.store.all().filter((x) => x.id !== f.id));
        const route = arrivalRoute(f.track, STANDS[stand] ? stand : 'S1');
        f.path = route.path;
        f.taxiRoute = route.names;
        this.store.setState(f, 'TaxiIn', t);
        return { taxiRoute: route.names };
      }
      case 'LINEUP':
        f.lineupCleared = true;
        f.runway = runway ?? f.runway;
        if (f.holdingPoint) this.runways.setStopBar(f.holdingPoint, 'green'); // FR-24
        this.runways.reserve(runway!, f.id, 'lineup');
        break;
      case 'TAKEOFF':
        f.lineupCleared = true;
        f.takeoffCleared = true;
        f.runway = runway ?? f.runway;
        if (f.state === 'HoldingPoint' && f.holdingPoint) this.runways.setStopBar(f.holdingPoint, 'green');
        this.runways.reserve(runway!, f.id, 'takeoff');
        break;
      case 'CONTACT': {
        // The instruction goes out on the old frequency, then the flight moves.
        const old = f.frequency;
        const pos = (Object.keys(FREQUENCIES) as Position[]).find((p) => FREQUENCIES[p] === req.frequency)!;
        f.frequency = req.frequency!;
        f.position = pos;
        return { radioFrequency: old };
      }
    }
    return {};
  }

  private runwayCheck(): RunwayCheck {
    return {
      isFreeFor: (end, id) => this.runways.isFreeFor(end, id),
      isClosed: (end) => this.runways.runwayOf(end).closed,
      exists: (end) => {
        try {
          this.runways.endInfo(end);
          return true;
        } catch {
          return false;
        }
      },
    };
  }

  private expireKeys() {
    const cutoff = Date.now() - IDEMPOTENCY_TTL_MS;
    for (const [k, v] of this.idempotency) if (v.at < cutoff) this.idempotency.delete(k);
  }
}

function snapshotOf(f: Flight) {
  return {
    state: f.state,
    position: f.position,
    frequency: f.frequency,
    runway: f.runway,
    target: { ...f.target },
    landingCleared: f.landingCleared,
    takeoffCleared: f.takeoffCleared,
    lineupCleared: f.lineupCleared,
    approachCleared: f.approachCleared,
  };
}

