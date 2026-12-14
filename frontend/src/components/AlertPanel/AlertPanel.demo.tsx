// Temporary demo with made-up alerts so you can see the panel before the backend exists.
// Delete this file once the real alerts come from the API.
import { useState } from 'react';
import { AlertPanel } from './AlertPanel';
import type { PanelAlert } from './types';

const ALERTS: PanelAlert[] = [
  { id: 'a1', type: 'CONFLICT_PREDICTED', callsigns: ['THY123', 'QTR456'], raisedAt: '2026-12-14T11:42:05Z',
    message: '2.4 NM / 600 FT in 75 s' },
  { id: 'a2', type: 'TERRAIN', callsigns: ['IAW301'], raisedAt: '2026-12-14T11:41:30Z',
    message: 'Below MSA 8500 FT, Zagros sector' },
  { id: 'a3', type: 'RUNWAY_INCURSION', callsigns: ['DOLE787'], raisedAt: '2026-12-14T11:40:12Z',
    message: 'RWY 18 occupied, landing clearance active' },
  { id: 'a4', type: 'WEATHER', callsigns: [], raisedAt: '2026-12-14T11:35:00Z',
    message: 'Thunderstorm cell 12 NM north', acknowledged: true },
];

export function AlertPanelDemo() {
  const [alerts, setAlerts] = useState(ALERTS);
  const [selected, setSelected] = useState<string | null>(null);

  const acknowledge = (id: string) =>
    setAlerts((list) => list.map((a) => (a.id === id ? { ...a, acknowledged: true } : a)));

  // Adds a new alert so you can hear the beep and try the Mute button.
  const raise = () =>
    setAlerts((list) => [
      { id: `t${list.length + 1}`, type: 'CONFLICT', callsigns: ['UAE88', 'THY123'],
        raisedAt: new Date().toISOString(), message: 'Separation lost: 2.8 NM / 700 FT' },
      ...list,
    ]);

  return (
    <div style={{ width: 380, height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <button type="button" onClick={raise}>Raise test alert</button>
      <div style={{ flex: 1, minHeight: 0 }}>
        <AlertPanel alerts={alerts} selectedCallsign={selected} onSelect={setSelected} onAcknowledge={acknowledge} />
      </div>
    </div>
  );
}

export default AlertPanelDemo;
