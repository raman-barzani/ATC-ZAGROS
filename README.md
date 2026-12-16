# ZAGROS: Erbil Terminal ATC Training Simulator

ZAGROS is a browser-based training simulator for terminal air traffic control at
**Erbil International Airport (ORER)**. Trainee Approach, Tower and Ground
controllers log in with their own role and control simulated traffic within
60 NM of Erbil:

- follow arrivals, departures and overflights on a radar scope and an airport map;
- read electronic flight strips;
- give heading, altitude, speed, landing, take-off and ground clearances;
- respond to safety-net alerts.

Every clearance is read back in a radio log and stored in an audit trail.

> Training use only. ZAGROS uses simulated traffic and is not certified for real
> air traffic control.

CSE301 Team Software Engineering Project, University of Kurdistan Hewler (UKH), team **ZAGROS**.

![Approach controller screen](docs/screenshots/approach.png)

---

## Features

| Area | What you can do | User stories |
|---|---|---|
| Radar and map | Live tracks updated every second, data blocks, range rings, terrain, Region / Terminal / Airport views, zoom and pan, night and day themes | US-01, US-02, US-04 |
| Flight strips | One strip per flight, selection linked with the scope, `LND CLR` and `NO FLIGHT PLAN` markers, emergencies on top | US-08 |
| Clearances | Heading, altitude, speed, approach, land, go-around, hold, IFR, pushback, taxi, line-up, take-off, contact; only the right role can give each one | US-05, US-06, US-07, US-16 |
| Runway safety | Land and take-off only on a free, active runway; runway reservations; stop bars; a failed save never leaves a half-given clearance | US-06, US-07, US-15 |
| Safety nets | STCA conflict alerts (3 NM / 1,000 ft, 90 s look-ahead), MSAW terrain alerts, RIMCAS runway incursion alerts, thunderstorm and emergency (7700) alerts; acknowledged alerts stay visible | US-10, US-11, US-12, US-13, US-22 |
| Runway selection | The system recommends a runway from the wind; only the Supervisor confirms a change; arrivals are re-sequenced and taxiing departures held | US-14 |
| Radio log | Controller instructions and pilot read-backs with UTC time, searchable by callsign, filtered by frequency | US-09 |
| Login and roles | Approach, Tower, Ground, Supervisor, Instructor, read-only Operations and Admin; optional two-factor login (TOTP) | US-17 |
| Training | Six scenarios (MAYDAY, runway incursion, thunderstorm, wind shift, arrival wave, lost communications), pause, 1x–8x speed, AI assist | US-20 |
| Records | Audit trail, replay, session statistics (API) | US-18, US-19, US-24 |

The full status of every user story is in the Part B report (Template A).

---

## Tech stack

| Part | Technology |
|---|---|
| Frontend | React 18, TypeScript, Vite 5, HTML Canvas |
| Backend | Node.js, Express 4, TypeScript, Socket.IO 4, zod |
| Storage | PostgreSQL + PostGIS (Supabase); in-memory when no database is set |
| Security | scrypt password hashes, signed tokens (HS256), optional TOTP two-factor login |
| Tests and CI | Vitest, supertest; GitHub Actions on every pull request |
| Hosting | Frontend on Vercel, backend on Render |

---

## Getting started

You need **Node.js 20 or newer** and npm. No database or settings file is needed
to try it.

```bash
git clone https://github.com/raman-barzani/ATC-ZAGROS.git
cd ATC-ZAGROS
npm install
```

Start the backend and the frontend in two terminals:

```bash
npm run dev            # backend: API and Socket.IO on http://localhost:4000
npm run dev:frontend   # frontend: open http://localhost:5173
```

Log in with any of these accounts. The password is `zagros123`.

| Username | Role | Can do |
|---|---|---|
| `approach` | Approach controller | Heading, altitude, speed, approach, hold for traffic on Approach frequency |
| `tower` | Tower controller | Landing, take-off, line-up, go-around |
| `ground` | Ground controller | IFR clearance, pushback, taxi |
| `supervisor` | Shift supervisor | Every clearance, confirms runway changes, runs scenarios |
| `instructor` | Instructor | Runs scenarios, speed and AI assist; no clearances |
| `ops` | Airport operations | Read-only view of the traffic |
| `admin` | System admin | Manages users, reads the audit trail |

Without `DATABASE_URL`, data is kept in memory and lost when the server stops.

### Run the tests

```bash
npm test               # all unit, integration and black-box tests
npm run typecheck      # backend type check
npm run typecheck -w frontend
npm run coverage       # tests with coverage
```

### Settings (optional)

Every setting has a working default. To change one, create `.env` in the repo root
(it is in `.gitignore`):

```bash
PORT=4000
DATABASE_URL=postgresql://...    # Supabase connection string; empty = in-memory
JWT_SECRET=a-long-random-string  # required when NODE_ENV=production
JWT_EXPIRES_IN=8h
MFA_REQUIRED=false
CORS_ORIGIN=http://localhost:5173
SIM_AUTOSTART=true
SEED_PASSWORD=zagros123          # password of the seeded accounts
```

With `DATABASE_URL` set, run `npm run db:schema -w backend` once (the server also
applies the schema at start-up).

The frontend calls `http://localhost:4000` by default. To use another backend, copy
`frontend/.env.example` to `frontend/.env` and change `VITE_API_URL`.

### Try the API

