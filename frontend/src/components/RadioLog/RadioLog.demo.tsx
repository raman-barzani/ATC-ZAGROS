// Temporary demo with made-up log lines so you can see the log before the backend exists.
// Delete this file once the real log comes from the API.
import { useState } from 'react';
import { alertToLog } from './logLogic';
import { RadioLog } from './RadioLog';
import type { LogEntry } from './types';

const ENTRIES: LogEntry[] = [
  { id: '1', time: '2026-12-14T11:38:00Z', kind: 'SYSTEM', text: 'RUNWAY IN USE 18' },
  { id: '2', time: '2026-12-14T11:39:10Z', kind: 'CLEARANCE', callsign: 'THY123', text: 'TURN LEFT HEADING 180, DESCEND 4000 FT', controllerId: 'APP1' },
  { id: '3', time: '2026-12-14T11:39:16Z', kind: 'READBACK', callsign: 'THY123', text: 'LEFT HEADING 180, DESCENDING 4000 FT' },
  { id: '4', time: '2026-12-14T11:40:30Z', kind: 'CLEARANCE', callsign: 'QTR456', text: 'HOLD AT ERBIL, AS PUBLISHED', controllerId: 'APP1' },
  { id: '5', time: '2026-12-14T11:41:45Z', kind: 'CLEARANCE', callsign: 'THY123', text: 'CLEARED TO LAND RWY 18', controllerId: 'TWR1' },
  { id: '6', time: '2026-12-14T11:41:50Z', kind: 'READBACK', callsign: 'THY123', text: 'CLEARED TO LAND 18' },
  ...alertToLog({ id: 'a1', type: 'CONFLICT_PREDICTED', callsigns: ['IAW301', 'QTR456'], raisedAt: '2026-12-14T11:42:05Z',
    message: '2.4 NM / 600 FT in 75 s' }),
];

export function RadioLogDemo() {
  const [selected, setSelected] = useState<string | null>(null);
  return (
    <div style={{ width: 520, height: '100vh' }}>
      <RadioLog entries={ENTRIES} selectedCallsign={selected} onSelect={setSelected} />
    </div>
  );
}

export default RadioLogDemo;
