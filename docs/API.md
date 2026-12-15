# ZAGROS backend API

Base URL in development: `http://localhost:4000`

Every route except `/health` and `/auth/login` needs the header
`Authorization: Bearer <token>`. Read-only users (`ops`) get **403** on any
request that is not a GET.

Errors always look like `{ "error": "CODE", "message": "human text" }`.

| Status | Meaning |
|---|---|
| 400 | Body or query is invalid |
| 401 | Not logged in, bad token, wrong password, MFA code missing |
| 403 | Your role can't do this, or the flight is on another controller's frequency |
| 404 | Flight / alert not found |
| 409 | `RUNWAY_NOT_CLEAR`: landing, line-up or take-off refused (FR-04) |
| 422 | Clearance not possible in the current state (e.g. altitude below minimum) |

## Auth and users

| Method | Path | Who | Body |
|---|---|---|---|
| POST | `/auth/login` | anyone | `{ username, password, otp? }` → `{ token, user }` |
| GET | `/auth/me` | logged in | |
| POST | `/auth/mfa/enrol` | logged in | → `{ secret, otpauthUrl }` (scan into an authenticator app) |
| GET | `/users` | admin | |
| POST | `/users` | admin | `{ id: "APP2", username, displayName, role, password }` |
| PATCH | `/users/:id` | admin | `{ role?, active?, displayName?, password? }` |
| POST | `/users/:id/mfa` | admin | enrol MFA for a user |

Seeded dev users (password = `SEED_PASSWORD`, default `zagros123`):
`approach` (APP1), `tower` (TWR1), `ground` (GND1), `supervisor` (SUP1),
`ops` (OPS1, read-only), `instructor` (INS1), `admin` (ADM1).

## Picture

| Method | Path | Notes |
|---|---|---|
| GET | `/snapshot` | Everything the HMI draws: sim status, flights, alerts, runways, weather, wind, recommended runway |
| GET | `/airport` | Static airport data: runways, taxiways, stands, fixes, frequencies, MSAW sectors |
| GET | `/flights?kind=&state=` | Emergencies listed first (FR-11) |
| GET | `/flights/:idOrCallsign` | Includes `nextStates` and recent clearances |
| GET | `/sequence` | Arrival sequence and spacing (FR-08) |

## Clearances (FR-03, FR-04)

`POST /clearances` with optional header `Idempotency-Key: <uuid>`

```json
{ "callsign": "PGT1831", "type": "LAND", "runway": "RWY36" }
```

→ `201 { clearance, duplicate: false }`, or `200 { clearance, duplicate: true }` when the key was already used.

| type | value | Who | Allowed when |
|---|---|---|---|
| HEADING | 1-360 | approach, tower | airborne |
| ALTITUDE | ft, 1000-45000 | approach, tower | airborne, not below the sector minimum |
| SPEED | kt, 130-350 | approach, tower | airborne |
| APPROACH | runway | approach | arrival Inbound / Vectored / Holding / GoAround |
| LAND | runway | tower | on final; **runway must be free** |
| GOAROUND | | approach, tower | on final |
| HOLD / RESUME | | approach | Inbound or Vectored / Holding |
| IFR | initial altitude (default 12000) | ground | departure Boarding |
| PUSHBACK | | ground | after IFR clearance |
| TAXI | runway (departures) | ground | departure EngineStart, or arrival Vacated |
| LINEUP | runway | tower | at the holding point; runway free; turns the stop bar green (FR-24) |
| TAKEOFF | runway | tower | holding point or lined up; **runway free** |
| CONTACT | frequency | all | e.g. `"128.800"` |

Supervisors can issue all of them. Controllers can only talk to flights on
their own position (approach / tower / ground), except emergencies.

| Method | Path | Notes |
|---|---|---|
| GET | `/clearances?flightId=&limit=` | |
| GET | `/radio?callsign=&frequency=&limit=` | Radio log: instruction + readback + automatic frequency changes (FR-13, FR-25) |

