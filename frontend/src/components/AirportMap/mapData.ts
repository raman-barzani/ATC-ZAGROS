// Static map data for the Erbil region, in NM from the airport reference point
// (+x east, +y north), the same frame the backend uses for flight positions.
// Places, rivers and roads are approximate and only for orientation.

import { AIRPORT, FIXES as SIM_FIXES } from '../../../../shared/airport';

export type XY = { x: number; y: number };

const D2R = Math.PI / 180;
const COS = Math.cos(AIRPORT.arp.lat * D2R);

/** Latitude/longitude -> NM from the ARP. */
export const P = (lat: number, lon: number): XY => ({
  x: (lon - AIRPORT.arp.lon) * 60 * COS,
  y: (lat - AIRPORT.arp.lat) * 60,
});
const LL = (pts: number[][]) => pts.map(([lat, lon]) => P(lat, lon));

export interface Place extends XY { name: string; major: boolean }

export const PLACES: Place[] = (
  [
    ['Erbil', 36.1912, 44.0092, true], ['Ankawa', 36.2286, 43.9958, false], ['Shaqlawa', 36.4044, 44.3442, true],
    ['Koya', 36.0833, 44.6333, true], ['Soran', 36.6531, 44.5436, false], ['Makhmur', 35.7769, 43.58, false],
    ['Mosul', 36.34, 43.13, true], ['Kirkuk', 35.4681, 44.3922, true], ['Duhok', 36.8667, 42.9833, false],
    ['Sulaymaniyah', 35.565, 45.4329, true], ['Altun Kupri', 35.755, 44.142, false], ['Khabat', 36.272, 43.672, false],
    ['Harir', 36.553, 44.351, false],
  ] as const
).map(([name, lat, lon, major]) => ({ name, major, ...P(lat, lon) }));

export const OTHER_AIRPORTS = (
  [['ORBM Mosul', 36.3058, 43.1474], ['ORKK Kirkuk', 35.4695, 44.3489], ['ORSU Sulaymaniyah', 35.5617, 45.3167]] as const
).map(([name, lat, lon]) => ({ name, ...P(lat, lon) }));

export const RIVERS = [
  { name: 'Great Zab', width: 2.4, pts: LL([[37.05, 43.95], [36.9, 43.9], [36.75, 43.85], [36.62, 43.79], [36.55, 43.75], [36.45, 43.66], [36.38, 43.6], [36.28, 43.5], [36.2, 43.42], [36.08, 43.36], [36.0, 43.34]]) },
  { name: 'Little Zab', width: 2, pts: LL([[35.95, 44.95], [35.88, 44.75], [35.82, 44.55], [35.79, 44.35], [35.75, 44.15], [35.65, 43.98], [35.55, 43.85], [35.4, 43.65], [35.25, 43.45]]) },
  { name: 'Tigris', width: 3, pts: LL([[36.9, 42.7], [36.6, 42.95], [36.34, 43.15], [36.15, 43.25], [36.0, 43.33], [35.75, 43.3], [35.5, 43.25], [35.2, 43.45]]) },
];

export const ROADS = [
  LL([[36.1912, 44.0092], [36.24, 43.85], [36.272, 43.672], [36.31, 43.45], [36.34, 43.13]]),
  LL([[36.1912, 44.0092], [35.98, 44.08], [35.755, 44.142], [35.6, 44.27], [35.4681, 44.3922]]),
  LL([[36.1912, 44.0092], [36.29, 44.16], [36.4044, 44.3442], [36.553, 44.351], [36.6531, 44.5436]]),
  LL([[36.1912, 44.0092], [36.13, 44.33], [36.0833, 44.6333]]),
  LL([[36.1912, 44.0092], [36.02, 43.83], [35.7769, 43.58]]),
];

