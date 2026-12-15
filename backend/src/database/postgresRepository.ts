// PostgreSQL + PostGIS storage (works with Supabase). Run schema.sql first,
// or let init() apply it automatically.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Pool } from 'pg';
import type { Alert, AuditEvent, Clearance, Flight, RadioLogEntry } from '../../../shared/apiTypes';
import type { ReplayResult, Repository, TrackFrame, TrackSample } from './repository';

export class PostgresRepository implements Repository {
  readonly kind = 'postgres' as const;
  private pool: Pool;

  constructor(connectionString: string, private applySchema = true) {
    this.pool = new Pool({
      connectionString,
      max: 10,
      ssl: connectionString.includes('supabase') ? { rejectUnauthorized: false } : undefined,
    });
  }

  async init() {
    await this.pool.query('select 1');
    if (this.applySchema) {
      const sql = readFileSync(join(__dirname, 'schema.sql'), 'utf8');
      await this.pool.query(sql);
    }
  }

  async close() {
    await this.pool.end();
  }

  async saveFlight(f: Flight) {
    await this.pool.query(
      `insert into flight (id, callsign, squawk, kind, state, aircraft_type, origin, destination, runway, position, created_at, updated_at)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11, now())
       on conflict (id) do update set callsign = excluded.callsign, squawk = excluded.squawk, state = excluded.state,
         aircraft_type = excluded.aircraft_type, origin = excluded.origin, destination = excluded.destination,
         runway = excluded.runway, position = excluded.position, updated_at = now()`,
      [f.id, f.callsign, f.squawk, f.kind, f.state, f.plan?.aircraftType ?? null, f.plan?.origin ?? null,
        f.plan?.destination ?? null, f.runway, f.position, f.createdAt],
    );
  }

  async saveTrackFrame(frame: TrackFrame) {
    if (!frame.tracks.length) return;
    const col = <K extends keyof TrackSample>(k: K) => frame.tracks.map((t) => t[k]);
    await this.pool.query(
      `insert into track_point (flight_id, callsign, squawk, state, recorded_at, position, x_nm, y_nm, altitude_ft, ground_speed_kt, heading_deg)
       select f, c, s, st, $5::timestamptz,
              ST_SetSRID(ST_MakePoint(lon, lat), 4326)::geography, x, y, a, g, h
       from unnest($1::text[], $2::text[], $3::text[], $4::text[], $6::float8[], $7::float8[],
                   $8::float8[], $9::float8[], $10::int[], $11::int[], $12::int[])
            as t(f, c, s, st, lon, lat, x, y, a, g, h)`,
      [col('id'), col('callsign'), col('squawk'), col('state'), frame.time, col('lon'), col('lat'),
        col('x'), col('y'), col('altitudeFt').map(Math.round), col('groundSpeedKt').map(Math.round),
        col('headingDeg').map(Math.round)],
    );
  }

  async saveClearance(c: Clearance) {
    await this.pool.query(
      `insert into clearance (id, flight_id, callsign, type, value, runway, frequency, controller_id, role, issued_at, phraseology, readback)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) on conflict (id) do nothing`,
      [c.id, c.flightId, c.callsign, c.type, c.value ?? null, c.runway ?? null, c.frequency ?? null,
        c.controllerId, c.role, c.issuedAt, c.phraseology, c.readback],
    );
  }

  async saveAlert(a: Alert) {
    await this.pool.query(
      `insert into alert (id, key, type, severity, flight_ids, callsigns, message, status, confirmed, acknowledged_by, raised_at, updated_at, data)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
       on conflict (id) do update set severity = excluded.severity, message = excluded.message, status = excluded.status,
         confirmed = excluded.confirmed, acknowledged_by = excluded.acknowledged_by, updated_at = excluded.updated_at, data = excluded.data`,
      [a.id, a.key, a.type, a.severity, a.flightIds, a.callsigns, a.message, a.status, a.confirmed,
        a.acknowledgedBy, a.raisedAt, a.updatedAt, a.data ?? null],
    );
  }

  async saveRadio(r: RadioLogEntry) {
    await this.pool.query(
      `insert into radio_log (id, time, frequency, speaker, controller_id, callsign, text) values ($1,$2,$3,$4,$5,$6,$7)`,
      [r.id, r.time, r.frequency, r.speaker, r.controllerId, r.callsign, r.text],
    );
  }

  async saveAudit(e: AuditEvent) {
    await this.pool.query(
      `insert into audit_event (id, time, actor, action, entity, entity_id, before_state, after_state)
       values ($1,$2,$3,$4,$5,$6,$7,$8)`,
      [e.id, e.time, e.actor, e.action, e.entity, e.entityId, JSON.stringify(e.before ?? null), JSON.stringify(e.after ?? null)],
    );
  }

  async queryAudit(from: string, to: string, limit: number): Promise<AuditEvent[]> {
    const { rows } = await this.pool.query(
      `select id, time, actor, action, entity, entity_id, before_state, after_state
       from audit_event where time between $1 and $2 order by time desc limit $3`,
      [from, to, limit],
    );
    return rows.map(toAudit).reverse();
  }

  async replay(from: string, to: string): Promise<ReplayResult> {
    const [tracks, events, radio] = await Promise.all([
      this.pool.query(
        `select flight_id, callsign, squawk, state, recorded_at, x_nm, y_nm,
                ST_Y(position::geometry) as lat, ST_X(position::geometry) as lon,
                altitude_ft, ground_speed_kt, heading_deg
         from track_point where recorded_at between $1 and $2 order by recorded_at`,
        [from, to],
      ),
      this.pool.query(
        `select id, time, actor, action, entity, entity_id, before_state, after_state
         from audit_event where time between $1 and $2 order by time`,
        [from, to],
      ),
      this.pool.query(
        `select id, time, frequency, speaker, controller_id, callsign, text from radio_log
         where time between $1 and $2 order by time`,
        [from, to],
      ),
    ]);

    const frames = new Map<string, TrackFrame>();
    for (const r of tracks.rows) {
      const time = new Date(r.recorded_at).toISOString();
      if (!frames.has(time)) frames.set(time, { time, tracks: [] });
      frames.get(time)!.tracks.push({
        id: r.flight_id,
        callsign: r.callsign,
        squawk: r.squawk,
        state: r.state,
        x: Number(r.x_nm),
        y: Number(r.y_nm),
        lat: Number(r.lat),
        lon: Number(r.lon),
        altitudeFt: r.altitude_ft,
        groundSpeedKt: r.ground_speed_kt,
        headingDeg: r.heading_deg,
      });
    }
    return {
      from,
      to,
      frames: [...frames.values()],
      events: events.rows.map(toAudit),
      radio: radio.rows.map((r) => ({
        id: r.id,
        time: new Date(r.time).toISOString(),
        frequency: r.frequency,
        speaker: r.speaker,
        controllerId: r.controller_id,
        callsign: r.callsign,
        text: r.text,
      })),
    };
  }
}

function toAudit(r: Record<string, unknown>): AuditEvent {
  return {
    id: String(r.id),
    time: new Date(r.time as string).toISOString(),
    actor: String(r.actor),
    action: String(r.action),
    entity: String(r.entity),
    entityId: String(r.entity_id),
    before: r.before_state,
    after: r.after_state,
  };
}
