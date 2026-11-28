import type { Point } from '../../../../shared/types';
import {
  headingToUnit,
  formatAltitude,
  formatSpeed,
  metresToNm,
  nmToScreen,
  predictNm,
  pxPerNm,
  toNm,
} from './radarMath';
import type { Nm, ScreenPoint, View } from './radarMath';
import type { RadarTrack, ScopeAirport, ScopeAlert, ScopeTheme } from './types';

export interface Palette {
  background: string;
  ring: string;
  ringText: string;
  runway: string;
  activeRunway: string;
  terrain: string;
  text: string;
  arrival: string;
  departure: string;
  overflight: string;
  predicted: string;
  alert: string;
}

export const PALETTES: Record<ScopeTheme, Palette> = {
  night: {
    background: '#0b1218',
    ring: '#1d3a4a',
    ringText: '#4a7890',
    runway: '#9fb4c0',
    activeRunway: '#ffd54f',
    terrain: 'rgba(150, 120, 80, 0.28)',
    text: '#cfe8f3',
    arrival: '#4fc3f7',
    departure: '#81c784',
    overflight: '#b0bec5',
    predicted: '#ffb300',
    alert: '#ff5252',
  },
  day: {
    background: '#f4f6f8',
    ring: '#c5d3dc',
    ringText: '#7b93a3',
    runway: '#37474f',
    activeRunway: '#e65100',
    terrain: 'rgba(141, 110, 99, 0.28)',
    text: '#1c2b33',
    arrival: '#0277bd',
    departure: '#2e7d32',
    overflight: '#607d8b',
    predicted: '#ef6c00',
    alert: '#c62828',
  },
};

export interface Scene {
  view: View;
  palette: Palette;
  airport: ScopeAirport;
  tracks: RadarTrack[];
  /** Recent positions (oldest first) per callsign, in NM from the airport. */
  trails: Map<string, Nm[]>;
  alerts: ScopeAlert[];
  terrain: Point[][];
  selectedCallsign: string | null;
  ringSpacingNm: number;
  showRings: boolean;
  showLabels: boolean;
  showTerrain: boolean;
}

const MONO = 'ui-monospace, Menlo, Consolas, "Courier New", monospace';
const FONT = `11px ${MONO}`;
const FONT_BOLD = `bold 11px ${MONO}`;
const FONT_SMALL = `10px ${MONO}`;
const VECTOR_SECONDS = 60;
const APPROACH_LINE_NM = 10;

/** Alerts that need a red warning. Predicted conflicts and weather are amber. */
function isRed(type: ScopeAlert['type']): boolean {
  return type === 'CONFLICT' || type === 'TERRAIN' || type === 'RUNWAY_INCURSION';
}

/** Screen position of every track, in the same order as scene.tracks. Used for drawing and for click detection. */
export function trackScreenPositions(scene: Pick<Scene, 'tracks' | 'airport' | 'view'>): ScreenPoint[] {
  return scene.tracks.map((t) => nmToScreen(toNm(t.position, scene.airport.arp), scene.view));
}

export function drawScope(ctx: CanvasRenderingContext2D, scene: Scene): void {
  const { view, palette } = scene;
  const positions = trackScreenPositions(scene);
  ctx.save();
  ctx.fillStyle = palette.background;
  ctx.fillRect(0, 0, view.widthPx, view.heightPx);

  if (scene.showTerrain) drawTerrain(ctx, scene);
  if (scene.showRings) drawRings(ctx, scene);
  drawRunways(ctx, scene);
  drawAlertLines(ctx, scene, positions);
  drawTracks(ctx, scene, positions);
  ctx.restore();
}

function drawTerrain(ctx: CanvasRenderingContext2D, scene: Scene) {
  ctx.fillStyle = scene.palette.terrain;
  for (const polygon of scene.terrain) {
    if (polygon.length < 3) continue;
    ctx.beginPath();
    polygon.forEach((p, i) => {
      const s = nmToScreen(toNm(p, scene.airport.arp), scene.view);
      if (i === 0) ctx.moveTo(s.x, s.y);
      else ctx.lineTo(s.x, s.y);
    });
    ctx.closePath();
    ctx.fill();
  }
}

