import { useState } from 'react';
import { CommandPanel } from './CommandPanel';
import type { CommandTarget } from './types';

const FLIGHT: CommandTarget = {
  callsign: 'THY123',
  squawk: '4521',
  kind: 'ARRIVAL',
  state: 'ON_FINAL',
  position: { lat: 36.4, lon: 43.96 },
  altitudeFt: 3200,
  groundSpeedKt: 160,
  headingDeg: 180,
};

export function CommandPanelDemo() {
  const [runwayClear, setRunwayClear] = useState(true);
  return (
    <div style={{ width: 380, height: '100vh' }}>
      <label style={{ color: '#888', fontSize: 12 }}>
        <input type="checkbox" checked={runwayClear} onChange={(e) => setRunwayClear(e.target.checked)} /> runway clear
      </label>
      <CommandPanel
        flight={FLIGHT}
        activeRunway="18"
        onIssue={async (request) => {
          await new Promise((resolve) => setTimeout(resolve, 400));
          if (request.type === 'LANDING' && !runwayClear) return { accepted: false, reason: 'Runway 18 is occupied' };
          return { accepted: true };
        }}
      />
    </div>
  );
}

export default CommandPanelDemo;
