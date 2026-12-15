// Demo with made-up alerts in the same shape the backend sends, so you can see the panel without the server.
// With the server running, use the real alerts from frontend/src/api/client.ts instead.
import { useState } from 'react';
import { AlertPanel } from './AlertPanel';
import { upsertAlert } from './alertLogic';
import type { Alert } from './types';

function demoAlert(id: string, type: Alert['type'], severity: Alert['severity'], callsigns: string[],
  message: string, raisedAt: string): Alert {
  return {
    id, key: `${type}:${callsigns.join(',')}`, type, severity, flightIds: [], callsigns, message,
    raisedAt, updatedAt: raisedAt, status: 'active', confirmed: true, acknowledgedBy: null,
  };
}

const ALERTS: Alert[] = [
  demoAlert('a1', 'STCA_PREDICTED', 'warning', ['THY123', 'QTR456'], '2.4 NM / 600 FT in 75 s', '2026-12-15T11:42:05Z'),
  demoAlert('a2', 'MSAW', 'alert', ['IAW301'], 'Below minimum safe altitude', '2026-12-15T11:41:30Z'),
  demoAlert('a3', 'RIMCAS', 'alert', ['DOLE787'], 'RWY 18 occupied, landing clearance active', '2026-12-15T11:40:12Z'),
  { ...demoAlert('a4', 'WEATHER', 'warning', [], 'Thunderstorm cell 12 NM north', '2026-12-15T11:35:00Z'),
    acknowledgedBy: 'APP1' },
];

export function AlertPanelDemo() {
  const [alerts, setAlerts] = useState(ALERTS);
  const [selected, setSelected] = useState<string | null>(null);
  const [showCleared, setShowCleared] = useState(false);

  // In the real app this sends POST /alerts/:id/ack and the backend answers with alert.updated.
  const acknowledge = (id: string) =>
    setAlerts((list) => list.map((a) => (a.id === id ? { ...a, acknowledgedBy: 'APP1' } : a)));

  // Adds a new red alert, the same way an alert.raised socket event would, so you can hear the beep.
  const raise = () =>
    setAlerts((list) =>
      upsertAlert(list, demoAlert(`t${list.length + 1}`, 'STCA', 'alert', ['UAE88', 'THY123'],
        'Separation lost: 2.8 NM / 700 FT', new Date().toISOString())),
    );

  // Clears the oldest active alert, like an alert.cleared socket event.
  const clearOne = () =>
    setAlerts((list) => {
      const active = list.filter((a) => a.status === 'active');
      if (active.length === 0) return list;
      return upsertAlert(list, { ...active[active.length - 1], status: 'cleared' });
    });

  return (
    <div style={{ width: 380, height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div>
        <button type="button" onClick={raise}>Raise test alert</button>
        <button type="button" onClick={clearOne}>Clear one alert</button>
        <label>
          <input type="checkbox" checked={showCleared} onChange={(e) => setShowCleared(e.target.checked)} />
          Show cleared
        </label>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <AlertPanel alerts={alerts} selectedCallsign={selected} onSelect={setSelected}
          onAcknowledge={acknowledge} showCleared={showCleared} />
      </div>
    </div>
  );
}

export default AlertPanelDemo;