function drawRings(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { view, palette, ringSpacingNm } = scene;
  const centre = nmToScreen({ x: 0, y: 0 }, view);
  const s = pxPerNm(view);
  ctx.font = FONT_SMALL;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  for (let r = ringSpacingNm; r <= view.rangeNm + 0.001; r += ringSpacingNm) {
    const isEdge = Math.abs(r - view.rangeNm) < 0.001;
    ctx.strokeStyle = palette.ring;
    ctx.lineWidth = isEdge ? 1.5 : 1;
    ctx.beginPath();
    ctx.arc(centre.x, centre.y, r * s, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = palette.ringText;
    ctx.fillText(String(r), centre.x, centre.y - r * s - 2);
  }
  // small cross at the airport reference point
  ctx.strokeStyle = palette.ring;
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(centre.x - 6, centre.y);
  ctx.lineTo(centre.x + 6, centre.y);
  ctx.moveTo(centre.x, centre.y - 6);
  ctx.lineTo(centre.x, centre.y + 6);
  ctx.stroke();
}

function drawRunways(ctx: CanvasRenderingContext2D, scene: Scene) {
  const { view, palette, airport } = scene;
  // Draw inactive runways first so the active one sits on top.
  const ordered = [...airport.runways].sort(
    (a, b) => Number(a.designator === airport.activeRunway) - Number(b.designator === airport.activeRunway),
  );
  for (const rw of ordered) {
    const active = rw.designator === airport.activeRunway;
    const half = metresToNm(rw.lengthM) / 2;
    const d = headingToUnit(rw.headingTrue);
    const threshold = nmToScreen({ x: -d.x * half, y: -d.y * half }, view);
    const end = nmToScreen({ x: d.x * half, y: d.y * half }, view);
    const colour = active ? palette.activeRunway : palette.runway;

    if (active) {
      // extended centreline on the approach side
      const far = nmToScreen(
        { x: -d.x * (half + APPROACH_LINE_NM), y: -d.y * (half + APPROACH_LINE_NM) },
        view,
      );
      ctx.strokeStyle = palette.activeRunway;
      ctx.globalAlpha = 0.5;
      ctx.lineWidth = 1;
      ctx.setLineDash([6, 6]);
      ctx.beginPath();
      ctx.moveTo(threshold.x, threshold.y);
      ctx.lineTo(far.x, far.y);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = colour;
    ctx.lineWidth = active ? 4 : 3;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(threshold.x, threshold.y);
    ctx.lineTo(end.x, end.y);
    ctx.stroke();

    // designator just outside the threshold
    const label = nmToScreen({ x: -d.x * (half + 0.9), y: -d.y * (half + 0.9) }, view);
    ctx.fillStyle = colour;
    ctx.font = FONT_SMALL;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(rw.designator, label.x, label.y);
  }
}

function trackColour(scene: Scene, t: RadarTrack): string {
  const { palette } = scene;
  if (t.squawk === '7700') return palette.alert;
  let level: 'none' | 'amber' | 'red' = 'none';
  for (const a of scene.alerts) {
    if (!a.callsigns.includes(t.callsign)) continue;
    if (isRed(a.type)) level = 'red';
    else if (level === 'none') level = 'amber';
  }
  if (level === 'red') return palette.alert;
  if (level === 'amber') return palette.predicted;
  if (t.kind === 'ARRIVAL') return palette.arrival;
  if (t.kind === 'DEPARTURE') return palette.departure;
  return palette.overflight;
}

function drawAlertLines(ctx: CanvasRenderingContext2D, scene: Scene, positions: ScreenPoint[]) {
  const byCallsign = new Map<string, ScreenPoint>();
  scene.tracks.forEach((t, i) => byCallsign.set(t.callsign, positions[i]));
  for (const a of scene.alerts) {
    if (a.callsigns.length !== 2) continue;
    const p1 = byCallsign.get(a.callsigns[0]);
    const p2 = byCallsign.get(a.callsigns[1]);
    if (!p1 || !p2) continue;
    ctx.strokeStyle = isRed(a.type) ? scene.palette.alert : scene.palette.predicted;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(isRed(a.type) ? [] : [5, 4]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

function drawTracks(ctx: CanvasRenderingContext2D, scene: Scene, positions: ScreenPoint[]) {
  const { view, airport } = scene;

  scene.tracks.forEach((t, i) => {
    const pos = positions[i];
    const colour = trackColour(scene, t);
    const selected = t.callsign === scene.selectedCallsign;

    // trail
    const trail = scene.trails.get(t.callsign) ?? [];
    trail.forEach((n, k) => {
      const s = nmToScreen(n, view);
      ctx.globalAlpha = 0.15 + (0.5 * (k + 1)) / Math.max(1, trail.length);
      ctx.fillStyle = colour;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 1.6, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.globalAlpha = 1;

    // velocity vector (where it will be in 60 seconds)
    const nm = toNm(t.position, airport.arp);
    const ahead = nmToScreen(predictNm(nm, t.headingDeg, t.groundSpeedKt, VECTOR_SECONDS), view);
    ctx.strokeStyle = colour;
    ctx.globalAlpha = 0.7;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pos.x, pos.y);
    ctx.lineTo(ahead.x, ahead.y);
    ctx.stroke();
    ctx.globalAlpha = 1;

    // symbol
    ctx.fillStyle = colour;
    ctx.beginPath();
    ctx.arc(pos.x, pos.y, 3.5, 0, Math.PI * 2);
    ctx.fill();
    if (selected) {
      ctx.strokeStyle = scene.palette.text;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(pos.x, pos.y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }

    // data block: callsign, then altitude (hundreds of ft) and ground speed
    if (scene.showLabels || selected) {
      const emergency = t.squawk === '7700';
      const line1 = emergency ? `${t.callsign} 7700` : t.callsign;
      const line2 = `${formatAltitude(t.altitudeFt)} ${formatSpeed(t.groundSpeedKt)}`;
      ctx.strokeStyle = colour;
      ctx.globalAlpha = 0.6;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(pos.x + 4, pos.y - 4);
      ctx.lineTo(pos.x + 12, pos.y - 12);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = colour;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'alphabetic';
      ctx.font = selected ? FONT_BOLD : FONT;
      ctx.fillText(line1, pos.x + 14, pos.y - 14);
      ctx.font = FONT;
      ctx.fillText(line2, pos.x + 14, pos.y - 2);
    }
  });
}
