// The controller workstation: connects the UI components to the backend.
//
//   RadarScope   <- snapshot.flights, snapshot.alerts   (live over Socket.IO, 1 Hz)
//   FlightStrips <- snapshot.flights
//   AlertPanel   <- snapshot.alerts                     -> POST /alerts/:id/ack
//   RadioLog     <- GET /radio + radio.message events
//   CommandPanel -> POST /clearances (heading, altitude, speed, land, take-off, go-around)
//   GroundActions-> POST /clearances (approach, hold, IFR, pushback, taxi, line-up)
//
// One selected callsign is shared by all panels, so clicking a flight anywhere
// selects it everywhere.

import { useMemo, useState } from 'react';
import { RadarScope } from './components/RadarScope';
import { FlightStrips } from './components/FlightStrips';
import { AlertPanel } from './components/AlertPanel';
import { RadioLog } from './components/RadioLog';
import { CommandPanel } from './components/CommandPanel';
import { GroundActions } from './components/GroundActions/GroundActions';
import { SimBar } from './components/SimBar/SimBar';
import { Login } from './components/Login/Login';
import { useZagros } from './state/useZagros';
import {
  allowedCommands,
  canRunSim,
  scopeAirport,
  toCommandTarget,
  toRadarTrack,
  toScopeAlerts,
  toStrip,
} from './state/adapters';

export function App() {
  const z = useZagros();
  const [selected, setSelected] = useState<string | null>(null);
  const [theme, setTheme] = useState<'night' | 'day'>('night');

  const flights = z.snapshot?.flights ?? [];
  const alerts = z.snapshot?.alerts ?? [];
  const selectedFlight = flights.find((f) => f.callsign === selected);
  const activeRunway = z.snapshot?.recommendedRunway.runway;
  const role = z.user?.role;

  const tracks = useMemo(() => flights.map(toRadarTrack), [flights]);
  const strips = useMemo(() => flights.filter((f) => f.kind !== 'vehicle').map(toStrip), [flights]);
  const scopeAlerts = useMemo(() => toScopeAlerts(alerts), [alerts]);
  const alerted = useMemo(
    () => alerts.filter((a) => a.status === 'active').flatMap((a) => a.callsigns),
    [alerts],
  );

  if (!z.user) return <Login onLogin={z.login} error={z.error} />;

  return (
    <div className={`app theme-${theme}`}>
      <SimBar
        snapshot={z.snapshot}
        live={z.live}
        userLabel={`${z.user.name} · ${z.user.role}`}
        canControl={canRunSim(role)}
        onPause={() => z.run(z.api.pause)}
        onResume={() => z.run(z.api.resume)}
        onSpeed={(s) => z.run(() => z.api.setSpeed(s))}
        onAiAssist={(on) => z.run(() => z.api.setAiAssist(on))}
        onScenario={(n) => z.run(() => z.api.runScenario(n))}
        onLogout={z.logout}
      />
      {z.error && (
        <div className="banner" onClick={() => z.setError(null)}>
          {z.error} <span className="muted">(click to dismiss)</span>
        </div>
      )}

      <main className="grid">
        <section className="scope">
          <RadarScope
            tracks={tracks}
            airport={scopeAirport(z.snapshot)}
            alerts={scopeAlerts}
            selectedCallsign={selected}
            onSelect={setSelected}
            theme={theme}
          />
          <button className="theme-toggle" onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}>
            {theme === 'night' ? 'Day' : 'Night'}
          </button>
        </section>

        <aside className="side">
          <CommandPanel
            flight={toCommandTarget(selectedFlight)}
            activeRunway={activeRunway}
            allowedCommands={allowedCommands(role, selectedFlight)}
            disabled={role === 'ops_readonly'}
            onIssue={z.issue}
            theme={theme}
          />
          <GroundActions
            flight={selectedFlight ?? null}
            role={role}
            activeRunway={activeRunway}
            onIssue={(req) => z.run(() => z.api.clearance(req))}
          />
          <AlertPanel
            alerts={alerts}
            selectedCallsign={selected}
            onSelect={setSelected}
            onAcknowledge={(id) => z.run(() => z.api.ackAlert(id))}
            theme={theme}
          />
        </aside>

        <section className="strips">
          <FlightStrips
            flights={strips}
            selectedCallsign={selected}
            onSelect={setSelected}
            alertedCallsigns={alerted}
            theme={theme}
          />
        </section>

        <section className="radio">
          <RadioLog entries={z.radio} selectedCallsign={selected} onSelect={setSelected} theme={theme} />
        </section>
      </main>
    </div>
  );
}

export default App;
