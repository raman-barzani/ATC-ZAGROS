import { useCallback, useEffect, useRef, useState } from 'react';
import type { CSSProperties, PointerEvent as ReactPointerEvent } from 'react';
import { PALETTES, drawScope, trackScreenPositions } from './drawScope';
import { clampZoom, distanceNm, hitTest, pxPerNm, toNm, zoomAt } from './radarMath';
import type { Nm, View } from './radarMath';
import type { RadarScopeProps } from './types';

const MAX_TRAIL_POINTS = 8;
/** A new trail dot is recorded after the aircraft has moved this far (NM), so trails stay visible at full range. */
const TRAIL_SPACING_NM = 0.25;
const CLICK_RADIUS_PX = 14;
const DRAG_THRESHOLD_PX = 4;
const BUTTON_ZOOM_FACTOR = 1.4;

interface ViewState {
  zoom: number;
  pan: Nm;
}

const HOME: ViewState = { zoom: 1, pan: { x: 0, y: 0 } };

export function RadarScope({
  tracks,
  airport,
  alerts = [],
  terrain = [],
  selectedCallsign = null,
  onSelect,
  rangeNm = 60,
  ringSpacingNm = 10,
  showRings = true,
  showLabels = true,
  showTerrain = true,
  theme = 'night',
  className,
}: RadarScopeProps) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const trailsRef = useRef<Map<string, Nm[]>>(new Map());
  const sizeRef = useRef({ w: 0, h: 0 });
  const dragRef = useRef<{ x: number; y: number; pan: Nm; moved: boolean } | null>(null);

  const [size, setSize] = useState({ w: 0, h: 0 });
  const [viewState, setViewState] = useState<ViewState>(HOME);

  const makeView = useCallback(
    (vs: ViewState, w: number, h: number): View => ({ widthPx: w, heightPx: h, rangeNm, zoom: vs.zoom, pan: vs.pan }),
    [rangeNm],
  );

  // Keep the canvas the same size as its container.
  useEffect(() => {
    const wrap = wrapRef.current;
    if (!wrap) return;
    const update = () => {
      const w = Math.floor(wrap.clientWidth);
      const h = Math.floor(wrap.clientHeight);
      sizeRef.current = { w, h };
      setSize({ w, h });
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(wrap);
    return () => observer.disconnect();
  }, []);

  // Wheel zoom needs a non-passive listener so the page does not scroll at the same time.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const anchor = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      const factor = Math.exp(-e.deltaY * 0.0015);
      setViewState((prev) => {
        const { w, h } = sizeRef.current;
        return zoomAt(makeView(prev, w, h), factor, anchor);
      });
    };
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', onWheel);
  }, [makeView]);

  // Redraw whenever the data, size or view changes.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || size.w === 0 || size.h === 0) return;
    const dpr = window.devicePixelRatio || 1;
    const targetW = Math.round(size.w * dpr);
    const targetH = Math.round(size.h * dpr);
    if (canvas.width !== targetW || canvas.height !== targetH) {
      canvas.width = targetW;
      canvas.height = targetH;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Update the short trail behind each aircraft.
    const trails = trailsRef.current;
    const present = new Set<string>();
    for (const t of tracks) {
      present.add(t.callsign);
      const nm = toNm(t.position, airport.arp);
      const trail = trails.get(t.callsign) ?? [];
      const last = trail[trail.length - 1];
      if (!last || distanceNm(last, nm) >= TRAIL_SPACING_NM) {
        trail.push(nm);
        if (trail.length > MAX_TRAIL_POINTS) trail.shift();
      }
      trails.set(t.callsign, trail);
    }
    for (const key of Array.from(trails.keys())) if (!present.has(key)) trails.delete(key);

    drawScope(ctx, {
      view: makeView(viewState, size.w, size.h),
      palette: PALETTES[theme],
      airport,
      tracks,
      trails,
      alerts,
      terrain,
      selectedCallsign,
      ringSpacingNm,
      showRings,
      showLabels,
      showTerrain,
    });
  }, [
    tracks, airport, alerts, terrain, selectedCallsign, ringSpacingNm,
    showRings, showLabels, showTerrain, theme, size, viewState, makeView,
  ]);

  const onPointerDown = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { x: e.clientX, y: e.clientY, pan: viewState.pan, moved: false };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    if (!drag) return;
    const dx = e.clientX - drag.x;
    const dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < DRAG_THRESHOLD_PX) return;
    drag.moved = true;
    const s = pxPerNm(makeView(viewState, size.w, size.h));
    // Dragging the map right moves the centre west; dragging down moves the centre north.
    setViewState((prev) => ({ ...prev, pan: { x: drag.pan.x - dx / s, y: drag.pan.y + dy / s } }));
  };

  const onPointerUp = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag || drag.moved) return;
    // A click without dragging: select the nearest aircraft, or clear the selection.
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const positions = trackScreenPositions({ tracks, airport, view: makeView(viewState, size.w, size.h) });
    const index = hitTest(positions, x, y, CLICK_RADIUS_PX);
    onSelect?.(index >= 0 ? tracks[index].callsign : null);
  };

  const zoomFromButton = (factor: number) => {
    setViewState((prev) => {
      const { w, h } = sizeRef.current;
      return zoomAt(makeView(prev, w, h), factor, { x: w / 2, y: h / 2 });
    });
  };

  const wrapStyle: CSSProperties = { position: 'relative', width: '100%', height: '100%', minHeight: 300, overflow: 'hidden' };
  const canvasStyle: CSSProperties = { display: 'block', width: '100%', height: '100%', touchAction: 'none', cursor: 'crosshair' };
  const buttonBar: CSSProperties = { position: 'absolute', top: 8, right: 8, display: 'flex', flexDirection: 'column', gap: 4 };
  const buttonStyle: CSSProperties = {
    width: 30, height: 30, border: '1px solid #4a7890', borderRadius: 4, cursor: 'pointer',
    background: theme === 'night' ? '#10202b' : '#ffffff', color: theme === 'night' ? '#cfe8f3' : '#1c2b33', fontSize: 16, lineHeight: 1,
  };

  return (
    <div ref={wrapRef} className={className} style={wrapStyle}>
      <canvas
        ref={canvasRef}
        style={canvasStyle}
        role="img"
        aria-label={`Radar scope showing ${tracks.length} aircraft`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={() => { dragRef.current = null; }}
      />
      <div style={buttonBar}>
        <button type="button" style={buttonStyle} aria-label="Zoom in" onClick={() => zoomFromButton(BUTTON_ZOOM_FACTOR)}>+</button>
        <button type="button" style={buttonStyle} aria-label="Zoom out" onClick={() => zoomFromButton(1 / BUTTON_ZOOM_FACTOR)}>−</button>
        <button type="button" style={buttonStyle} aria-label="Reset view" onClick={() => setViewState({ zoom: clampZoom(1), pan: { x: 0, y: 0 } })}>⌂</button>
      </div>
    </div>
  );
}

export default RadarScope;