/** Rough outline of the Zagros high ground (drawn as the MSA boundary). */
export const MOUNTAINS = LL([[37.1, 44.3], [36.75, 44.25], [36.55, 44.4], [36.3, 44.55], [36.05, 44.75], [35.8, 45.0], [35.6, 45.25], [35.6, 46.2], [37.1, 46.2]]);
export const MOUNTAIN_LABEL = P(36.82, 44.75);
export const CITADEL = P(36.1912, 44.0092);
export const DUKAN = P(35.95, 44.93);

/** Entry fixes used by the backend simulator. */
export const FIXES = Object.entries(SIM_FIXES)
  .filter(([name]) => !name.startsWith('FINAL'))
  .map(([name, p]) => ({ name, x: p.x, y: p.y }));

// ---------- shaded relief (procedural, generated once) ----------

export const RELIEF_N = 440; // grid cells per side
export const RELIEF_EXTENT = 120; // NM from the centre to each edge

function hash(i: number, j: number) {
  let n = (Math.imul(i, 374761393) + Math.imul(j, 668265263)) | 0;
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
}
function noise(x: number, y: number) {
  const i = Math.floor(x), j = Math.floor(y), fx = x - i, fy = y - j;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(i, j), b = hash(i + 1, j), c = hash(i, j + 1), d = hash(i + 1, j + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
const fbm = (x: number, y: number) =>
  noise(x, y) * 0.5 + noise(x * 2.1, y * 2.1) * 0.27 + noise(x * 4.3, y * 4.3) * 0.15 + noise(x * 8.7, y * 8.7) * 0.08;
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const smooth = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

let heights: Float32Array | null = null;
function heightMap(): Float32Array {
  if (heights) return heights;
  const N = RELIEF_N, step = (2 * RELIEF_EXTENT) / N;
  heights = new Float32Array(N * N);
  for (let r = 0; r < N; r++) {
    for (let c = 0; c < N; c++) {
      const x = -RELIEF_EXTENT + c * step, y = RELIEF_EXTENT - r * step;
      const ne = (x + y) * 0.7071, se = (x - y) * 0.7071; // mountains run NW-SE, rising to the north-east
      const mask = smooth(12, 40, ne + (fbm(se * 0.05, 3.3) - 0.5) * 14);
      const ridge = 1 - Math.abs(Math.sin(ne * 0.38 + fbm(x * 0.05, y * 0.05) * 4));
      const detail = fbm(x * 0.12, y * 0.12);
      heights[r * N + c] =
        0.07 * fbm(x * 0.07 + 9, y * 0.07) + mask * (0.25 + 0.75 * ridge * ridge) * (0.55 + 0.45 * detail) * (0.8 + 0.4 * smooth(30, 70, ne));
    }
  }
  return heights;
}

export interface ReliefColours { lo: number[]; hi: number[]; peak: number[] }

/** Hill-shaded relief image for one colour theme. */
export function buildRelief(col: ReliefColours): HTMLCanvasElement {
  const N = RELIEF_N, h = heightMap();
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = N;
  const g = canvas.getContext('2d')!;
  const img = g.createImageData(N, N);
  for (let r = 0; r < N; r++) {
    for (let k = 0; k < N; k++) {
      const i = r * N + k, v = h[i];
      const gx = h[r * N + Math.min(N - 1, k + 1)] - h[r * N + Math.max(0, k - 1)];
      const gy = h[Math.min(N - 1, r + 1) * N + k] - h[Math.max(0, r - 1) * N + k];
      const shade = clamp(0.82 + (gx + gy) * 7, 0.45, 1.25);
      const t = clamp(v * 1.5, 0, 1), t2 = clamp((v - 0.55) * 2.5, 0, 1);
      for (let j = 0; j < 3; j++) {
        const base = (col.lo[j] + (col.hi[j] - col.lo[j]) * t) * (1 - t2) + col.peak[j] * t2;
        img.data[i * 4 + j] = clamp(base * shade, 0, 255);
      }
      img.data[i * 4 + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  return canvas;
}
