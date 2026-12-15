// FR-18: training mode with scripted scenarios, matching the buttons in the
// prototype: MAYDAY, Runway incursion, Thunderstorm, Wind shift, Arrival wave,
// DOLE787 (here: a lost-communications / squawk 7600 arrival).

import { AIRPORT, FREQUENCIES, GLIDESLOPE_FT_PER_NM, RUNWAYS } from '../../../shared/airport';
import type { Flight } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import { badRequest } from '../core/errors';
import { newId, nowIso } from '../core/ids';
import { createArrival, createDeparture, createOverflight, createVehicle } from '../flights/factory';
import type { FlightStore } from '../flights/flightStore';
import type { RunwayService } from '../runway/runwayService';
import type { SimulationEngine } from './engine';
import type { WeatherService } from './weather';

export const SCENARIOS = [
  'DEFAULT',
  'MAYDAY',
  'RUNWAY_INCURSION',
  'THUNDERSTORM',
  'WIND_SHIFT',
  'ARRIVAL_WAVE',
  'DOLE787',
] as const;
export type ScenarioName = (typeof SCENARIOS)[number];

export class ScenarioService {
  private squawkSeq = 4101;

  constructor(
    private bus: EventBus,
    private store: FlightStore,
    private engine: SimulationEngine,
    private weather: WeatherService,
    private runways: RunwayService,
    private activeRunway: () => string,
  ) {}

  nextSquawk(): string {
    // Octal digits only (0-7), skipping the emergency codes.
    for (;;) {
      const s = (this.squawkSeq++).toString().padStart(4, '0');
      if (/^[0-7]{4}$/.test(s) && !['7500', '7600', '7700'].includes(s)) return s;
    }
  }

  run(name: string, actor: string): { scenario: string; flights: string[] } {
    const n = name.toUpperCase() as ScenarioName;
    if (!SCENARIOS.includes(n)) throw badRequest(`Unknown scenario ${name}. Try: ${SCENARIOS.join(', ')}`);
    const before = this.store.all().map((f) => f.callsign);
    const t = this.engine.status.simTimeSec;

    switch (n) {
      case 'DEFAULT':
        this.loadDefaultTraffic();
        break;
      case 'MAYDAY': {
        let f = this.store.all().find((x) => x.kind === 'arrival' && !x.track.onGround);
        if (!f) f = this.store.add(createArrival({ callsign: 'PGT1831', squawk: this.nextSquawk(), fix: 'KIRKU', altitudeFt: 11000 }, t));
        f.squawk = '7700';
        f.emergency = '7700';
        f.approachCleared = true;
        f.runway = this.activeRunway();
        f.target.speedKt = 220;
        this.pilot(f, `MAYDAY MAYDAY MAYDAY, ${f.callsign}, engine failure, request immediate landing runway ${f.runway}`);
        break;
      }
      case 'RUNWAY_INCURSION': {
        const end = this.endInfo(this.activeRunway());
        const dir = end.id === '36' ? -1 : 1; // which side of the runway the final is on
        const dist = 3.5;
        const arr = createArrival(
          {
            callsign: 'OS92',
            squawk: this.nextSquawk(),
            aircraftType: 'A320',
            origin: 'LOWW',
            x: 0,
            y: end.threshold.y + dir * dist,
            altitudeFt: Math.round(AIRPORT.elevationFt + dist * GLIDESLOPE_FT_PER_NM),
            speedKt: 150,
          },
          t,
        );
        arr.track.headingDeg = end.headingDeg % 360;
        arr.target = { headingDeg: end.headingDeg % 360, altitudeFt: arr.track.altitudeFt, speedKt: 140 };
        arr.runway = end.id;
        arr.approachCleared = true;
        arr.landingCleared = true;
        arr.state = 'Final';
        arr.position = 'tower';
        arr.frequency = FREQUENCIES.tower;
        this.store.add(arr);
        this.runways.reserve(end.id, arr.id, 'landing');
        // A follow-me car crosses the hold line and stops on the runway.
        const car = createVehicle({ callsign: 'FOLLOW-ME 3', x: 0.3, y: 0.2 }, t);
        car.path = [{ x: 0.12, y: 0.2 }, { x: 0, y: 0.2 }];
        this.store.add(car);
        break;
      }
      case 'THUNDERSTORM': {
        const end = this.endInfo(this.activeRunway());
        const dir = end.id === '36' ? -1 : 1;
        this.weather.addCell({ x: 2, y: dir * 9, radiusNm: 3, topFt: 38000, driftKt: 12, driftDeg: 270 });
        this.weather.addCell({ x: 18, y: 15, radiusNm: 4, topFt: 42000, driftKt: 10, driftDeg: 250 });
        this.system('SIGMET: embedded CB activity on final approach, tops FL380, moving west 12 kt');
        break;
      }
      case 'WIND_SHIFT': {
        const w = this.weather.wind;
        const flipped = (w.directionDeg + 180) % 360;
        this.weather.setWind({ directionDeg: flipped === 0 ? 360 : flipped, speedKt: 18, gustKt: 26 });
        this.system(`WIND SHIFT: wind now ${String(Math.round(this.weather.wind.directionDeg)).padStart(3, '0')}/18G26 kt, check active runway`);
        break;
      }
      case 'ARRIVAL_WAVE': {
        const items: Array<[string, string, string, number]> = [
          ['IAW412', 'KIRKU', 'B738', 11000],
          ['FDB215', 'KIRKU', 'B38M', 12000],
          ['QTR458', 'SALAH', 'A359', 13000],
          ['RJA812', 'MOSLA', 'A320', 12000],
          ['THY1RW', 'ZAGRO', 'A321', 15000],
          ['AEE926', 'MOSLA', 'A320', 14000],
        ];
        items.forEach(([cs, fix, type, alt], i) => {
          const f = createArrival({ callsign: cs, squawk: this.nextSquawk(), fix, aircraftType: type, altitudeFt: alt }, t);
          // Second aircraft on the same fix starts 3 NM behind -> sequencer will hold it.
          if (i === 1) f.track.y -= 3;
          this.store.add(f);
        });
        break;
      }
      case 'DOLE787': {
        const f = createArrival({ callsign: 'DOLE787', squawk: '7600', fix: 'SALAH', aircraftType: 'B788', altitudeFt: 12000, origin: 'EGLL' }, t);
        f.emergency = '7600';
        f.approachCleared = true; // NORDO: continues the approach on its own
        f.runway = this.activeRunway();
        this.store.add(f);
        this.system('DOLE787 squawking 7600 (radio failure), expected to continue approach as planned');
        break;
      }
    }

    this.engine.status.scenario = n;
    this.engine.publishStatus();
    const after = this.store.all().map((f) => f.callsign);
    this.bus.emit('audit', {
      id: newId('aud'),
      time: nowIso(),
      actor,
      action: 'scenario.run',
      entity: 'scenario',
      entityId: n,
      before,
      after,
    });
    return { scenario: n, flights: after.filter((c) => !before.includes(c)) };
  }

