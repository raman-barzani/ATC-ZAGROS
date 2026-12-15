// Canvas renderer for the ZAGROS map: shaded relief, rivers, roads, the Erbil
// terminal area, a detailed airport surface (runway 18/36, taxiways A/K,
// stands, lights, PAPI, windsocks) and the live traffic from the backend.

import { RUNWAYS, STANDS, TAXIWAYS, TAXIWAY_A_X, GLIDESLOPE_FT_PER_NM, AIRPORT } from '../../../../shared/airport';
import type { Flight, RunwayStatus, WeatherCell, Wind } from '../../../../shared/apiTypes';
import {
  CITADEL, DUKAN, FIXES, MOUNTAINS, MOUNTAIN_LABEL, OTHER_AIRPORTS, PLACES, RELIEF_EXTENT, RIVERS, ROADS, buildRelief,
} from './mapData';
import type { XY } from './mapData';

export type MapTheme = 'night' | 'day';

export const STYLES = {
  night: {
    bg: '#0b161b', lo: [16, 30, 36], hi: [52, 62, 58], peak: [92, 98, 90], water: '#24607e', waterFill: 'rgba(36,96,126,.45)',
    road: 'rgba(150,175,185,.22)', city: 'rgba(95,208,224,.16)', cityCore: 'rgba(255,214,150,.22)', ring: 'rgba(95,208,224,.16)',
    ringTxt: 'rgba(150,200,210,.55)', txt: '#a9bdc4', txtMinor: '#6f8790', halo: 'rgba(8,16,20,.9)', fix: '#5c7a84',
    msa: 'rgba(220,170,110,.55)', rwy: '#e6eef0', apron: 'rgba(200,220,225,.12)', strip: 'rgba(40,70,52,.55)', apron2: '#1d2b31',
    terminal: '#3b5965', twy: '#27353b', twyLine: '#e8c547', rwyFill: '#323e44', rwyMark: '#dfe8ea', arr: '#f2c14e', dep: '#5fb3ff',
    vip: '#c9a2ff', ovf: '#7f979f', veh: '#ffd23f', sel: '#5fd0e0', warn: '#ffb020', alert: '#ff4d5e', block: 'rgba(10,20,25,.86)',
    blockTxt: '#e8f2f4', centre: 'rgba(95,208,224,.7)', centreFill: 'rgba(95,208,224,.10)',
  },
  day: {
    bg: '#e7ece6', lo: [228, 233, 222], hi: [205, 193, 166], peak: [176, 158, 128], water: '#4f93bf', waterFill: 'rgba(110,170,210,.55)',
    road: 'rgba(150,138,120,.55)', city: 'rgba(150,140,130,.30)', cityCore: 'rgba(170,120,90,.35)', ring: 'rgba(20,70,90,.22)',
    ringTxt: 'rgba(20,70,90,.6)', txt: '#2b3a40', txtMinor: '#5d6c70', halo: 'rgba(240,244,238,.92)', fix: '#5d7480',
    msa: 'rgba(140,90,40,.7)', rwy: '#2b3236', apron: 'rgba(60,70,75,.15)', strip: 'rgba(120,165,95,.45)', apron2: '#c9ccc5',
    terminal: '#8c979b', twy: '#9da29d', twyLine: '#d29b00', rwyFill: '#4f565a', rwyMark: '#ffffff', arr: '#b8860b', dep: '#1b6fd1',
    vip: '#7b3fc4', ovf: '#7a8a90', veh: '#c98a00', sel: '#0a8fa3', warn: '#d97b00', alert: '#d8283c', block: 'rgba(255,255,255,.92)',
    blockTxt: '#1d2a30', centre: 'rgba(10,143,163,.75)', centreFill: 'rgba(10,143,163,.10)',
  },
};
type Style = (typeof STYLES)['night'];

const D2R = Math.PI / 180;
const HALF = RUNWAYS[0].ends[1].threshold.y; // runway half-length, NM
const ELEV = AIRPORT.elevationFt;
const MSA_FT = 7500;
const OLD_RWY = RUNWAYS[1].ends.map((e) => e.threshold);
const HP = ['A1', 'A2', 'A3', 'A4', 'A5', 'A6'];
const STAND_IDS = Object.keys(STANDS);
const K_LINKS = ['K1', 'K', 'K2'];

const fromB = (o: XY, h: number, d: number): XY => ({ x: o.x + Math.sin(h * D2R) * d, y: o.y + Math.cos(h * D2R) * d });
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const hhh = (h: number) => String(Math.round(h) % 360 || 360).padStart(3, '0');
const altShort = (v: number) => String(Math.round(v / 100)).padStart(3, '0');

const PLANE = (() => {
  const R = [[0, -9], [1.3, -6], [1.5, -2.2], [8.5, 1.6], [8.5, 3.2], [1.5, 1.4], [1.1, 5.6], [3.6, 7.6], [3.6, 8.8], [0, 7.8]];
  return R.concat(R.slice(1, -1).reverse().map((p) => [-p[0], p[1]]));
})();
const HEAVY = /^(B74|B77|B78|A33|A34|A35|A38|IL7)/;
export const isHeavy = (f: Flight) => HEAVY.test(f.plan?.aircraftType ?? '');
export const isVip = (f: Flight) => f.callsign.startsWith('DOLE');

export interface MapView { range: number; cx: number; cy: number }

