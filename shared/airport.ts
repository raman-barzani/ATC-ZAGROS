// Static data for Erbil International (ORER / EBL).
// Positions are NM from the airport reference point (ARP); +x east, +y north.
// Fix names and stand layout are simplified training values, not AIP data.

import type { Position } from './apiTypes';

export const AIRPORT = {
  icao: 'ORER',
  iata: 'EBL',
  name: 'Erbil International',
  arp: { lat: 36.2375, lon: 43.9631 },
  elevationFt: 1341,
} as const;

export const FREQUENCIES: Record<Position, string> = {
  ground: '121.900',
  tower: '128.800',
  approach: '129.750',
  acc: '125.300', // Kirkuk ACC
};

export const STATION_NAMES: Record<Position, string> = {
  ground: 'Erbil Ground',
  tower: 'Erbil Tower',
  approach: 'Erbil Approach',
  acc: 'Kirkuk Control',
};

const HALF_RWY_NM = 4800 / 1852 / 2; // 4,800 m runway -> ~1.296 NM each side of ARP

export const RUNWAYS = [
  {
    id: '18/36',
    lengthM: 4800,
    closed: false,
    ends: [
      // Runway 36: land/depart northbound, threshold at the south end
      { id: '36', headingDeg: 360, threshold: { x: 0, y: -HALF_RWY_NM }, holdingPoints: ['A1'] },
      // Runway 18: land/depart southbound, threshold at the north end
      { id: '18', headingDeg: 180, threshold: { x: 0, y: HALF_RWY_NM }, holdingPoints: ['A6'] },
    ],
  },
  {
    id: '15/33',
    lengthM: 2800,
    closed: true, // closed per project brief
    ends: [
      { id: '33', headingDeg: 330, threshold: { x: 0.5, y: -0.6 }, holdingPoints: [] },
      { id: '15', headingDeg: 150, threshold: { x: -0.25, y: 0.7 }, holdingPoints: [] },
    ],
  },
];

export const RUNWAY_HALF_WIDTH_NM = 0.04; // runway "protected area" for occupancy checks
export const RUNWAY_HALF_LENGTH_NM = HALF_RWY_NM;

/** Parallel taxiway A runs east of the runway; A1..A6 connect it to the runway. */
export const TAXIWAY_A_X = 0.3;
export const TAXIWAYS: Record<string, { x: number; y: number }> = {
  A1: { x: 0.12, y: -1.25 }, // holding point RWY36
  A2: { x: 0.12, y: -0.7 },
  A3: { x: 0.12, y: -0.15 },
  A4: { x: 0.12, y: 0.35 },
  A5: { x: 0.12, y: 0.85 },
  A6: { x: 0.12, y: 1.25 }, // holding point RWY18
  K: { x: 0.45, y: 0 },
  K1: { x: 0.45, y: -0.3 },
  K2: { x: 0.45, y: 0.3 },
};

export const STANDS: Record<string, { x: number; y: number; via: 'K' | 'K1' | 'K2' }> = {
  S1: { x: 0.65, y: -0.4, via: 'K1' },
  S2: { x: 0.65, y: -0.3, via: 'K1' },
  S3: { x: 0.65, y: -0.2, via: 'K1' },
  S4: { x: 0.65, y: -0.05, via: 'K' },
  S5: { x: 0.65, y: 0.05, via: 'K' },
  S6: { x: 0.65, y: 0.2, via: 'K2' },
  S7: { x: 0.65, y: 0.3, via: 'K2' },
  S8: { x: 0.65, y: 0.4, via: 'K2' },
};

/** Entry/holding fixes used by the simulator and the arrival sequencer. */
export const FIXES: Record<string, { x: number; y: number }> = {
  KIRKU: { x: 2, y: -38 }, // south, toward Kirkuk
  MOSLA: { x: -38, y: 6 }, // west, toward Mosul
  ZAGRO: { x: 28, y: 26 }, // north-east, over the Zagros foothills
  SALAH: { x: 30, y: -18 }, // south-east
  FINAL36: { x: 0, y: -12 }, // 10.7 NM final for RWY36
  FINAL18: { x: 0, y: 12 },
};

/** Minimum safe altitude sectors for MSAW (FR-06). Bearings are true, from the ARP. */
export interface MsawSector {
  name: string;
  fromBearing: number;
  toBearing: number;
  minNm: number;
  maxNm: number;
  minAltFt: number;
}

export const MSAW_SECTORS: MsawSector[] = [
  { name: 'INNER', fromBearing: 0, toBearing: 360, minNm: 0, maxNm: 10, minAltFt: 3500 },
  { name: 'NORTH', fromBearing: 335, toBearing: 25, minNm: 10, maxNm: 60, minAltFt: 5000 }, // RWY18 final corridor
  { name: 'ZAGROS NE', fromBearing: 25, toBearing: 120, minNm: 10, maxNm: 60, minAltFt: 10500 },
  { name: 'SOUTH-EAST', fromBearing: 120, toBearing: 160, minNm: 10, maxNm: 60, minAltFt: 6500 },
  { name: 'SOUTH', fromBearing: 160, toBearing: 205, minNm: 10, maxNm: 60, minAltFt: 4000 }, // RWY36 final corridor
  { name: 'PLAINS W', fromBearing: 205, toBearing: 335, minNm: 10, maxNm: 60, minAltFt: 4500 },
];

/** Radiotelephony designators for common airline prefixes. */
export const TELEPHONY: Record<string, string> = {
  PGT: 'Sunturk',
  THY: 'Turkish',
  OS: 'Austrian',
  AUA: 'Austrian',
  A3: 'Aegean',
  AEE: 'Aegean',
  IA: 'Iraqi',
  IAW: 'Iraqi',
  FDB: 'Skydubai',
  QTR: 'Qatari',
  RJA: 'Jordanian',
  DLH: 'Lufthansa',
  UAE: 'Emirates',
  DOLE: 'Dole',
};

export const SCOPE_RANGE_NM = 60;
export const GLIDESLOPE_FT_PER_NM = 318; // 3 degrees
