// Listens to the event bus and writes everything to storage (FR-14, NFR-08).
// Storage failures are logged but never stop the simulation.

import type { EventBus } from '../core/bus';
import { newId, nowIso } from '../core/ids';
import type { FlightStore } from '../flights/flightStore';
import type { Repository } from './repository';

export class Recorder {
  failures = 0;

  constructor(
    bus: EventBus,
    private store: FlightStore,
    private repo: Repository,
  ) {
    bus.on('sim.tick', () => this.recordTracks());
    bus.on('flight.created', (f) => this.safe(this.repo.saveFlight(f)));
    bus.on('flight.stateChanged', ({ flight, from, to }) => {
      this.safe(this.repo.saveFlight(flight));
      this.safe(
        this.repo.saveAudit({
          id: newId('aud'),
          time: nowIso(),
          actor: 'SYSTEM',
          action: 'flight.state',
          entity: 'flight',
          entityId: flight.id,
          before: { state: from },
          after: { state: to, callsign: flight.callsign },
        }),
      );
    });
    bus.on('clearance.issued', (c) => this.safe(this.repo.saveClearance(c)));
    bus.on('alert.raised', (a) => this.safe(this.repo.saveAlert(a)));
    bus.on('alert.updated', (a) => this.safe(this.repo.saveAlert(a)));
    bus.on('alert.cleared', (a) => this.safe(this.repo.saveAlert(a)));
    bus.on('radio.message', (r) => this.safe(this.repo.saveRadio(r)));
    bus.on('audit', (e) => this.safe(this.repo.saveAudit(e)));
  }

  private recordTracks() {
    const time = nowIso();
    const tracks = this.store.all().map((f) => ({
      id: f.id,
      callsign: f.callsign,
      squawk: f.squawk,
      state: f.state,
      x: round(f.track.x, 4),
      y: round(f.track.y, 4),
      lat: f.track.lat,
      lon: f.track.lon,
      altitudeFt: Math.round(f.track.altitudeFt),
      groundSpeedKt: Math.round(f.track.groundSpeedKt),
      headingDeg: Math.round(f.track.headingDeg),
    }));
    this.safe(this.repo.saveTrackFrame({ time, tracks }));
  }

  private safe(p: Promise<void>) {
    p.catch((err) => {
      this.failures += 1;
      if (this.failures % 50 === 1) console.error('[db] write failed', err);
    });
  }
}

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;
