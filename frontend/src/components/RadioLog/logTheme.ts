import type { LogTheme } from './types';

interface Colours {
  bg: string;
  panel: string;
  panelSelected: string;
  border: string;
  text: string;
  muted: string;
  controller: string;
  pilot: string;
  select: string;
}

// Same colours as the flight strips, alert panel and radar scope, so the screens match (NFR-05 Night and Day modes).
const COLOURS: Record<LogTheme, Colours> = {
  night: {
    bg: '#0b1218', panel: '#111d27', panelSelected: '#17303f', border: '#1d3a4a', text: '#cfe8f3', muted: '#7f9fb2',
    controller: '#4fc3f7', pilot: '#81c784', select: '#cfe8f3',
  },
  day: {
    bg: '#f4f6f8', panel: '#ffffff', panelSelected: '#e3eef5', border: '#c5d3dc', text: '#1c2b33', muted: '#5f7686',
    controller: '#0277bd', pilot: '#2e7d32', select: '#1c2b33',
  },
};

const MONO = 'ui-monospace, Menlo, Consolas, "Courier New", monospace';

/** The stylesheet for the radio log, as a string so hover and focus styles work without a CSS file. */
export function buildCss(theme: LogTheme): string {
  const c = COLOURS[theme];
  const r = `.zl-${theme}`;
  return `
${r}{background:${c.bg};color:${c.text};font-family:${MONO};font-size:12px;box-sizing:border-box;height:100%;min-height:0;display:flex;flex-direction:column;padding:8px}
${r} .zl-head{display:flex;align-items:center;margin:4px 2px 8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${c.muted}}
${r} .zl-spacer{flex:1}
${r} .zl-filters{display:flex;gap:6px;margin:0 0 8px}
${r} .zl-search,${r} .zl-freq{box-sizing:border-box;padding:6px 8px;font:inherit;color:${c.text};background:${c.panel};border:1px solid ${c.border};border-radius:4px}
${r} .zl-search{flex:1;min-width:0;text-transform:uppercase}
${r} .zl-search::placeholder{color:${c.muted};text-transform:none}
${r} .zl-search:focus-visible,${r} .zl-freq:focus-visible{outline:2px solid ${c.select};outline-offset:-1px}
${r} .zl-scroll{flex:1;min-height:0;overflow-y:auto}
${r} .zl-list{list-style:none;margin:0;padding:0}
${r} .zl-empty{padding:8px;border:1px dashed ${c.border};border-radius:4px;color:${c.muted}}
${r} .zl-line{display:flex;align-items:baseline;gap:8px;width:100%;margin:0 0 2px;padding:4px 6px;text-align:left;font:inherit;color:inherit;background:transparent;border:1px solid transparent;border-radius:3px;cursor:pointer}
${r} .zl-line:disabled{cursor:default}
${r} .zl-line:not(:disabled):hover{background:${c.panel};border-color:${c.border}}
${r} .zl-line:focus-visible{outline:2px solid ${c.select};outline-offset:-2px}
${r} .zl-line[data-selected="true"],${r} .zl-line[data-selected="true"]:hover{background:${c.panelSelected};border-color:${c.select}}
${r} .zl-time{color:${c.muted};flex:0 0 auto}
${r} .zl-speaker{flex:0 0 28px;font-weight:700;font-size:11px}
${r} .zl-speaker[data-speaker="controller"]{color:${c.controller}}
${r} .zl-speaker[data-speaker="pilot"]{color:${c.pilot}}
${r} .zl-speaker[data-speaker="system"]{color:${c.muted}}
${r} .zl-callsign{flex:0 0 64px;font-weight:700}
${r} .zl-text{flex:1;min-width:0;overflow-wrap:anywhere}
${r} .zl-line[data-speaker="system"] .zl-text{color:${c.muted}}
${r} .zl-meta{color:${c.muted};flex:0 0 auto;font-size:11px;text-align:right}
`;
}
