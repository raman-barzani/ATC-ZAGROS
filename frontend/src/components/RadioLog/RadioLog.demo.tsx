// Demo with made-up radio lines in the same shape the backend sends, so you can see the log without the server.
// With the server running, use the real lines from frontend/src/api/client.ts instead.
import { useState } from 'react';
import { RadioLog } from './RadioLog';
import { addEntry } from './logLogic';
import type { RadioLogEntry } from './types';

function line(id: string, time: string, frequency: string, speaker: RadioLogEntry['speaker'],
  callsign: string | null, text: string, controllerId: string | null = null): RadioLogEntry {
  return { id, time, frequency, speaker, controllerId, callsign, text };
}

const ENTRIES: RadioLogEntry[] = [
  line('r1', '2026-12-15T11:40:02Z', '129.750', 'controller', 'THY123', 'THY123, turn left heading 180', 'APP1'),
  line('r2', '2026-12-15T11:40:05Z', '129.750', 'pilot', 'THY123', 'Left heading 180, THY123'),
  line('r3', '2026-12-15T11:41:10Z', '129.750', 'controller', 'QTR456', 'QTR456, descend 4000 feet', 'APP1'),
  line('r4', '2026-12-15T11:41:13Z', '129.750', 'pilot', 'QTR456', 'Descend 4000 feet, QTR456'),
  line('r5', '2026-12-15T11:42:30Z', '128.800', 'system', 'THY123', 'THY123 contact Erbil Tower 128.800'),
  line('r6', '2026-12-15T11:43:00Z', '128.800', 'controller', 'THY123', 'THY123, runway 18, cleared to land', 'TWR1'),
  line('r7', '2026-12-15T11:43:03Z', '128.800', 'pilot', 'THY123', 'Cleared to land runway 18, THY123'),
];

export function RadioLogDemo() {
  const [entries, setEntries] = useState(ENTRIES);
  const [selected, setSelected] = useState<string | null>(null);
  const [onlySelected, setOnlySelected] = useState(false);

  // Adds a line the same way a radio.message socket event would.
  const addLine = () =>
    setEntries((list) =>
      addEntry(list, line(`r${list.length + 1}`, new Date().toISOString(), '121.900', 'controller', 'IAW301',
        'IAW301, taxi to holding point A1 runway 18', 'GND1')),
    );

  return (
    <div style={{ width: 520, height: '100vh', display: 'flex', flexDirection: 'column' }}>
      <div>
        <button type="button" onClick={addLine}>Add test line</button>
        <label>
          <input type="checkbox" checked={onlySelected} onChange={(e) => setOnlySelected(e.target.checked)} />
          Only selected flight
        </label>
        <span> Selected: {selected ?? 'none'}</span>
      </div>
      <div style={{ flex: 1, minHeight: 0 }}>
        <RadioLog entries={entries} selectedCallsign={selected} onSelect={setSelected} onlySelected={onlySelected} />
      </div>
    </div>
  );
}

export default RadioLogDemo;
