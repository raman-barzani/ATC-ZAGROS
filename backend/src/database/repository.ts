// Storage interface. Two implementations:
//   - MemoryRepository: zero setup, used for development and tests
//   - PostgresRepository: PostgreSQL + PostGIS (Supabase), used when DATABASE_URL is set

import type { Alert, AuditEvent, Clearance, Flight, RadioLogEntry } from '../../../shared/apiTypes';

export interface TrackSample {
  id: string;
  callsign: string;
  squawk: string;
  state: string;
  x: number;
  y: number;
  lat: number;
  lon: number;
  altitudeFt: number;
  groundSpeedKt: number;
  headingDeg: number;
}

export interface TrackFrame {
  time: string; // ISO UTC
  tracks: TrackSample[];
}

export interface ReplayResult {
  from: string;
  to: string;
  frames: TrackFrame[];
  events: AuditEvent[];
  radio: RadioLogEntry[];
}

export interface Repository {
  readonly kind: 'memory' | 'postgres';
  init(): Promise<void>;
  close(): Promise<void>;
  saveFlight(f: Flight): Promise<void>;
  saveTrackFrame(frame: TrackFrame): Promise<void>;
  saveClearance(c: Clearance): Promise<void>;
  saveAlert(a: Alert): Promise<void>;
  saveRadio(r: RadioLogEntry): Promise<void>;
  saveAudit(e: AuditEvent): Promise<void>;
  queryAudit(from: string, to: string, limit: number): Promise<AuditEvent[]>;
  replay(from: string, to: string): Promise<ReplayResult>;
}

export const MAX_REPLAY_MS = 30 * 60 * 1000; // FR-14: any 30-minute window
