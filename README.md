# ZAGROS — Erbil ATC training simulator

p2 requirements

Backend for the ZAGROS prototype (<https://atc-zagros.vercel.app/>): a
simulated terminal area around Erbil International (ORER / EBL) with
approach, tower and ground positions, safety nets, a radio log and an
audit trail.

Stack: Node.js + Express + TypeScript, Socket.IO for live updates,
PostgreSQL + PostGIS (Supabase) for storage, Vitest for tests.

## Run it

```bash
npm install            # from the repo root (installs backend + test tools)
npm run dev            # API + WebSocket on http://localhost:4000
npm test               # all tests
npm run coverage       # with the 80 % alert-engine threshold (NFR-07)
```

Frontend (controller workstation), in a second terminal:

```bash
npm run dev:frontend   # http://localhost:5173 — log in as tower / approach / ground with zagros123
```

The frontend talks to `http://localhost:4000` by default. To point it somewhere else,
copy `frontend/.env.example` to `frontend/.env` and change `VITE_API_URL`.

Try it:

```bash
# log in as tower
curl -s -X POST localhost:4000/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"tower","password":"zagros123"}'

# use the token
curl -s localhost:4000/snapshot -H "Authorization: Bearer <token>"
```

No settings file is needed: every setting has a working default, and without
`DATABASE_URL` everything is stored in memory (lost on restart).

To change a setting, create a file named `.env` in the repo root (it is in
`.gitignore`, so it is never pushed) with any of these lines:

```bash
PORT=4000
DATABASE_URL=postgresql://...   # Supabase connection string; empty = in-memory
JWT_SECRET=a-long-random-string # required when NODE_ENV=production
JWT_EXPIRES_IN=8h
MFA_REQUIRED=false
CORS_ORIGIN=http://localhost:5173
SIM_AUTOSTART=true
SEED_PASSWORD=zagros123         # password of the seeded dev accounts
```

With `DATABASE_URL` set, run `npm run db:schema -w backend` once (the server
also applies the schema at start-up).

The full endpoint list is in [docs/API.md](docs/API.md).
`frontend/src/api/client.ts` is a ready-made client for the React app.

## Folder layout

```
backend/src/
  simulation/   engine.ts (1 tick = 1 s; 1x/2x/4x/8x), kinematics.ts, weather.ts,
                scenarios.ts (FR-18), aiAssist.ts, routes.ts
  flights/      flightStore.ts, stateMachine.ts, factory.ts, flightPlans.ts (FR-16),
                sequencer.ts (FR-08), handoff.ts (FR-17), routes.ts
  clearances/   clearanceService.ts, validator.ts, permissions.ts, phraseology.ts,
                radioLog.ts (FR-13), routes.ts
  runway/       runwayService.ts (occupancy, reservations, stop bars),
                activeRunway.ts (FR-09), taxiRouting.ts (FR-22), routes.ts
  alerts/       alertEngine.ts, stca.ts (FR-05), msaw.ts (FR-06), rimcas.ts (FR-07),
                otherDetectors.ts (weather, go-around, emergency squawks), routes.ts
  database/     repository.ts, memoryRepository.ts, postgresRepository.ts, schema.sql,
                recorder.ts (audit + track history), statistics.ts (FR-19), routes.ts
  core/         bus.ts (event bus), auth.ts + totp.ts (roles, MFA), geo.ts, errors.ts, http.ts
  realtime/     socket.ts (Socket.IO gateway)
  container.ts  wires all modules together
  app.ts        Express routes
  index.ts      start-up
shared/         apiTypes.ts (backend Flight, Track, Clearance, Alert …), airport.ts (ORER data)
                types.ts belongs to the frontend team and is not touched by the backend
tests/          Vitest tests for every module + HTTP tests with supertest
```

Modules never call each other's internals for side effects. They publish and
listen on one typed event bus (`core/bus.ts`, NFR-07). It can be replaced
by Redis Streams later without changing the modules.

## How a tick works

Every simulated second `simulation/engine.ts`:

1. moves every aircraft (turns at 3°/s, climbs/descends, accelerates, follows taxi paths);
2. runs phase logic: localizer intercept → final → landing roll → runway exit,
   and stand → pushback → taxi → holding point → line-up → take-off roll → climb;
3. changes frequency automatically (approach ↔ tower ↔ ground) and logs it;
4. publishes `sim.tick`, after which runway occupancy, flight-plan correlation,
   handoff, safety nets, statistics and the recorder run in that order.

At 2×, 4× and 8× the tick simply runs more often in real time, so the physics are the same at every speed.

## Requirements covered

| Req | Where |
|---|---|
| FR-01/02 1 Hz picture, data block | `snapshot` over Socket.IO every tick; `Track` has altitude, trend, GS, type, destination, squawk |
| FR-03 clearances logged with UTC + controller | `clearances/clearanceService.ts`, `radio_log`, `audit_event` |
| FR-04 land / take-off only on a free runway | `validator.ts` + `runwayService.isFreeFor` → **409 RUNWAY_NOT_CLEAR** |
| FR-05 STCA 3 NM / 1,000 ft, 90 s prediction | `alerts/stca.ts` |
| FR-06 MSAW | `alerts/msaw.ts`, sectors in `shared/airport.ts` |
| FR-07 runway incursion < 2 s | `alerts/rimcas.ts`, checked every tick |
| FR-08 sequencing + auto holding | `flights/sequencer.ts` |
| FR-09 active runway from wind | `runway/activeRunway.ts` |
| FR-11 7700 / 7600 / 7500 | `EMERGENCY` alert, emergencies sorted first, sequenced first |
| FR-12 thunderstorms | `simulation/weather.ts`, `detectWeather` |
| FR-13 radio log | `clearances/radioLog.ts` |
| FR-14 audit + 30-min replay | `database/recorder.ts`, `GET /replay` |
| FR-15 roles | `clearances/permissions.ts`, `core/http.ts` |
| FR-16 plans matched by squawk | `flights/flightPlans.ts` |
| FR-17 handoff to Kirkuk ACC | `flights/handoff.ts` |
| FR-18 scenarios | `simulation/scenarios.ts` |
| FR-19 statistics | `database/statistics.ts` |
| FR-21–24 surface movement, taxi routing, ground sequence, stop bars | `runway/`, departure/arrival states in `engine.ts` |
| FR-25 positions + automatic frequency change | `engine.changePosition` |
| NFR-03 never hide an alert | `alertEngine.ts`: a failing detector keeps its alerts as `confirmed: false` and raises a `SYSTEM` alert |
| NFR-04 MFA, role checks, append-only audit | `core/totp.ts`, `requireAuth`, DB triggers in `schema.sql` |
| NFR-06 idempotent clearances | `Idempotency-Key` header |
| NFR-08 UTC, actor, before/after, 90 days | `audit_event` table + `zagros_purge_old()` |

## Assumptions

- **Coordinates and fixes are simplified.** Fix names (KIRKU, MOSLA, ZAGRO,
  SALAH), stand and taxiway positions, and MSAW sector altitudes are training
  values, not official AIP data. Edit them in `shared/airport.ts`.
- **DOLE787 scenario:** the brief only shows it as a starred button, so here it is a
  lost-communications (squawk 7600) arrival. Change it in `scenarios.ts` if it should do something else.
- **AI assist** issues the routine clearances (approach, landing when the
  runway is free, taxi-in, handoff) through the normal clearance service as
  controller `AI-ASSIST`. It leaves a flight alone for 2 minutes after a
  human controller speaks to it.
- **Users** are kept in memory and seeded at start-up. The `controller` table
  exists in `schema.sql` if you want to move them into the database.
- Out of scope for a school project: hot standby / 5 s failover (NFR-02) and TLS
  termination (put the API behind HTTPS, e.g. Render, Railway or Fly.io).
  Vercel suits the frontend, but it can't host a long-running simulation
  with WebSockets.