```bash
curl -s -X POST localhost:4000/auth/login -H 'Content-Type: application/json' \
  -d '{"username":"tower","password":"zagros123"}'

curl -s localhost:4000/snapshot -H "Authorization: Bearer <token>"
```

Every endpoint is listed in [docs/API.md](docs/API.md).

---

## Architecture

ZAGROS is a layered, event-driven modular monolith, as designed in Part A.

| Layer | Where | What it holds |
|---|---|---|
| Presentation | `frontend/src/` | React components (RadarScope, AirportMap, FlightStrips, CommandPanel, AlertPanel, RadioLog, SimBar, Login), the `useZagros` hook (REST + Socket.IO) and `adapters.ts` |
| Application | `backend/src/*/routes.ts`, `core/http.ts`, `core/auth.ts`, `clearances/clearanceService.ts`, `simulation/scenarios.ts` | HTTP routes, login and role checks, the clearance workflow, scenarios |
| Domain | `backend/src/flights/`, `simulation/`, `runway/`, `alerts/`, `clearances/validator.ts` | Flights and their state machine, the simulation engine, runway service, safety nets, validation rules |
| Persistence | `backend/src/database/` | `Repository` and `ClearanceLedger` interfaces, in-memory and PostgreSQL repositories, recorder, schema |
| Shared | `shared/` | Airport data, API types, instruction limits used by both frontend and backend |

Modules do not reach into each other's internals. They talk through one typed
event bus (`core/bus.ts`) or a small interface such as `ClearanceLedger`.

### How a clearance is given

1. **Prepare.** `ClearanceService` checks the request (role, flight state, runway
   free and active, value limits), applies it in memory and remembers the old values.
2. **Commit.** The clearance, its audit event and the flight state are saved in one
   database transaction.
3. **Publish.** Only after the save succeeds are the radio log, the events and the
   live update sent out.

If the save fails, the change is undone and the controller sees
**503 "Clearance NOT issued"**. A repeated request with the same `Idempotency-Key`
is never applied twice.

### How a simulation tick works

Every simulated second, `simulation/engine.ts` does four things in order:

1. Moves every aircraft and vehicle.
2. Runs the flight phases (approach, landing, taxi, take-off).
3. Changes frequency automatically (Approach ↔ Tower ↔ Ground).
4. Publishes `sim.tick`. After it, runway occupancy, flight-plan matching, handoff, the safety nets, statistics and the recorder run in that order.

At 2x, 4x and 8x the tick only runs more often, so the physics are the same at every speed.

---

## Project structure

```
backend/src/
  simulation/   engine, kinematics, weather, scenarios, AI assist
  flights/      flight store, state machine, flight plans, sequencer, handoff
  clearances/   clearance service, validator, permissions, phraseology, radio log, undo log
  runway/       runway service (occupancy, reservations, stop bars), runway selection and change, taxi routing
  alerts/       alert engine, STCA, MSAW, RIMCAS, weather and emergency detectors
  database/     repositories, schema.sql, recorder, statistics
  core/         event bus, auth and TOTP, geo maths, errors, HTTP helpers
  realtime/     Socket.IO gateway
  container.ts  wires the modules together
  app.ts        Express app
frontend/src/
  components/   RadarScope, AirportMap, FlightStrips, CommandPanel, QuickCommands,
                GroundActions, AlertPanel, RadioLog, SimBar, Login
  state/        useZagros.ts, adapters.ts
  utils/        shared helpers
shared/         airport.ts, apiTypes.ts, types.ts, limits.ts
tests/          Vitest tests (unit, integration and black-box)
docs/           API reference and Part A design diagrams
```

---

## Contributing

We follow the rules in [CODING_STANDARD.md](CODING_STANDARD.md): Airbnb style
for TypeScript, clean-code rules and the Git workflow.

- Never commit to `main`. Create one branch per task: `feature/…`, `fix/…`,
  `test/…`, `refactor/…` or `chore/…`.
- Open a pull request using the template. Another member reviews it with at least
  one real comment before it is merged.
- Report bugs as GitHub Issues with the bug-report template. The pull request
  that fixes a bug says `Fixes #n`.
- `npm test` and both type checks must pass. CI runs them on every pull request.

---

## Team

| Member | Scrum role | Main parts |
|---|---|---|
| Raman Abdulrahman | Scrum Master, developer | Project setup, simulation engine, scenarios, AI assist, clearance service and atomic persistence, coding standard and CI |
| Fahad Syamand | Developer (domain, database) | Core, login and roles, alert engine and safety nets, runway selection and change, database layer |
| Chya Mahmood | Product Owner, developer | Frontend–backend integration, controller screen, airport map, login screen, simulation controls |
| Lawand Chalak | Developer (UI) | Radar scope, flight strips, command panel, shared instruction limits |
| Abdulrahman Nizamadin | Developer (documentation) | Alert panel, radio log |

---

## Assumptions and limitations

- Fix names, stand and taxiway positions and minimum safe altitudes are
  simplified training values, not official AIP data. Edit them in `shared/airport.ts`.
- Users are kept in memory and created at start-up.
- Audit review, replay and statistics are available through the API only, with no screens yet.
- The runway change is confirmed through the API (`PUT /runways/active`); the
  screen has no confirm button yet.
- Kurdish labels (US-25) are not built yet.
- Hot standby and automatic failover are outside the project's scope.
