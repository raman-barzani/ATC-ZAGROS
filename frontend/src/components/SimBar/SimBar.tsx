// Top bar: clock, wind, runway in use, connection state, and (for instructors and
// supervisors) the simulation controls and training scenarios (FR-18).

import type { Snapshot } from '../../../../shared/apiTypes';

const SCENARIOS = ['MAYDAY', 'RUNWAY_INCURSION', 'THUNDERSTORM', 'WIND_SHIFT', 'ARRIVAL_WAVE', 'DOLE787'];
const SPEEDS = [1, 2, 4, 8] as const;

interface Props {
  snapshot: Snapshot | null;
  live: boolean;
  userLabel: string;
  canControl: boolean;
  onPause: () => void;
  onResume: () => void;
  onSpeed: (s: 1 | 2 | 4 | 8) => void;
  onAiAssist: (on: boolean) => void;
  onScenario: (name: string) => void;
  onLogout: () => void;
}

export function SimBar(p: Props) {
  const s = p.snapshot;
  const wind = s ? `${String(Math.round(s.wind.directionDeg)).padStart(3, '0')}/${Math.round(s.wind.speedKt)}kt` : '—';
  const time = s ? s.time.slice(11, 19) + 'Z' : '—';

  return (
    <header className="simbar">
      <div className="brand">
        <strong>ZAG<span>ROS</span></strong>
        <small>Erbil ORER · ATC training</small>
      </div>
      <span className="chip"><b>UTC</b> {time}</span>
      <span className="chip"><b>RWY</b> {s?.recommendedRunway.runway ?? '—'}</span>
      <span className="chip"><b>WIND</b> {wind}</span>
      <span className="chip"><b>TRAFFIC</b> {s?.flights.length ?? 0}</span>
      <span className={`chip ${p.live ? 'ok' : 'bad'}`}>{p.live ? '● LIVE' : '○ NO DATA'}</span>

      {p.canControl && s && (
        <span className="controls">
          {s.sim.running ? <button onClick={p.onPause}>Pause</button> : <button onClick={p.onResume}>Run</button>}
          {SPEEDS.map((x) => (
            <button key={x} className={s.sim.speed === x ? 'on' : ''} onClick={() => p.onSpeed(x)}>{x}×</button>
          ))}
          <button className={s.sim.aiAssist ? 'on' : ''} onClick={() => p.onAiAssist(!s.sim.aiAssist)}>
            AI assist {s.sim.aiAssist ? 'on' : 'off'}
          </button>
          <select id="scenario" value="" onChange={(e) => e.target.value && p.onScenario(e.target.value)}>
            <option value="">Scenario…</option>
            {SCENARIOS.map((n) => <option key={n} value={n}>{n.replace(/_/g, ' ')}</option>)}
          </select>
        </span>
      )}

      <span className="spacer" />
      <span className="muted">{p.userLabel}</span>
      <button onClick={p.onLogout}>Sign out</button>
    </header>
  );
}
