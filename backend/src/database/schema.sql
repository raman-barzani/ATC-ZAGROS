-- ZAGROS database schema: PostgreSQL 15+ with PostGIS (works on Supabase).
-- Safe to run more than once.

create extension if not exists postgis;

-- ---------- reference data ----------
create table if not exists airport (
  icao          text primary key,
  iata          text,
  name          text not null,
  elevation_ft  int  not null,
  arp           geography(Point, 4326) not null
);

create table if not exists runway (
  id            text primary key,              -- '18/36'
  airport_icao  text not null references airport(icao),
  length_m      int  not null,
  closed        boolean not null default false,
  centreline    geography(LineString, 4326)
);

create table if not exists controller (
  id            text primary key,              -- e.g. 'APP1'
  username      text unique not null,
  display_name  text not null,
  role          text not null check (role in ('approach','tower','ground','supervisor','ops_readonly','instructor','admin')),
  password_hash text not null,
  totp_secret   text,                          -- base32, null = MFA not enrolled
  active        boolean not null default true,
  created_at    timestamptz not null default now()
);

create table if not exists shift (
  id            bigserial primary key,
  controller_id text not null references controller(id),
  position      text not null check (position in ('approach','tower','ground','supervisor')),
  started_at    timestamptz not null default now(),
  ended_at      timestamptz
);

-- ---------- live / historical traffic ----------
create table if not exists flight (
  id            text primary key,
  callsign      text not null,
  squawk        text not null,
  kind          text not null check (kind in ('arrival','departure','overflight','vehicle')),
  state         text not null,
  aircraft_type text,
  origin        text,
  destination   text,
  runway        text,
  position      text,
  created_at    timestamptz not null,
  updated_at    timestamptz not null default now()
);
create index if not exists flight_callsign_idx on flight (callsign);

create table if not exists flight_plan (
  id              bigserial primary key,
  callsign        text not null,
  squawk          text not null check (squawk ~ '^[0-7]{4}$'),
  aircraft_type   text not null,
  origin          text not null,
  destination     text not null,
  requested_level int,
  route           text,
  imported_at     timestamptz not null default now(),
  imported_by     text
);
create index if not exists flight_plan_squawk_idx on flight_plan (squawk);

-- One row per aircraft per second (NFR: kept 90 days).
create table if not exists track_point (
  id              bigserial primary key,
  flight_id       text not null,
  callsign        text not null,
  squawk          text,
  state           text,
  recorded_at     timestamptz not null,
  position        geography(Point, 4326) not null,
  x_nm            double precision,
  y_nm            double precision,
  altitude_ft     int not null,
  ground_speed_kt int not null,
  heading_deg     int not null
);
create index if not exists track_point_time_idx on track_point (recorded_at);
create index if not exists track_point_flight_idx on track_point (flight_id, recorded_at);
create index if not exists track_point_geo_idx on track_point using gist (position);

create table if not exists clearance (
  id             text primary key,
  flight_id      text not null,
  callsign       text not null,
  type           text not null,
  value          int,
  runway         text,
  frequency      text,
  controller_id  text not null,
  role           text not null,
  issued_at      timestamptz not null,
  phraseology    text not null,
  readback       text not null
);
create index if not exists clearance_flight_idx on clearance (flight_id, issued_at);

create table if not exists alert (
  id               text primary key,
  key              text not null,
  type             text not null,
  severity         text not null,
  flight_ids       text[] not null default '{}',
  callsigns        text[] not null default '{}',
  message          text not null,
  status           text not null,
  confirmed        boolean not null default true,
  acknowledged_by  text,
  raised_at        timestamptz not null,
  updated_at       timestamptz not null,
  data             jsonb
);
create index if not exists alert_raised_idx on alert (raised_at);

create table if not exists weather_obs (
  id             bigserial primary key,
  observed_at    timestamptz not null default now(),
  wind_dir_deg   int,
  wind_speed_kt  int,
  gust_kt        int,
  cells          jsonb not null default '[]'
);

create table if not exists radio_log (
  id             text primary key,
  time           timestamptz not null,
  frequency      text not null,
  speaker        text not null check (speaker in ('controller','pilot','system')),
  controller_id  text,
  callsign       text,
  text           text not null
);
create index if not exists radio_log_time_idx on radio_log (time);

-- NFR-08: UTC time, actor, before/after state.
create table if not exists audit_event (
  id            text primary key,
  time          timestamptz not null,
  actor         text not null,
  action        text not null,
  entity        text not null,
  entity_id     text not null,
  before_state  jsonb,
  after_state   jsonb
);
create index if not exists audit_event_time_idx on audit_event (time);

-- ---------- NFR-04: append-only audit trail ----------
-- Rows can never be updated, and only deleted once older than 90 days (retention).
create or replace function zagros_append_only() returns trigger language plpgsql as $$
begin
  if tg_op = 'UPDATE' then
    raise exception 'table % is append-only', tg_table_name;
  end if;
  if tg_op = 'DELETE' and old.time > now() - interval '90 days' then
    raise exception 'rows in % are kept for 90 days', tg_table_name;
  end if;
  return old;
end $$;

drop trigger if exists audit_event_append_only on audit_event;
create trigger audit_event_append_only before update or delete on audit_event
  for each row execute function zagros_append_only();

drop trigger if exists radio_log_append_only on radio_log;
create trigger radio_log_append_only before update or delete on radio_log
  for each row execute function zagros_append_only();

-- Call daily (e.g. pg_cron or a GitHub Action) to apply 90-day retention.
create or replace function zagros_purge_old() returns void language sql as $$
  delete from track_point where recorded_at < now() - interval '90 days';
  delete from audit_event where time < now() - interval '90 days';
  delete from radio_log   where time < now() - interval '90 days';
$$;

-- ---------- seed reference data ----------
insert into airport (icao, iata, name, elevation_ft, arp)
values ('ORER', 'EBL', 'Erbil International', 1341, ST_SetSRID(ST_MakePoint(43.9631, 36.2375), 4326)::geography)
on conflict (icao) do nothing;

insert into runway (id, airport_icao, length_m, closed) values
  ('18/36', 'ORER', 4800, false),
  ('15/33', 'ORER', 2800, true)
on conflict (id) do nothing;
