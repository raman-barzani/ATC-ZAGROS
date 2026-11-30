// Temporary demo with made-up flights so you can see the strips before the backend exists.
// Delete this file once the real data comes from the API.
import { useState } from 'react';
import { FlightStrips } from './FlightStrips';
import type { StripFlight } from './types';

const FLIGHTS: StripFlight[] = [
  { callsign: 'THY123', squawk: '4521', kind: 'ARRIVAL', state: 'ON_FINAL',
    flightPlan: { id: '1', origin: 'LTFM', destination: 'ORER', aircraftType: 'A321', requestedLevel: 330 } },
  { callsign: 'QTR456', squawk: '4522', kind: 'ARRIVAL', state: 'CLEARED_TO_LAND',
    flightPlan: { id: '2', origin: 'OTHH', destination: 'ORER', aircraftType: 'A320', requestedLevel: 350 } },
  { callsign: 'DOLE787', squawk: '7700', kind: 'ARRIVAL', state: 'EMERGENCY',
    flightPlan: { id: '3', origin: 'LTAC', destination: 'ORER', aircraftType: 'B738', requestedLevel: 290 } },
  { callsign: 'IAW301', squawk: '4530', kind: 'DEPARTURE', state: 'DEPARTING',
    flightPlan: { id: '4', origin: 'ORER', destination: 'ORBI', aircraftType: 'A320', requestedLevel: 240 } },
  { callsign: 'UAE88', squawk: '4600', kind: 'OVERFLIGHT', state: 'ENROUTE' },
];

export function FlightStripsDemo() {
  const [selected, setSelected] = useState<string | null>('THY123');
  return (
    <div style={{ width: 380, height: '100vh' }}>
      <FlightStrips flights={FLIGHTS} selectedCallsign={selected} onSelect={setSelected} alertedCallsigns={['THY123']} />
    </div>
  );
}

export default FlightStripsDemo;
