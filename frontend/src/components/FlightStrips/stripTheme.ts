import type { StripTheme } from './types';

interface Colours {
  bg: string;
  panel: string;
  panelSelected: string;
  border: string;
  text: string;
  muted: string;
  arrival: string;
  departure: string;
  good: string;
  warn: string;
  danger: string;
  select: string;
}

const COLOURS: Record<StripTheme, Colours> = {
  night: {
    bg: '#0b1218', panel: '#111d27', panelSelected: '#17303f', border: '#1d3a4a', text: '#cfe8f3', muted: '#7f9fb2',
    arrival: '#4fc3f7', departure: '#81c784', good: '#66bb6a', warn: '#ffb300', danger: '#ff5252', select: '#cfe8f3',
  },
  day: {
    bg: '#f4f6f8', panel: '#ffffff', panelSelected: '#e3eef5', border: '#c5d3dc', text: '#1c2b33', muted: '#5f7686',
    arrival: '#0277bd', departure: '#2e7d32', good: '#2e7d32', warn: '#ef6c00', danger: '#c62828', select: '#1c2b33',
  },
};

const MONO = 'ui-monospace, Menlo, Consolas, "Courier New", monospace';

/** The stylesheet for the strips, written as a string so hover and focus styles work without a CSS file. */
export function buildCss(theme: StripTheme): string {
  const c = COLOURS[theme];
  const r = `.zs-${theme}`;
  return `
${r}{background:${c.bg};color:${c.text};font-family:${MONO};font-size:12px;box-sizing:border-box;height:100%;min-height:0;overflow-y:auto;padding:8px}
${r} .zs-title{display:flex;justify-content:space-between;margin:4px 2px 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${c.muted}}
${r} .zs-list{list-style:none;margin:0 0 14px;padding:0}
${r} .zs-list li{margin:0 0 6px}
${r} .zs-empty{padding:8px;border:1px dashed ${c.border};border-radius:4px;color:${c.muted}}
${r} .zs-strip{display:flex;width:100%;padding:0;text-align:left;font:inherit;color:inherit;background:${c.panel};border:1px solid ${c.border};border-radius:4px;cursor:pointer;overflow:hidden}
${r} .zs-strip:hover{border-color:${c.muted}}
${r} .zs-strip:focus-visible{outline:2px solid ${c.select};outline-offset:1px}
${r} .zs-strip[aria-pressed="true"]{background:${c.panelSelected};box-shadow:0 0 0 2px ${c.select}}
${r} .zs-bar{flex:0 0 5px}
${r} .zs-bar[data-kind="ARRIVAL"]{background:${c.arrival}}
${r} .zs-bar[data-kind="DEPARTURE"]{background:${c.departure}}
${r} .zs-strip[data-alert="true"] .zs-bar{background:${c.warn}}
${r} .zs-strip[data-emergency="true"] .zs-bar{background:${c.danger}}
${r} .zs-strip[data-emergency="true"]{border-color:${c.danger}}
${r} .zs-body{flex:1;min-width:0;padding:6px 8px}
${r} .zs-row{display:flex;align-items:baseline}
${r} .zs-row > * + *{margin-left:8px}
${r} .zs-row + .zs-row{margin-top:3px}
${r} .zs-callsign{font-weight:700;font-size:14px}
${r} .zs-muted{color:${c.muted}}
${r} .zs-spacer{flex:1}
${r} .zs-badge{padding:1px 6px;border:1px solid currentColor;border-radius:3px;font-size:11px;font-weight:700;white-space:nowrap}
${r} .zs-badge[data-tone="good"]{color:${c.good}}
${r} .zs-badge[data-tone="warn"]{color:${c.warn}}
${r} .zs-badge[data-tone="danger"]{color:${c.danger}}
${r} .zs-badge[data-tone="neutral"]{color:${c.muted}}
`;
}
