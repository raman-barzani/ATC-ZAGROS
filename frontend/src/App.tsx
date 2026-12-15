// The controller workstation: connects the UI components to the backend.
//
//   AirportMap   <- the whole snapshot (live over Socket.IO, 1 Hz), with the
//                   QuickCommands card beside the selected aircraft -> POST /clearances
//   RadarScope   <- snapshot.flights, snapshot.alerts   (classic scope view)
//   FlightStrips <- snapshot.flights
//   AlertPanel   <- snapshot.alerts                     -> POST /alerts/:id/ack
//   RadioLog     <- GET /radio + radio.message events
//   CommandPanel -> POST /clearances (heading, altitude, speed, land, take-off, go-around)
//   GroundActions-> POST /clearances (approach, hold, IFR, pushback, taxi, line-up)
//
// One selected callsign is shared by all panels, so clicking a flight anywhere
// selects it everywhere.

import { useEffect, useMemo, useRef, useState } from 'react';
import { RadarScope } from './components/RadarScope';
import { AirportMap } from './components/AirportMap/AirportMap';
import { QuickCommands } from './components/QuickCommands/QuickCommands';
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
  const [view, setView] = useState<'map' | 'scope'>('map');
  const [toasts, setToasts] = useState<Array<{ id: number; text: string; sub: string }>>([]);
  const seen = useRef<Set<string> | null>(null);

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

  // "Entering your zone" toast for VIP traffic (the DOLE787 scenario).
  useEffect(() => {
    if (!flights.length) return;
    const names = new Set(flights.map((f) => f.callsign));
    if (seen.current) {
      for (const f of flights) {
        if (seen.current.has(f.callsign) || !f.callsign.startsWith('DOLE')) continue;
        const id = Date.now() + Math.random();
        const type = f.plan?.aircraftType === 'B788' ? 'Boeing 787 Dreamliner' : f.plan?.aircraftType ?? '';
        setToasts((t) => [{ id, text: `★ ${f.callsign} is entering your zone`, sub: `${type} · ${f.plan?.origin ?? ''} → Erbil · squawk ${f.squawk}` }, ...t].slice(0, 3));
        setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 9000);
      }
    }
    seen.current = names;
  }, [flights]);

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
          {view === 'map' ? (
            <AirportMap
              snapshot={z.snapshot}
              selected={selected}
              onSelect={setSelected}
              theme={theme}
              card={
                selectedFlight && (
                  <QuickCommands
                    flight={selectedFlight}
                    role={role}
                    activeRunway={activeRunway}
                    onSend={z.send}
                    onClose={() => setSelected(null)}
                  />
                )
              }
            >
              <div className="seg">
                <button onClick={() => setView('scope')}>Radar scope</button>
                <button onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}>{theme === 'night' ? '☀ Day' : '☾ Night'}</button>
              </div>
            </AirportMap>
          ) : (
            <>
              <RadarScope
                tracks={tracks}
                airport={scopeAirport(z.snapshot)}
                alerts={scopeAlerts}
                selectedCallsign={selected}
                onSelect={setSelected}
                theme={theme}
              />
              <div className="map-tools">
                <div className="seg">
                  <button onClick={() => setView('map')}>Map view</button>
                  <button onClick={() => setTheme(theme === 'night' ? 'day' : 'night')}>{theme === 'night' ? '☀ Day' : '☾ Night'}</button>
                </div>
              </div>
            </>
          )}
          <div className="toasts">
            {toasts.map((t) => (
              <div key={t.id} className="toast vip">{t.text}<small>{t.sub}</small></div>
            ))}
          </div>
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
