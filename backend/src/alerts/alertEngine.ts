// Runs all safety nets once per tick and keeps the list of live alerts.
// NFR-03: if a detector crashes, its last alerts stay on screen marked
// "unconfirmed" and a SYSTEM alert is raised. Nothing is silently hidden.

import type { Alert } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import { notFound } from '../core/errors';
import { newId, nowIso } from '../core/ids';
import type { FlightStore } from '../flights/flightStore';
import type { RunwayService } from '../runway/runwayService';
import type { WeatherService } from '../simulation/weather';
import { detectMsaw } from './msaw';
import { detectEmergency, detectGoAroundRisk, detectWeather } from './otherDetectors';
import { detectRimcas } from './rimcas';
import { detectStca } from './stca';
import type { AlertCandidate, Detector, SafetyContext } from './types';

const DETECTORS: Record<string, Detector> = {
  STCA: detectStca,
  MSAW: detectMsaw,
  RIMCAS: detectRimcas,
  WEATHER: detectWeather,
  GO_AROUND: detectGoAroundRisk,
  EMERGENCY: detectEmergency,
};

const SEVERITY_RANK = { alert: 0, warning: 1, info: 2 } as const;

export class AlertEngine {
  private active = new Map<string, Alert>(); // key -> alert
  private history: Alert[] = [];

  constructor(
    private bus: EventBus,
    private store: FlightStore,
    private runways: RunwayService,
    private weather: WeatherService,
    private activeRunway: () => string,
    private detectors: Record<string, Detector> = DETECTORS,
  ) {
    bus.on('sim.tick', () => this.evaluate());
  }

  evaluate(): Alert[] {
    const ctx: SafetyContext = {
      flights: this.store.all(),
      runways: this.runways.list(),
      weather: this.weather.cells,
      activeRunway: this.activeRunway(),
    };
    const seen = new Set<string>();
    const failedTypes = new Set<string>();

    for (const [name, detect] of Object.entries(this.detectors)) {
      let candidates: AlertCandidate[];
      try {
        candidates = detect(ctx);
      } catch (err) {
        console.error(`[alerts] ${name} detector failed`, err);
        failedTypes.add(name);
        continue;
      }
      for (const c of candidates) {
        seen.add(c.key);
        this.upsert(c);
      }
    }

    // Degrade instead of hiding (NFR-03).
    for (const name of failedTypes) {
      const sysKey = `SYSTEM:${name}`;
      seen.add(sysKey);
      this.upsert({
        key: sysKey,
        type: 'SYSTEM',
        severity: 'warning',
        flightIds: [],
        callsigns: [],
        message: `${name} safety net degraded: alerts shown are unconfirmed`,
      });
      for (const a of this.active.values()) {
        if (a.key.startsWith(`${name}:`) || (name === 'STCA' && a.type === 'STCA_PREDICTED')) {
          seen.add(a.key);
          if (a.confirmed) {
            a.confirmed = false;
            a.updatedAt = nowIso();
            this.bus.emit('alert.updated', a);
          }
        }
      }
    }

    // Clear alerts whose condition has gone away.
    for (const [key, a] of this.active) {
      if (seen.has(key)) continue;
      a.status = 'cleared';
      a.updatedAt = nowIso();
      this.active.delete(key);
      this.bus.emit('alert.cleared', a);
    }
    return this.list();
  }

  private upsert(c: AlertCandidate) {
    const existing = this.active.get(c.key);
    const now = nowIso();
    if (!existing) {
      const alert: Alert = {
        id: newId('alr'),
        key: c.key,
        type: c.type,
        severity: c.severity,
        flightIds: c.flightIds,
        callsigns: c.callsigns,
        message: c.message,
        data: c.data,
        raisedAt: now,
        updatedAt: now,
        status: 'active',
        confirmed: true,
        acknowledgedBy: null,
      };
      this.active.set(c.key, alert);
      this.history.push(alert);
      if (this.history.length > 2000) this.history.shift();
      this.bus.emit('alert.raised', alert);
      return;
    }
    const escalated = existing.severity !== c.severity;
    existing.message = c.message;
    existing.data = c.data;
    existing.severity = c.severity;
    existing.confirmed = true;
    existing.updatedAt = now;
    if (escalated) {
      existing.acknowledgedBy = null; // a new severity needs a new acknowledgement
      this.bus.emit('alert.updated', existing);
    }
  }

  /** Active alerts, most severe and emergencies first. */
  list(): Alert[] {
    return [...this.active.values()].sort(
      (a, b) =>
        SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity] ||
        Number(b.type === 'EMERGENCY') - Number(a.type === 'EMERGENCY') ||
        a.raisedAt.localeCompare(b.raisedAt),
    );
  }

  recent(limit = 100): Alert[] {
    return this.history.slice(-limit).reverse();
  }

  acknowledge(id: string, controllerId: string): Alert {
    const a = [...this.active.values()].find((x) => x.id === id);
    if (!a) throw notFound(`Alert ${id} is not active`);
    a.acknowledgedBy = controllerId;
    a.updatedAt = nowIso();
    this.bus.emit('alert.updated', a);
    this.bus.emit('audit', {
      id: newId('aud'),
      time: a.updatedAt,
      actor: controllerId,
      action: 'alert.acknowledge',
      entity: 'alert',
      entityId: a.id,
      before: null,
      after: { acknowledgedBy: controllerId },
    });
    return a;
  }

  reset() {
    this.active.clear();
  }
}