## Flights, plans and handoff

| Method | Path | Who | Notes |
|---|---|---|---|
| POST | `/flights` | instructor, supervisor | `{ kind: "arrival", callsign, fix?, altitudeFt? }` / `departure` / `overflight` / `vehicle` |
| DELETE | `/flights/:id` | instructor, supervisor | |
| POST | `/flights/:id/squawk` | instructor, supervisor | `{ squawk: "7700" }` |
| POST | `/flights/:id/handoff` | approach, supervisor | Kirkuk ACC accepts/rejects after ~5 s (FR-17) |
| GET | `/flight-plans` | all | |
| POST | `/flight-plans` | supervisor, approach, instructor | one plan or an array; matched to tracks by squawk (FR-16) |

## Runways

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/runways` | all | occupancy, reservation, stop bars |
| GET | `/runways/recommendation` | all | head/cross/tail wind per runway end (FR-09) |
| PUT | `/runways/active` | supervisor, tower | `{ runway: "18" }` or `{ runway: null }` to follow the wind |
| POST | `/runways/18-36/close` · `/open` | supervisor | note `-` instead of `/` |
| GET | `/taxi-route/:flightId` | all | preview of the automatic route (FR-22) |

## Alerts

| Method | Path | Who |
|---|---|---|
| GET | `/alerts` | all — active alerts, most severe first |
| GET | `/alerts/history?limit=` | all |
| POST | `/alerts/:id/ack` | controllers, supervisor |

Alert types: `STCA`, `STCA_PREDICTED`, `MSAW`, `RIMCAS`, `WEATHER`, `GO_AROUND`,
`EMERGENCY`, `SYSTEM`. `confirmed: false` means the safety net that made it
failed and the alert is "visible but unconfirmed" (NFR-03).

## Simulation and training (instructor, supervisor)

| Method | Path | Body |
|---|---|---|
| GET | `/sim` | |
| POST | `/sim/start` · `/sim/pause` · `/sim/reset` | |
| POST | `/sim/speed` | `{ speed: 1 \| 2 \| 4 \| 8 }` |
| POST | `/sim/ai-assist` | `{ on: true }` |
| GET | `/sim/scenarios` | |
| POST | `/sim/scenarios/:name` | `MAYDAY`, `RUNWAY_INCURSION`, `THUNDERSTORM`, `WIND_SHIFT`, `ARRIVAL_WAVE`, `DOLE787`, `DEFAULT` |
| GET | `/weather` | |
| PUT | `/weather/wind` | `{ directionDeg, speedKt, gustKt? }` |
| POST / DELETE | `/weather/cells` | `{ x, y, radiusNm, topFt, driftKt?, driftDeg? }` |

## Audit, replay, statistics

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/audit?from=&to=&limit=` | supervisor, admin | UTC time, actor, before/after (NFR-08) |
| GET | `/replay?from=&to=` | supervisor, instructor | max 30 minutes; track frames each second + events + radio (FR-14) |
| GET | `/stats` | all | movements, go-arounds, holding time, separation losses (FR-19) |

## WebSocket (Socket.IO)

```js
const socket = io('http://localhost:4000', { auth: { token } });
socket.on('snapshot', (s) => {/* every simulated second */});
```

Events: `snapshot`, `clearance.issued`, `alert.raised`, `alert.updated`,
`alert.cleared`, `radio.message`, `runway.changed`, `weather.changed`,
`flight.created`, `flight.removed`, `flight.stateChanged`, `sim.status`.
Send `snapshot:request` to get one immediately.

## Coordinates

`track.x` / `track.y` are nautical miles east / north of the Erbil airport
reference point. `track.lat` / `track.lon` are also provided. Runway 18/36 lies
along x = 0 from y = -1.3 (threshold 36) to y = +1.3 (threshold 18).