/** A flight at its smoothed (interpolated) display position. */
export interface DisplayFlight { f: Flight; x: number; y: number; hdg: number }

export interface Scene {
  w: number;
  h: number;
  view: MapView;
  theme: MapTheme;
  time: number; // seconds, for animation
  flights: DisplayFlight[];
  trails: Map<string, XY[]>;
  selected: string | null;
  hovered: string | null;
  alertLevel: Map<string, 'a' | 'w'>;
  activeRunway: string;
  wind: Wind;
  weather: WeatherCell[];
  runway: RunwayStatus | undefined;
  incursion: boolean;
  layers: { terrain: boolean; labels: boolean; rings: boolean };
}

export interface ScreenHit { callsign: string; x: number; y: number }

const reliefCache: Partial<Record<MapTheme, HTMLCanvasElement>> = {};
const relief = (t: MapTheme) => (reliefCache[t] ??= buildRelief(STYLES[t]));

const F = (w: number | string, s: number) => `${w} ${s}px "IBM Plex Sans", system-ui, sans-serif`;
const FM = (w: number | string, s: number) => `${w} ${s}px "IBM Plex Mono", ui-monospace, monospace`;

/** Draws one frame and returns where each aircraft ended up on screen. */
export function drawMap(ctx: CanvasRenderingContext2D, sc: Scene): ScreenHit[] {
  const ST = STYLES[sc.theme];
  const { w: W, h: H, view } = sc;
  const s = Math.min(W, H) / 2 / view.range; // px per NM
  const SX = (p: XY) => W / 2 + (p.x - view.cx) * s;
  const SY = (p: XY) => H / 2 - (p.y - view.cy) * s;
  const blink = (sc.time * 1.6) % 1;

  const label = (t: string, x: number, y: number, col: string, font: string, align: CanvasTextAlign = 'left') => {
    ctx.font = font;
    ctx.textAlign = align;
    ctx.lineJoin = 'round';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = ST.halo;
    ctx.strokeText(t, x, y);
    ctx.fillStyle = col;
    ctx.fillText(t, x, y);
    ctx.textAlign = 'left';
  };
  const path = (pts: XY[]) => {
    ctx.beginPath();
    pts.forEach((p, i) => (i ? ctx.lineTo(SX(p), SY(p)) : ctx.moveTo(SX(p), SY(p))));
  };
  const rr = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  };
  const drawPlane = (x: number, y: number, hdg: number, col: string, scale: number) => {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(hdg * D2R);
    ctx.scale(scale, scale);
    ctx.beginPath();
    PLANE.forEach((p, i) => (i ? ctx.lineTo(p[0], p[1]) : ctx.moveTo(p[0], p[1])));
    ctx.closePath();
    ctx.fillStyle = col;
    ctx.fill();
    ctx.lineWidth = 1.4 / scale;
    ctx.strokeStyle = ST.halo;
    ctx.stroke();
    ctx.restore();
  };

  // ---- active runway geometry
  const end36 = RUNWAYS[0].ends[0], end18 = RUNWAYS[0].ends[1];
  const active = sc.activeRunway === '18' ? end18 : end36;
  const thr = active.threshold;
  const appHdg = (active.headingDeg + 180) % 360; // direction the approach comes from
  const appPt = (d: number) => fromB(thr, appHdg, d);

  // ---- background, relief, water, roads, city
  ctx.fillStyle = ST.bg;
  ctx.fillRect(0, 0, W, H);
  if (sc.layers.terrain) {
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(relief(sc.theme), SX({ x: -RELIEF_EXTENT, y: 0 }), SY({ x: 0, y: RELIEF_EXTENT }), 2 * RELIEF_EXTENT * s, 2 * RELIEF_EXTENT * s);
  }
  ctx.fillStyle = ST.waterFill;
  ctx.save();
  ctx.translate(SX(DUKAN), SY(DUKAN));
  ctx.rotate(-35 * D2R);
  ctx.beginPath();
  ctx.ellipse(0, 0, 4 * s, 1.3 * s, 0, 0, 7);
  ctx.fill();
  ctx.restore();
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  for (const r of RIVERS) {
    ctx.strokeStyle = ST.water;
    ctx.lineWidth = Math.max(1.4, r.width * Math.min(1.6, s / 12));
    path(r.pts);
    ctx.stroke();
  }
  ctx.strokeStyle = ST.road;
  ctx.lineWidth = Math.max(1, Math.min(3, s / 14));
  for (const r of ROADS) {
    path(r);
    ctx.stroke();
  }
  {
    const cx = SX(CITADEL), cy = SY(CITADEL);
    const gr = ctx.createRadialGradient(cx, cy, 0, cx, cy, 4.2 * s);
    gr.addColorStop(0, ST.cityCore);
    gr.addColorStop(0.55, ST.city);
    gr.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gr;
    ctx.beginPath();
    ctx.arc(cx, cy, 4.2 * s, 0, 7);
    ctx.fill();
    ctx.strokeStyle = ST.road;
    ctx.lineWidth = 1;
    for (const r of [1.25, 2.3, 3.3]) {
      ctx.beginPath();
      ctx.arc(cx, cy, r * s, 0, 7);
      ctx.stroke();
    }
  }
  ctx.setLineDash([7, 6]);
  ctx.strokeStyle = ST.msa;
  ctx.lineWidth = 1.2;
  path(MOUNTAINS);
  ctx.closePath();
  ctx.stroke();
  ctx.setLineDash([]);

  // ---- range rings and bearings
  const O = { x: 0, y: 0 };
  if (sc.layers.rings && s < 60) {
    ctx.lineWidth = 1;
    for (const r of [5, 10, 20, 30, 40, 60]) {
      ctx.strokeStyle = ST.ring;
      ctx.beginPath();
      ctx.arc(SX(O), SY(O), r * s, 0, 7);
      ctx.stroke();
      const p = fromB(O, 135, r);
      if (r * s > 26) label(`${r} NM`, SX(p), SY(p) + 4, ST.ringTxt, FM(500, 10), 'center');
    }
    if (30 * s < Math.max(W, H))
      for (let b = 0; b < 360; b += 30) {
        const p = fromB(O, b, 31.6);
        label(hhh(b), SX(p), SY(p) + 4, ST.ringTxt, FM(500, 10), 'center');
      }
  }

  // ---- thunderstorms
  for (const wx of sc.weather) {
    const x = SX(wx), y = SY(wx), r = wx.radiusNm * s;
    for (let k = 0; k < 3; k++) {
      const ox = Math.sin(sc.time * 0.05 + k * 2) * r * 0.25, oy = Math.cos(sc.time * 0.04 + k * 2.5) * r * 0.2;
      const g = ctx.createRadialGradient(x + ox, y + oy, 0, x + ox, y + oy, r * (0.8 + k * 0.12));
      g.addColorStop(0, 'rgba(220,40,60,.42)');
      g.addColorStop(0.35, 'rgba(255,170,30,.3)');
      g.addColorStop(0.7, 'rgba(70,190,110,.18)');
      g.addColorStop(1, 'rgba(70,190,110,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(x + ox, y + oy, r * (0.8 + k * 0.12), 0, 7);
      ctx.fill();
    }
    label(`⛈ Thunderstorm · tops FL${Math.round(wx.topFt / 100)}`, x, y - r - 6, ST.warn, F(600, 12), 'center');
  }

  // ---- final approach wedge
  if (s < 120) {
    const e12 = appPt(12), e16 = appPt(16);
    const wedge = [thr, fromB(e16, (active.headingDeg + 90) % 360, 1.2), fromB(e16, (active.headingDeg + 270) % 360, 1.2)];
    ctx.fillStyle = ST.centreFill;
    path(wedge);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = ST.centre;
    ctx.lineWidth = 1.2;
    ctx.setLineDash([6, 5]);
    ctx.beginPath();
    ctx.moveTo(SX(thr), SY(thr));
    ctx.lineTo(SX(e16), SY(e16));
    ctx.stroke();
    ctx.setLineDash([]);
    const u = (active.headingDeg + 90) * D2R;
    for (let d = 2; d <= 14; d += 2) {
      const p = appPt(d), l = d % 4 ? 3 : 6;
      ctx.beginPath();
      ctx.moveTo(SX(p) - Math.sin(u) * l, SY(p) + Math.cos(u) * l);
      ctx.lineTo(SX(p) + Math.sin(u) * l, SY(p) - Math.cos(u) * l);
      ctx.stroke();
    }
    ctx.fillStyle = ST.centre;
    ctx.beginPath();
    ctx.arc(SX(e12), SY(e12), 3.5, 0, 7);
    ctx.fill();
    label(`Join final · RWY ${sc.activeRunway} · 12 NM`, SX(e12) + 9, SY(e12) + 4, ST.sel, F(600, 11.5));
  }

  // ---- airport
  if (s > 40) drawAirportDetail();
  else drawAirportSimple();

  // ---- region labels
  if (sc.layers.labels && s < 120) {
    for (const p of PLACES) {
      if (!p.major && view.range > 40) continue;
      const x = SX(p), y = SY(p);
      if (x < -80 || x > W + 80 || y < -20 || y > H + 20) continue;
      ctx.fillStyle = ST.txt;
      ctx.beginPath();
      ctx.arc(x, y, p.major ? 3 : 2, 0, 7);
      ctx.fill();
      label(p.name, x + 6, y + 4, p.major ? ST.txt : ST.txtMinor, F(p.major ? 600 : 500, p.major ? 13 : 11));
    }
    for (const p of OTHER_AIRPORTS) {
      const x = SX(p), y = SY(p);
      ctx.strokeStyle = ST.txt;
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 8, y);
      ctx.lineTo(x + 8, y);
      ctx.stroke();
      label(`✈ ${p.name}`, x + 10, y - 6, ST.txtMinor, F(500, 11));
    }
    if (view.range < 70 && view.range > 4) {
      for (const p of FIXES) {
        const x = SX(p), y = SY(p);
        ctx.strokeStyle = ST.fix;
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(x, y - 5);
        ctx.lineTo(x + 4.5, y + 3);
        ctx.lineTo(x - 4.5, y + 3);
        ctx.closePath();
        ctx.stroke();
        label(p.name, x + 7, y + 4, ST.fix, FM(500, 10));
      }
      for (const r of RIVERS) {
        const m = r.pts[Math.floor(r.pts.length / 2)];
        label(r.name, SX(m) + 6, SY(m), ST.water, F('italic 500', 11));
      }
      label('Zagros mountains', SX(MOUNTAIN_LABEL), SY(MOUNTAIN_LABEL), ST.msa, F('italic 600', 12.5), 'center');
      label(`min. safe altitude ${MSA_FT.toLocaleString('en-US')} ft`, SX(MOUNTAIN_LABEL), SY(MOUNTAIN_LABEL) + 15, ST.msa, F(500, 10.5), 'center');
    }
  }

  // ---- selected aircraft's taxi route
  const selFlight = sc.flights.find((d) => d.f.callsign === sc.selected);
  if (selFlight && selFlight.f.path.length) {
    ctx.strokeStyle = ST.sel;
    ctx.lineWidth = 2.5;
    ctx.setLineDash([7, 5]);
    ctx.beginPath();
    ctx.moveTo(SX(selFlight), SY(selFlight));
    selFlight.f.path.forEach((p) => ctx.lineTo(SX(p), SY(p)));
    ctx.stroke();
    ctx.setLineDash([]);
    const e = selFlight.f.path[selFlight.f.path.length - 1];
    ctx.fillStyle = ST.sel;
    ctx.beginPath();
    ctx.arc(SX(e), SY(e), 4, 0, 7);
    ctx.fill();
  }

  // ---- traffic
  const hits: ScreenHit[] = [];
  const blocks: Block[] = [];
  const detail = s > 40;
  for (const d of sc.flights) {
    const f = d.f, x = SX(d), y = SY(d);
    hits.push({ callsign: f.callsign, x, y });
    const lvl = sc.alertLevel.get(f.callsign) ?? (f.emergency ? 'a' : undefined);
    let col = isVip(f) ? ST.vip : f.kind === 'arrival' ? ST.arr : f.kind === 'departure' ? ST.dep : f.kind === 'vehicle' ? ST.veh : ST.ovf;
    if (lvl === 'w') col = ST.warn;
    if (lvl === 'a') col = blink < 0.5 ? ST.alert : ST.blockTxt;
    const isSel = sc.selected === f.callsign, isHov = sc.hovered === f.callsign;

    if (f.kind === 'vehicle') {
      if (!detail && !isSel) continue;
      ctx.fillStyle = col;
      rr(x - 5, y - 4, 10, 8, 2);
      ctx.fill();
      ctx.fillStyle = blink < 0.5 ? '#ffb020' : 'transparent';
      ctx.beginPath();
      ctx.arc(x, y - 5, 2, 0, 7);
      ctx.fill();
      if (isSel || isHov || s > 110) label(f.callsign, x + 9, y + 4, sc.incursion ? ST.alert : ST.txtMinor, FM(600, 11));
      continue;
    }

    if (f.track.onGround) {
      if (!detail) {
        if (isSel || isHov) {
          drawPlane(x, y, d.hdg, col, 0.6);
          blocks.push({ d, x, y, col, big: true, ground: true });
        } else {
          ctx.fillStyle = col;
          ctx.beginPath();
          ctx.arc(x, y, 2, 0, 7);
          ctx.fill();
        }
        continue;
      }
      const gs = clamp(s / 230, 0.45, 1.2) * (isHeavy(f) ? 1.35 : 1);
      if (isSel || isHov) {
        ctx.strokeStyle = ST.sel;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(x, y, 13 * Math.max(1, gs), 0, 7);
        ctx.stroke();
      }
      if (f.state === 'Pushback') {
        const t = fromB(d, d.hdg, 0.013);
        ctx.fillStyle = '#f2d000';
        ctx.save();
        ctx.translate(SX(t), SY(t));
        ctx.rotate(d.hdg * D2R);
        ctx.fillRect(-2.5 * gs, -4 * gs, 5 * gs, 8 * gs);
        ctx.restore();
      }
      if (f.state === 'EngineStart') {
        ctx.strokeStyle = ST.warn;
        ctx.lineWidth = 1.5;
        for (const side of [-1, 1]) {
          const e = fromB(d, (d.hdg + 90 * side + 360) % 360, 0.0056 * gs);
          ctx.beginPath();
          ctx.arc(SX(e), SY(e), 4 * gs, sc.time * 8, sc.time * 8 + 4);
          ctx.stroke();
        }
      }
      drawPlane(x, y, d.hdg, col, gs);
      const parked = (f.state === 'OnBlocks' || f.state === 'Boarding') && !isSel && !isHov;
      if (parked) {
        if (s > 110) label(f.callsign, x + 11 * gs + 4, y + 4, ST.txtMinor, FM(500, 10));
      } else blocks.push({ d, x, y, col, big: isSel || isHov, ground: true });
      continue;
    }

    const trail = sc.trails.get(f.callsign) ?? [];
    trail.forEach((t, i) => {
      ctx.fillStyle = col;
      ctx.globalAlpha = ((i + 1) / trail.length) * 0.45;
      ctx.beginPath();
      ctx.arc(SX(t), SY(t), 1.8, 0, 7);
      ctx.fill();
    });
    ctx.globalAlpha = 1;
    if (f.kind !== 'overflight') {
      const v = fromB(d, d.hdg, f.track.groundSpeedKt / 60);
      ctx.strokeStyle = col;
      ctx.globalAlpha = 0.7;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(SX(v), SY(v));
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (isSel || isHov) {
      ctx.strokeStyle = ST.sel;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(x, y, 15, 0, 7);
      ctx.stroke();
      if (isSel) {
        ctx.globalAlpha = 0.25 + 0.25 * Math.sin(blink * Math.PI * 2);
        ctx.beginPath();
        ctx.arc(x, y, 21, 0, 7);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }
    }
    if (lvl === 'a') {
      ctx.strokeStyle = ST.alert;
      ctx.lineWidth = 2;
      ctx.globalAlpha = 0.6;
      ctx.beginPath();
      ctx.arc(x, y, 12 + blink * 10, 0, 7);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (isVip(f)) {
      ctx.strokeStyle = ST.vip;
      ctx.globalAlpha = 0.35;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 13 + blink * 6, 0, 7);
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    drawPlane(x, y, d.hdg, col, isVip(f) ? 1.55 : f.kind === 'overflight' ? 0.85 : isHeavy(f) ? 1.35 : 1.15);
    blocks.push({ d, x, y, col, big: isSel || isHov, ground: false });
  }
  blocks.forEach(dataBlock);
  return hits;

  // ================= helpers that need the frame state =================

  interface Block { d: DisplayFlight; x: number; y: number; col: string; big: boolean; ground: boolean }

  function dataBlock(b: Block) {
    const f = b.d.f;
    const l1 = (isVip(f) ? '★ ' : '') + f.callsign + (isHeavy(f) ? ' H' : '') + (f.emergency ? `  ${f.emergency}` : '');
    const tr = f.track.trend === 'climb' ? '↑' : f.track.trend === 'descend' ? '↓' : '';
    const tgt = Math.abs(f.target.altitudeFt - f.track.altitudeFt) > 150 ? ` ${altShort(f.target.altitudeFt)}` : '';
    const l2 = b.ground ? groundLine(f) : `${altShort(f.track.altitudeFt)} ${tr}${tgt}  ·  ${Math.round(f.track.groundSpeedKt)} kt`;
    const plan = f.plan ? `${f.plan.aircraftType} ${f.plan.origin}→${f.plan.destination}` : 'no flight plan';
    const fin = f.state === 'Final' ? ` · ${Math.hypot(b.d.x - thr.x, b.d.y - thr.y).toFixed(1)} NM` : '';
    const l3 = b.big ? (f.kind === 'overflight' ? `${f.plan?.aircraftType ?? ''} · not our traffic` : plan + fin) : null;
    ctx.font = FM(600, 12);
    const w1 = ctx.measureText(l1).width;
    ctx.font = FM(500, 11);
    const w2 = Math.max(ctx.measureText(l2).width, l3 ? ctx.measureText(l3).width : 0);
    const bw = Math.max(w1, w2) + 16, bh = l3 ? 50 : 36;
    let bx = b.x + 16, by = b.y - bh - 10;
    if (bx + bw > W - 54) bx = b.x - 16 - bw;
    bx = Math.max(8, bx);
    if (by < 50) by = b.y + 12;
    ctx.globalAlpha = f.kind === 'overflight' && !b.big ? 0.75 : 1;
    ctx.strokeStyle = b.col;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(b.x, b.y);
    ctx.lineTo(bx < b.x ? bx + bw : bx, by + bh / 2);
    ctx.stroke();
    rr(bx, by, bw, bh, 6);
    ctx.fillStyle = ST.block;
    ctx.fill();
    ctx.strokeStyle = b.big ? ST.sel : b.col;
    ctx.lineWidth = b.big ? 1.6 : 1;
    ctx.stroke();
    ctx.fillStyle = b.col;
    ctx.fillRect(bx, by + 4, 3, bh - 8);
    ctx.textAlign = 'left';
    ctx.font = FM(600, 12);
    ctx.fillStyle = ST.blockTxt;
    ctx.fillText(l1, bx + 9, by + 15);
    ctx.font = FM(500, 11);
    ctx.globalAlpha *= 0.85;
    ctx.fillText(l2, bx + 9, by + 29);
    if (l3) ctx.fillText(l3, bx + 9, by + 43);
    ctx.globalAlpha = 1;
  }

  function drawAirportSimple() {
    ctx.strokeStyle = ST.apron;
    ctx.lineWidth = Math.max(2, 0.017 * s);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(SX(OLD_RWY[0]), SY(OLD_RWY[0]));
    ctx.lineTo(SX(OLD_RWY[1]), SY(OLD_RWY[1]));
    ctx.stroke();
    ctx.strokeStyle = sc.incursion && blink < 0.5 ? ST.alert : ST.rwy;
    ctx.lineWidth = Math.max(5, 0.04 * s);
    ctx.beginPath();
    ctx.moveTo(SX(end36.threshold), SY(end36.threshold));
    ctx.lineTo(SX(end18.threshold), SY(end18.threshold));
    ctx.stroke();
    for (const e of [end36, end18]) {
      const p = fromB(e.threshold, (e.headingDeg + 180) % 360, 1.3);
      const on = e.id === sc.activeRunway;
      label(e.id, SX(p), SY(p) + 4, on ? ST.sel : ST.txt, FM(700, on ? 13 : 11), 'center');
    }
    if (sc.layers.labels) {
      const p = fromB(end18.threshold, 40, 1.8);
      label('Erbil Intl · ORER', SX(p) + 6, SY(p), ST.txt, F(700, 12.5));
    }
  }

  function drawAirportDetail() {
    const night = sc.theme === 'night';
    const px = 1 / s; // one screen pixel in NM
    const lr = Math.max(0.0011, 1.3 * px);
    const dot = (x: number, y: number, r: number) => ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    const line = (a: XY, b: XY) => {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    };
    const sgn = sc.activeRunway === '36' ? -1 : 1; // approach side, along y
    const thrY = thr.y, endY = -thrY;

    // closed runway 15/33
    ctx.strokeStyle = ST.apron;
    ctx.lineWidth = Math.max(3, 0.016 * s);
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(SX(OLD_RWY[0]), SY(OLD_RWY[0]));
    ctx.lineTo(SX(OLD_RWY[1]), SY(OLD_RWY[1]));
    ctx.stroke();
    if (s > 90) {
      ctx.strokeStyle = ST.txtMinor;
      ctx.lineWidth = 2;
      for (const f of [0.25, 0.75]) {
        const x = SX({ x: OLD_RWY[0].x + (OLD_RWY[1].x - OLD_RWY[0].x) * f, y: 0 });
        const y = SY({ x: 0, y: OLD_RWY[0].y + (OLD_RWY[1].y - OLD_RWY[0].y) * f });
        ctx.beginPath();
        ctx.moveTo(x - 6, y - 6);
        ctx.lineTo(x + 6, y + 6);
        ctx.moveTo(x + 6, y - 6);
        ctx.lineTo(x - 6, y + 6);
        ctx.stroke();
      }
    }

    // ----- world-space drawing (units: NM, y up)
    ctx.save();
    ctx.transform(s, 0, 0, -s, SX(O), SY(O));
    ctx.fillStyle = ST.strip;
    ctx.fillRect(-0.085, -HALF - 0.08, 0.17, 2 * HALF + 0.16);
    ctx.fillStyle = ST.apron2;
    ctx.fillRect(0.4, -0.48, 0.34, 0.96);
    ctx.fillStyle = ST.terminal;
    ctx.fillRect(0.75, -0.46, 0.05, 0.92);
    ctx.fillRect(0.76, 0.52, 0.04, 0.05); // tower
    ctx.strokeStyle = ST.terminal;
    ctx.lineWidth = Math.max(0.005, 2 * px);
    for (const id of STAND_IDS) line({ x: 0.75, y: STANDS[id].y + 0.018 }, { x: 0.69, y: STANDS[id].y + 0.01 });

    // taxiway pavement
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = ST.twy;
    ctx.lineWidth = Math.max(0.0125, 3.5 * px);
    const twyEdges: Array<[XY, XY]> = [];
    twyEdges.push([{ x: TAXIWAY_A_X, y: TAXIWAYS.A1.y }, { x: TAXIWAY_A_X, y: TAXIWAYS.A6.y }]);
    for (const id of HP) twyEdges.push([{ x: 0, y: TAXIWAYS[id].y }, { x: TAXIWAY_A_X, y: TAXIWAYS[id].y }]);
    for (const id of K_LINKS) twyEdges.push([{ x: TAXIWAY_A_X, y: TAXIWAYS[id].y }, TAXIWAYS[id]]);
    twyEdges.push([{ x: TAXIWAYS.K.x, y: -0.42 }, { x: TAXIWAYS.K.x, y: 0.42 }]);
    for (const [a, b] of twyEdges) line(a, b);

    // runway
    ctx.fillStyle = sc.incursion && blink < 0.5 ? ST.alert : ST.rwyFill;
    ctx.fillRect(-0.0205, -HALF - 0.03, 0.041, 2 * HALF + 0.06);
    const lw = Math.max(0.0012, 0.9 * px);
    if (s > 90) {
      ctx.fillStyle = ST.rwyMark;
      for (let y = -HALF + 0.12; y < HALF - 0.12; y += 0.04) ctx.fillRect(-lw / 2, y, lw, 0.02); // centreline
      ctx.fillRect(-0.0185, -HALF, lw, 2 * HALF);
      ctx.fillRect(0.0185 - lw, -HALF, lw, 2 * HALF);
      const bar = Math.max(0.001, 0.6 * px);
      for (const dir of [1, -1]) {
        const y0 = dir > 0 ? -HALF + 0.006 : HALF - 0.028; // threshold piano keys
        for (let k = 0; k < 8; k++) {
          const v = 0.0025 + k * 0.002;
          ctx.fillRect(v, y0, bar, 0.022);
          ctx.fillRect(-v - bar, y0, bar, 0.022);
        }
        const ap = dir > 0 ? -HALF + 0.2 : HALF - 0.23; // aiming point
        ctx.fillRect(0.004, ap, 0.003, 0.03);
        ctx.fillRect(-0.007, ap, 0.003, 0.03);
        for (let z = 1; z <= 3; z++) {
          const tz = dir > 0 ? -HALF + 0.2 + z * 0.08 : HALF - 0.23 - z * 0.08;
          ctx.fillRect(0.005, tz, 0.0015, 0.012);
          ctx.fillRect(-0.0065, tz, 0.0015, 0.012);
        }
      }
      // yellow taxiway centrelines + stand lead-in lines
      ctx.strokeStyle = ST.twyLine;
      ctx.lineWidth = Math.max(0.0008, 0.9 * px);
      for (const [a, b] of twyEdges) line(a, b);
      for (const id of STAND_IDS) {
        const st = STANDS[id];
        line({ x: TAXIWAYS.K.x, y: st.y }, { x: st.x + 0.008, y: st.y });
        line({ x: st.x + 0.008, y: st.y - 0.008 }, { x: st.x + 0.008, y: st.y + 0.008 });
      }
      // runway-holding markings on each connector
      ctx.fillStyle = ST.twyLine;
      for (const id of HP) {
        const y = TAXIWAYS[id].y, x = TAXIWAYS[id].x + 0.008, hw = 0.008;
        ctx.fillRect(x - 0.0015, y - hw, lw, 2 * hw);
        ctx.fillRect(x - 0.003, y - hw, lw, 2 * hw);
        for (let t = -hw; t < hw; t += 0.004) {
          ctx.fillRect(x - 0.0055, y + t, lw, 0.002);
          ctx.fillRect(x - 0.007, y + t, lw, 0.002);
        }
      }
    }

    // stop bars (red) / lead-on lights (green) from the backend
    if (s > 60) {
      for (const id of HP) {
        const state = sc.runway?.stopBars?.[id];
        if (!state) continue;
        const y = TAXIWAYS[id].y, x = TAXIWAYS[id].x - 0.01;
        if (state === 'red') {
          ctx.fillStyle = '#ff3046';
          for (let t = -0.008; t <= 0.0081; t += 0.0027) dot(x, y + t, lr * 1.15);
        } else {
          ctx.fillStyle = '#46e08a';
          for (let v = x; v > 0.003; v -= 0.008) dot(v, y, lr);
        }
      }
    }

    // night lighting
    if (night && s > 60) {
      ctx.fillStyle = 'rgba(255,244,214,.95)';
      for (let y = -HALF; y <= HALF + 0.001; y += 0.033) {
        dot(0.0215, y, lr);
        dot(-0.0215, y, lr);
      }
      ctx.fillStyle = '#46e08a';
      for (let x = -0.02; x <= 0.0201; x += 0.004) dot(x, thrY, lr);
      ctx.fillStyle = '#ff3b4f';
      for (let x = -0.02; x <= 0.0201; x += 0.004) dot(x, endY, lr);
      ctx.fillStyle = 'rgba(70,224,138,.75)';
      for (const [a, b] of twyEdges) {
        if (a.x === 0) continue; // connectors start on the runway
        const L = Math.hypot(b.x - a.x, b.y - a.y);
        for (let t = 0; t < L; t += 0.025) dot(a.x + ((b.x - a.x) * t) / L, a.y + ((b.y - a.y) * t) / L, lr * 0.8);
      }
      ctx.fillStyle = 'rgba(80,140,255,.8)';
      for (let y = -HALF + 0.02; y < HALF; y += 0.05) {
        dot(TAXIWAY_A_X + 0.009, y, lr * 0.8);
        dot(TAXIWAY_A_X - 0.009, y, lr * 0.8);
      }
    }

    // approach lights + "rabbit", PAPI, ILS antennas
    if (s > 40) {
      ctx.fillStyle = night ? 'rgba(255,238,200,.9)' : 'rgba(70,70,70,.55)';
      const bw = Math.max(0.0022, 1.4 * px);
      for (let k = 1; k <= 30; k++) ctx.fillRect(-0.004, thrY + sgn * k * 0.0162 - bw / 2, 0.008, bw);
      ctx.fillRect(-0.016, thrY + sgn * 0.162 - bw / 2, 0.032, bw);
      const k = 30 - Math.floor(((sc.time * 2) % 1) * 30), yr = thrY + sgn * k * 0.0162;
      ctx.fillStyle = 'rgba(255,255,255,.35)';
      ctx.beginPath();
      ctx.arc(0, yr, Math.max(0.006, 7 * px), 0, 7);
      ctx.fill();
      ctx.fillStyle = '#fff';
      ctx.beginPath();
      ctx.arc(0, yr, Math.max(0.003, 3 * px), 0, 7);
      ctx.fill();

      // PAPI: 4 lights left of the touchdown zone, driven by the nearest aircraft on final
      const yP = thrY - sgn * 0.16, side = sgn; // left of the landing direction
      let whites = 2;
      let best: DisplayFlight | null = null, bestD = 12;
      for (const d of sc.flights) {
        if (d.f.state !== 'Final') continue;
        const dist = Math.hypot(d.x - thr.x, d.y - thr.y);
        if (dist < bestD) { bestD = dist; best = d; }
      }
      if (best) {
        const dev = best.f.track.altitudeFt - (ELEV + GLIDESLOPE_FT_PER_NM * bestD);
        whites = dev > 220 ? 4 : dev > 80 ? 3 : dev > -80 ? 2 : dev > -220 ? 1 : 0;
      }
      for (let q = 0; q < 4; q++) {
        ctx.fillStyle = q >= 4 - whites ? '#ffffff' : '#ff3046';
        ctx.beginPath();
        ctx.arc(side * (0.03 + q * 0.006), yP, Math.max(0.0018, 2.2 * px), 0, 7);
        ctx.fill();
      }
      ctx.fillStyle = ST.txtMinor;
      ctx.fillRect(-0.02, endY - sgn * 0.17 - 0.002, 0.04, 0.004); // localizer
      ctx.fillRect(-sgn * 0.07 - 0.004, thrY - sgn * 0.17 - 0.004, 0.008, 0.008); // glide slope
    }
    ctx.restore();

    // ----- screen-space text: runway numbers, signs, stands, windsocks
    const num = (txt: string, y: number, rot: number) => {
      ctx.save();
      ctx.translate(SX({ x: 0, y: 0 }), SY({ x: 0, y }));
      ctx.rotate(rot);
      ctx.font = FM(700, Math.max(10, 0.03 * s));
      ctx.textAlign = 'center';
      ctx.fillStyle = txt === sc.activeRunway ? ST.sel : ST.rwyMark;
      ctx.fillText(txt, 0, 0);
      ctx.restore();
    };
    if (s > 60) {
      num('36', -HALF + 0.06, 0);
      num('18', HALF - 0.06, Math.PI);
    }
    if (s > 110) {
      const sign = (t: string, x: number, y: number, bg: string, fg: string) => {
        ctx.font = FM(700, 10);
        const w = ctx.measureText(t).width + 8;
        rr(x, y - 7, w, 14, 2);
        ctx.fillStyle = bg;
        ctx.fill();
        ctx.strokeStyle = fg;
        ctx.lineWidth = 1;
        ctx.stroke();
        ctx.fillStyle = fg;
        ctx.fillText(t, x + 4, y + 4);
        return w;
      };
      const depHp = active.holdingPoints[0];
      for (const id of HP) {
        const p = { x: TAXIWAYS[id].x + 0.02, y: TAXIWAYS[id].y + 0.014 };
        const w = sign(id, SX(p), SY(p), '#111', '#f2d000');
        if (id === depHp) sign(sc.activeRunway === '36' ? '36-18' : '18-36', SX(p) + w + 3, SY(p), '#c8102e', '#fff');
      }
      for (const id of ['K1', 'K2']) {
        const p = { x: TAXIWAYS[id].x - 0.1, y: TAXIWAYS[id].y + 0.02 };
        sign(id, SX(p), SY(p), '#111', '#f2d000');
      }
      STAND_IDS.forEach((id, i) => {
        const st = STANDS[id];
        label(String(i + 1), SX({ x: st.x - 0.03, y: 0 }), SY({ x: 0, y: st.y }) + 4, ST.twyLine, FM(700, 11), 'center');
      });
      label('Passenger terminal', SX({ x: 0.83, y: 0 }), SY({ x: 0, y: 0 }) + 4, ST.txt, F(600, 12));
      label('TWR', SX({ x: 0.82, y: 0 }), SY({ x: 0, y: 0.545 }) + 4, ST.txt, FM(700, 11));
      label('TWY A', SX({ x: TAXIWAY_A_X + 0.012, y: 0 }) + 2, SY({ x: 0, y: -0.55 }), ST.twyLine, FM(600, 10));
      label('K', SX({ x: TAXIWAYS.K.x, y: 0 }) - 14, SY({ x: 0, y: 0.45 }) + 4, ST.twyLine, FM(700, 11));
    }
    if (s > 60) {
      const sock = (p: XY) => {
        const x = SX(p), y = SY(p), L = 12 + 14 * Math.min(1, sc.wind.speedKt / 15);
        const to = (sc.wind.directionDeg + 180) * D2R, dx = Math.sin(to), dy = -Math.cos(to), fl = Math.sin(sc.time * 7) * 1.6;
        ctx.lineCap = 'butt';
        for (let k = 0; k < 5; k++) {
          ctx.strokeStyle = k % 2 ? '#ffffff' : '#ff7a1a';
          ctx.lineWidth = 5 - k * 0.7;
          const f0 = k / 5, f1 = (k + 1) / 5;
          ctx.beginPath();
          ctx.moveTo(x + dx * L * f0 - dy * fl * f0, y + dy * L * f0 + dx * fl * f0);
          ctx.lineTo(x + dx * L * f1 - dy * fl * f1, y + dy * L * f1 + dx * fl * f1);
          ctx.stroke();
        }
        ctx.fillStyle = ST.txt;
        ctx.beginPath();
        ctx.arc(x, y, 2.2, 0, 7);
        ctx.fill();
      };
      sock({ x: -0.07, y: -HALF + 0.18 });
      sock({ x: -0.07, y: HALF - 0.18 });
      if (sc.layers.labels) {
        const p = { x: 0.25, y: HALF + 0.12 };
        label('Erbil International · ORER', SX(p), SY(p), ST.txt, F(700, 13));
      }
    }
  }
}

/** One-line status for aircraft on the ground. */
export function groundLine(f: Flight): string {
  const spd = `${Math.round(f.track.groundSpeedKt)} kt`;
  switch (f.state) {
    case 'Boarding': return 'boarding · needs IFR clearance';
    case 'Cleared': return 'cleared · ready for push';
    case 'Pushback': return 'pushback';
    case 'EngineStart': return 'starting engines';
    case 'Taxi': return `taxi → ${f.holdingPoint ?? 'holding point'} · ${spd}`;
    case 'HoldingPoint': return `holding ${f.holdingPoint ?? ''} · ready`;
    case 'LinedUp': return `lined up RWY ${f.runway ?? ''}`;
    case 'TakeOffRoll': return `take-off roll · ${spd}`;
    case 'Landed': return `rollout · ${spd}`;
    case 'Vacated': return 'vacated · needs taxi';
    case 'TaxiIn': return `taxi in · ${spd}`;
    case 'OnBlocks': return 'parked · turnaround';
    default: return f.state;
  }
}