  /** Normal background traffic used at start-up and after a reset. */
  loadDefaultTraffic() {
    const t = this.engine.status.simTimeSec;
    const add = (f: Flight) => this.store.add(f);
    add(createArrival({ callsign: 'PGT1831', squawk: this.nextSquawk(), fix: 'KIRKU', aircraftType: 'A20N', origin: 'LTFJ', altitudeFt: 11000 }, t));
    add(createArrival({ callsign: 'A3967', squawk: this.nextSquawk(), fix: 'MOSLA', aircraftType: 'A320', origin: 'LGAV', altitudeFt: 13000 }, t));
    // Uncorrelated track: no plan until one is imported with the same squawk (FR-16).
    add(createArrival({ callsign: 'A4321', squawk: '4321', fix: 'ZAGRO', altitudeFt: 15000, correlated: false }, t));
    add(createDeparture({ callsign: 'IAW211', squawk: this.nextSquawk(), stand: 'S4', aircraftType: 'B738', destination: 'ORBI' }, t));
    add(createDeparture({ callsign: 'FDB812', squawk: this.nextSquawk(), stand: 'S7', aircraftType: 'B38M', destination: 'OMDB' }, t));
    add(createOverflight({ callsign: 'UAE9TA', squawk: this.nextSquawk(), x: -55, y: 20, headingDeg: 100, altitudeFt: 37000 }, t));
    add(createVehicle({ callsign: 'FOLLOW-ME 1', x: 0.7, y: -0.5 }, t));
  }

  reset() {
    this.store.clear();
    this.weather.clearCells();
    this.weather.setWind({ directionDeg: 340, speedKt: 8 });
    this.engine.status.scenario = null;
    this.loadDefaultTraffic();
    this.engine.publishStatus();
  }

  private endInfo(id: string) {
    for (const r of RUNWAYS) for (const e of r.ends) if (e.id === id) return e;
    return RUNWAYS[0].ends[0];
  }

  private pilot(f: Flight, text: string) {
    this.bus.emit('radio.message', { id: newId('rad'), time: nowIso(), frequency: f.frequency, speaker: 'pilot', controllerId: null, callsign: f.callsign, text });
  }

  private system(text: string) {
    this.bus.emit('radio.message', { id: newId('rad'), time: nowIso(), frequency: 'ATIS', speaker: 'system', controllerId: null, callsign: null, text });
  }
}
