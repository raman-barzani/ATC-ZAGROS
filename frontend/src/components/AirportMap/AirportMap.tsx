// The ZAGROS map: shaded relief of the Erbil region, the terminal area and a
// detailed airport surface, with the live traffic from the backend drawn on top.
// Positions arrive about once a second; the map glides each aircraft between
// updates so movement looks smooth.

import { useEffect, useRef, useState } from 'react';
import type { ReactNode } from 'react';
import type { Alert, Snapshot } from '../../../../shared/apiTypes';
import { drawMap } from './drawMap';
import type { DisplayFlight, MapTheme, MapView, ScreenHit } from './drawMap';
import type { XY } from './mapData';

const MAX_TRAIL = 8;
const TRAIL_SPACING_NM = 0.25;

export const VIEWS = {
  region: { range: 60, cx: 0, cy: 0, label: 'Region' },
  terminal: { range: 32, cx: 0, cy: -2, label: 'Terminal' },
  airport: { range: 1.7, cx: 0.25, cy: 0, label: 'Airport' },
} as const;
export type ViewName = keyof typeof VIEWS;

interface Props {
  snapshot: Snapshot | null;
  selected: string | null;
  onSelect: (callsign: string | null) => void;
  theme: MapTheme;
  /** Floating card shown next to the selected aircraft. */
  card?: ReactNode;
  children?: ReactNode;
}

const lerpAngle = (a: number, b: number, t: number) => a + ((((b - a) % 360) + 540) % 360 - 180) * t;

function alertLevels(alerts: Alert[]): Map<string, 'a' | 'w'> {
  const m = new Map<string, 'a' | 'w'>();
  for (const a of alerts) {
    if (a.status !== 'active') continue;
    const lvl = a.severity === 'alert' || a.type === 'STCA' || a.type === 'MSAW' || a.type === 'RIMCAS' ? 'a' : 'w';
    for (const cs of a.callsigns) if (m.get(cs) !== 'a') m.set(cs, lvl);
  }
  return m;
}

