// In-memory storage. Keeps the last 2 hours of track frames and the most
// recent audit/radio entries. Data is lost on restart: use Postgres for real runs.

import type { Alert, AuditEvent, Clearance, Flight, RadioLogEntry } from '../../../shared/apiTypes';
import type { ReplayResult, Repository, TrackFrame } from './repository';

const MAX_FRAMES = 2 * 60 * 60; // 2 hours at 1 Hz
const MAX_EVENTS = 50_000;

export class MemoryRepository implements Repository {
  readonly kind = 'memory' as const;
  flights = new Map<string, Flight>();
  frames: TrackFrame[] = [];
  clearances: Clearance[] = [];
  alerts = new Map<string, Alert>();
  radio: RadioLogEntry[] = [];
  audit: AuditEvent[] = [];

  async init() {}
  async close() {}

  async saveFlight(f: Flight) {
    this.flights.set(f.id, structuredClone(f));
  }

  async saveTrackFrame(frame: TrackFrame) {
    this.frames.push(frame);
    if (this.frames.length > MAX_FRAMES) this.frames.shift();
  }

  async saveClearance(c: Clearance) {
    push(this.clearances, c);
  }

  async saveAlert(a: Alert) {
    this.alerts.set(a.id, { ...a });
  }

  async saveRadio(r: RadioLogEntry) {
    push(this.radio, r);
  }

  async saveAudit(e: AuditEvent) {
    // Append-only: entries are never modified.
    push(this.audit, Object.freeze({ ...e }));
  }

  async queryAudit(from: string, to: string, limit: number) {
    return this.audit.filter((e) => e.time >= from && e.time <= to).slice(-limit);
  }

  async replay(from: string, to: string): Promise<ReplayResult> {
    const inRange = (t: string) => t >= from && t <= to;
    return {
      from,
      to,
      frames: this.frames.filter((f) => inRange(f.time)),
      events: this.audit.filter((e) => inRange(e.time)),
      radio: this.radio.filter((r) => inRange(r.time)),
    };
  }
}

function push<T>(arr: T[], item: T) {
  arr.push(item);
  if (arr.length > MAX_EVENTS) arr.shift();
}
