// Temporary demo with made-up aircraft so you can see the scope working before the backend exists.
// Delete this file once the real data comes from the API.
import { useEffect, useState } from 'react';
import { RadarScope } from './RadarScope';
import type { RadarTrack, ScopeAirport, ScopeAlert } from './types';

// Approximate position of Erbil International (ORER). Check it against the real airport data.
const AIRPORT: ScopeAirport = {
  arp: { lat: 36.2376, lon: 43.9631 },
  runways: [
    { designator: '36', headingTrue: 360, lengthM: 4800 },
    { designator: '18', headingTrue: 180, lengthM: 4800 },
  ],
  activeRunway: '18',
};

const START: RadarTrack[] = [
  { callsign: 'THY123', squawk: '4521', kind: 'ARRIVAL', state: 'INBOUND', position: { lat: 36.75, lon: 43.96 }, altitudeFt: 6500, groundSpeedKt: 210, headingDeg: 180 },
  { callsign: 'QTR456', squawk: '4522', kind: 'ARRIVAL', state: 'INBOUND', position: { lat: 36.62, lon: 44.2 }, altitudeFt: 6500, groundSpeedKt: 220, headingDeg: 215 },
  { callsign: 'IAW301', squawk: '4530', kind: 'DEPARTURE', state: 'DEPARTING', position: { lat: 36.1, lon: 43.97 }, altitudeFt: 4200, groundSpeedKt: 190, headingDeg: 170 },
  { callsign: 'UAE88', squawk: '4600', kind: 'OVERFLIGHT', state: 'ENROUTE', position: { lat: 36.5, lon: 43.2 }, altitudeFt: 35000, groundSpeedKt: 450, headingDeg: 110 },
  { callsign: 'DOLE787', squawk: '7700', kind: 'ARRIVAL', state: 'EMERGENCY', position: { lat: 36.45, lon: 43.75 }, altitudeFt: 5000, groundSpeedKt: 180, headingDeg: 150 },
];

const ALERTS: ScopeAlert[] = [{ type: 'CONFLICT_PREDICTED', callsigns: ['THY123', 'QTR456'] }];

export function RadarScopeDemo() {
  const [tracks, setTracks] = useState(START);
  const [selected, setSelected] = useState<string | null>(null);

  // Move every aircraft once per second along its heading.
  useEffect(() => {
    const id = setInterval(() => {
      setTracks((prev) =>
        prev.map((t) => {
          const distNm = t.groundSpeedKt / 3600;
          const r = (t.headingDeg * Math.PI) / 180;
          const lat = t.position.lat + (Math.cos(r) * distNm) / 60;
          const lon = t.position.lon + (Math.sin(r) * distNm) / (60 * Math.cos((t.position.lat * Math.PI) / 180));
          return { ...t, position: { lat, lon } };
        }),
      );
    }, 1000);
    return () => clearInterval(id);
  }, []);

  return (
    <div style={{ width: '100vw', height: '100vh' }}>
      <RadarScope tracks={tracks} airport={AIRPORT} alerts={ALERTS} selectedCallsign={selected} onSelect={setSelected} />
    </div>
  );
}

export default RadarScopeDemo;