export function AirportMap({ snapshot, selected, onSelect, theme, card, children }: Props) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const [preset, setPreset] = useState<ViewName | null>('terminal');
  const [layers, setLayers] = useState({ terrain: true, labels: true, rings: true });

  // Everything the animation loop reads lives in refs, so React re-renders never restart it.
  const live = useRef({
    snapshot,
    selected,
    theme,
    layers,
    hovered: null as string | null,
    view: { ...VIEWS.terminal } as MapView, // current (animated)
    target: { ...VIEWS.terminal } as MapView, // where the view is heading
    prev: new Map<string, { x: number; y: number; hdg: number }>(),
    cur: new Map<string, { x: number; y: number; hdg: number }>(),
    shown: new Map<string, { x: number; y: number; hdg: number }>(),
    recvAt: 0,
    interval: 1000,
    trails: new Map<string, XY[]>(),
    hits: [] as ScreenHit[],
    size: { w: 0, h: 0 },
  });
  live.current.selected = selected;
  live.current.theme = theme;
  live.current.layers = layers;

  // New snapshot: start gliding from where each aircraft is drawn now to the new position.
  useEffect(() => {
    const L = live.current;
    L.snapshot = snapshot;
    if (!snapshot) return;
    const now = performance.now();
    if (L.recvAt) L.interval = Math.min(2000, Math.max(250, now - L.recvAt));
    L.recvAt = now;
    L.prev = new Map(L.shown);
    L.cur = new Map(snapshot.flights.map((f) => [f.callsign, { x: f.track.x, y: f.track.y, hdg: f.track.headingDeg }]));
    for (const f of snapshot.flights) {
      if (f.track.onGround) {
        L.trails.delete(f.callsign);
        continue;
      }
      const t = L.trails.get(f.callsign) ?? [];
      const last = t[t.length - 1];
      if (!last || Math.hypot(f.track.x - last.x, f.track.y - last.y) >= TRAIL_SPACING_NM) {
        t.push({ x: f.track.x, y: f.track.y });
        if (t.length > MAX_TRAIL) t.shift();
      }
      L.trails.set(f.callsign, t);
    }
    for (const cs of Array.from(L.trails.keys())) if (!L.cur.has(cs)) L.trails.delete(cs);
  }, [snapshot]);

  // Selecting an aircraft that is off-screen (e.g. from a flight strip) brings it into view.
  useEffect(() => {
    if (!selected) return;
    const L = live.current;
    const f = L.snapshot?.flights.find((x) => x.callsign === selected);
    const hit = L.hits.find((h) => h.callsign === selected);
    if (!f) return;
    const { w, h } = L.size;
    const off = !hit || hit.x < 60 || hit.y < 70 || hit.x > w - 60 || hit.y > h - 60;
    const groundTooFar = f.track.onGround && L.target.range > 6;
    if (off || groundTooFar) {
      L.target = groundTooFar ? { range: 1.4, cx: f.track.x, cy: f.track.y } : { ...L.target, cx: f.track.x, cy: f.track.y };
      setPreset(null);
    }
  }, [selected]);

  // Canvas size follows its container.
  useEffect(() => {
    const wrap = wrapRef.current, canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    const resize = () => {
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      const w = wrap.clientWidth, h = wrap.clientHeight;
      live.current.size = { w, h };
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    return () => ro.disconnect();
  }, []);

  // Animation loop.
  useEffect(() => {
    let raf = 0;
    const frame = () => {
      raf = requestAnimationFrame(frame);
      const L = live.current, canvas = canvasRef.current;
      if (!canvas || !L.size.w) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const dpr = canvas.width / L.size.w;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const v = L.view, t = L.target;
      v.range += (t.range - v.range) * 0.16;
      v.cx += (t.cx - v.cx) * 0.16;
      v.cy += (t.cy - v.cy) * 0.16;

      const now = performance.now();
      const k = Math.min(1, (now - L.recvAt) / L.interval);
      const flights: DisplayFlight[] = [];
      const shown = new Map<string, { x: number; y: number; hdg: number }>();
      for (const f of L.snapshot?.flights ?? []) {
        const to = L.cur.get(f.callsign)!;
        const from = L.prev.get(f.callsign) ?? to;
        const jump = Math.hypot(to.x - from.x, to.y - from.y) > 8; // e.g. a scenario reset: no gliding
        const p = jump
          ? to
          : { x: from.x + (to.x - from.x) * k, y: from.y + (to.y - from.y) * k, hdg: (lerpAngle(from.hdg, to.hdg, k) + 360) % 360 };
        shown.set(f.callsign, p);
        flights.push({ f, ...p });
      }
      L.shown = shown;
      const snap = L.snapshot;
      const rimcas = !!snap?.alerts.some((a) => a.status === 'active' && a.type === 'RIMCAS');
      L.hits = drawMap(ctx, {
        w: L.size.w,
        h: L.size.h,
        view: v,
        theme: L.theme,
        time: now / 1000,
        flights,
        trails: L.trails,
        selected: L.selected,
        hovered: L.hovered,
        alertLevel: alertLevels(snap?.alerts ?? []),
        activeRunway: snap?.recommendedRunway.runway ?? '36',
        wind: snap?.wind ?? { directionDeg: 340, speedKt: 8 },
        weather: snap?.weather ?? [],
        runway: snap?.runways[0],
        incursion: rimcas,
        layers: L.layers,
      });

      // Keep the command card beside the selected aircraft.
      const el = cardRef.current;
      const hit = L.hits.find((h) => h.callsign === L.selected);
      if (el) {
        if (!hit) el.style.visibility = 'hidden';
        else {
          const cw = el.offsetWidth, ch = el.offsetHeight, { w, h } = L.size;
          let x = hit.x + 28, y = hit.y - ch / 2;
          if (x + cw > w - 52) x = hit.x - 28 - cw;
          x = Math.max(8, Math.min(w - cw - 8, x));
          y = Math.max(58, Math.min(h - ch - 8, y));
          el.style.transform = `translate(${Math.round(x)}px, ${Math.round(y)}px)`;
          el.style.visibility = 'visible';
        }
      }
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, []);

  // ---------- interaction ----------
  const drag = useRef<{ x: number; y: number; cx: number; cy: number; moved: boolean } | null>(null);
  const pxPerNm = () => {
    const { w, h } = live.current.size;
    return Math.min(w, h) / 2 / live.current.target.range;
  };
  const nearest = (x: number, y: number, r: number) => {
    let best: string | null = null, bd = r;
    for (const h of live.current.hits) {
      const d = Math.hypot(h.x - x, h.y - y);
      if (d < bd) { bd = d; best = h.callsign; }
    }
    return best;
  };
  const localXY = (e: { clientX: number; clientY: number }) => {
    const r = canvasRef.current!.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const zoomBy = (factor: number, at?: { x: number; y: number }) => {
    const L = live.current, t = L.target, { w, h } = L.size;
    const a = at ?? { x: w / 2, y: h / 2 };
    const s0 = Math.min(w, h) / 2 / t.range;
    const wx = t.cx + (a.x - w / 2) / s0, wy = t.cy - (a.y - h / 2) / s0;
    const range = Math.max(0.35, Math.min(80, t.range / factor));
    const s1 = Math.min(w, h) / 2 / range;
    L.target = { range, cx: wx - (a.x - w / 2) / s1, cy: wy + (a.y - h / 2) / s1 };
    setPreset(null);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      zoomBy(Math.exp(-e.deltaY * 0.0015), localXY(e));
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, []);

  const goTo = (name: ViewName) => {
    live.current.target = { ...VIEWS[name] };
    setPreset(name);
  };
  const follow = () => {
    const f = live.current.snapshot?.flights.find((x) => x.callsign === selected);
    if (!f) return;
    live.current.target = { range: f.track.onGround ? 1.2 : 12, cx: f.track.x, cy: f.track.y };
    setPreset(null);
  };

  const flights = snapshot?.flights ?? [];
  const sel = flights.find((f) => f.callsign === selected);

  return (
    <div className="map" ref={wrapRef}>
      <canvas
        ref={canvasRef}
        role="img"
        aria-label={`Map of the Erbil area with ${flights.length} aircraft`}
        onPointerDown={(e) => {
          if (e.button !== 0) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          const t = live.current.target;
          drag.current = { x: e.clientX, y: e.clientY, cx: t.cx, cy: t.cy, moved: false };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (d) {
            const dx = e.clientX - d.x, dy = e.clientY - d.y;
            if (!d.moved && Math.hypot(dx, dy) < 4) return;
            d.moved = true;
            const s = pxPerNm();
            live.current.target = { ...live.current.target, cx: d.cx - dx / s, cy: d.cy + dy / s };
            live.current.view.cx = live.current.target.cx;
            live.current.view.cy = live.current.target.cy;
            setPreset(null);
            return;
          }
          const p = localXY(e);
          const h = nearest(p.x, p.y, 18);
          live.current.hovered = h;
          e.currentTarget.style.cursor = h ? 'pointer' : 'crosshair';
        }}
        onPointerUp={(e) => {
          const d = drag.current;
          drag.current = null;
          if (!d || d.moved) return;
          const p = localXY(e);
          onSelect(nearest(p.x, p.y, 20));
        }}
        onPointerLeave={() => { live.current.hovered = null; }}
        onDoubleClick={(e) => zoomBy(2, localXY(e))}
      />

      <div className="map-tools">
        <div className="seg">
          {(Object.keys(VIEWS) as ViewName[]).map((n) => (
            <button key={n} className={preset === n ? 'on' : ''} onClick={() => goTo(n)}>{VIEWS[n].label}</button>
          ))}
        </div>
        <div className="seg">
          {(['terrain', 'labels', 'rings'] as const).map((k) => (
            <button key={k} className={layers[k] ? 'on' : ''} onClick={() => setLayers({ ...layers, [k]: !layers[k] })}>
              {k[0].toUpperCase() + k.slice(1)}
            </button>
          ))}
        </div>
        {sel && (
          <div className="seg">
            <button onClick={follow}>Find {sel.callsign}</button>
          </div>
        )}
        {children}
      </div>

      <div className="map-zoom">
        <button aria-label="Zoom in" onClick={() => zoomBy(1.6)}>+</button>
        <button aria-label="Zoom out" onClick={() => zoomBy(1 / 1.6)}>−</button>
        <button aria-label="Reset view" onClick={() => goTo('terminal')}>⌂</button>
      </div>

      <div className="map-legend">
        <span><i style={{ background: 'var(--arr)' }} />Arrival</span>
        <span><i style={{ background: 'var(--dep)' }} />Departure</span>
        <span><i style={{ background: '#7f979f' }} />Overflight</span>
        <span><i style={{ background: '#c9a2ff' }} />VIP</span>
        <span><i style={{ background: 'var(--bad)' }} />Alert</span>
      </div>

      {!selected && flights.length > 0 && <div className="map-hint">Click an aircraft to give it instructions</div>}

      <div ref={cardRef} className="qc-wrap" style={{ visibility: 'hidden' }}>
        {sel && card}
      </div>
    </div>
  );
}

export default AirportMap;
