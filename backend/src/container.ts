// Builds every module and wires them to one event bus.
// The order matters: listeners on "sim.tick" run in construction order
// (weather -> runway occupancy -> plan correlation -> handoff -> alerts -> stats -> recorder).

import type { Snapshot } from '../../shared/apiTypes';
import { AlertEngine } from './alerts/alertEngine';
import { ClearanceService } from './clearances/clearanceService';
import { RadioLog } from './clearances/radioLog';
import { EventBus } from './core/bus';
import { badRequest } from './core/errors';
import { nowIso } from './core/ids';
import { MemoryRepository } from './database/memoryRepository';
import { Recorder } from './database/recorder';
import type { Repository } from './database/repository';
import { Statistics } from './database/statistics';
import { FlightPlanService } from './flights/flightPlans';
import { FlightStore } from './flights/flightStore';
import { HandoffService } from './flights/handoff';
import { recommendRunway } from './runway/activeRunway';
import { RunwayService } from './runway/runwayService';
import { SimulationEngine } from './simulation/engine';
import { AiAssist } from './simulation/aiAssist';
import { ScenarioService } from './simulation/scenarios';
import { WeatherService } from './simulation/weather';

export interface ZagrosOptions {
  repo?: Repository;
  loadDefaultTraffic?: boolean;
}

export function createZagros(opts: ZagrosOptions = {}) {
  const bus = new EventBus();
  const repo = opts.repo ?? new MemoryRepository();
  const store = new FlightStore(bus);
  const weather = new WeatherService(bus);

  let activeOverride: string | null = null;
  const activeRunway = () => activeOverride ?? recommendRunway(weather.wind).runway;

  const runways = new RunwayService(store, bus);
  const engine = new SimulationEngine(bus, store, { activeRunway });
  const plans = new FlightPlanService(store, bus);
  const handoff = new HandoffService(store, bus);
  const alerts = new AlertEngine(bus, store, runways, weather, activeRunway);
  const radio = new RadioLog(bus);
  const clearances = new ClearanceService(bus, store, runways, weather, radio, engine, activeRunway);
  const aiAssist = new AiAssist(bus, store, engine, clearances, handoff, activeRunway);
  const scenarios = new ScenarioService(bus, store, engine, weather, runways, activeRunway);
  const stats = new Statistics(bus, store);
  const recorder = new Recorder(bus, store, repo);

  if (opts.loadDefaultTraffic !== false) scenarios.loadDefaultTraffic();

  const setActiveRunway = (end: string | null) => {
    if (end !== null) {
      const e = runways.endInfo(end);
      if (runways.runwayOf(e.id).closed) throw badRequest(`Runway ${e.id} is closed`);
      activeOverride = e.id;
    } else {
      activeOverride = null;
    }
  };

  const snapshot = (): Snapshot => ({
    sim: { ...engine.status },
    // Emergencies first so the HMI can prioritise them (FR-11).
    flights: store.all().sort((a, b) => Number(!!b.emergency) - Number(!!a.emergency)),
    alerts: alerts.list(),
    runways: runways.list(),
    weather: weather.cells,
    wind: weather.wind,
    recommendedRunway: { ...recommendRunway(weather.wind), runway: activeRunway() },
    time: nowIso(),
  });

  return {
    bus,
    repo,
    store,
    weather,
    runways,
    engine,
    plans,
    handoff,
    alerts,
    radio,
    clearances,
    aiAssist,
    scenarios,
    stats,
    recorder,
    activeRunway,
    setActiveRunway,
    snapshot,
  };
}

export type Zagros = ReturnType<typeof createZagros>;
