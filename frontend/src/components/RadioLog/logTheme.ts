import type { LogTheme } from './types';

interface Colours {
  bg: string;
  panel: string;
  panelSelected: string;
  border: string;
  text: string;
  muted: string;
  clearance: string;
  readback: string;
  alert: string;
  select: string;
}

// Same colours as the flight strips, alert panel and radar scope, so the screens match.
const COLOURS: Record<LogTheme, Colours> = {
  night: {
    bg: '#0b1218', panel: '#111d27', panelSelected: '#17303f', border: '#1d3a4a', text: '#cfe8f3', muted: '#7f9fb2',
    clearance: '#4fc3f7', readback: '#81c784', alert: '#ff5252', select: '#cfe8f3',
  },
  day: {
    bg: '#f4f6f8', panel: '#ffffff', panelSelected: '#e3eef5', border: '#c5d3dc', text: '#1c2b33', muted: '#5f7686',
    clearance: '#0277bd', readback: '#2e7d32', alert: '#c62828', select: '#1c2b33',
  },
};

const MONO = 'ui-monospace, Menlo, Consolas, "Courier New", monospace';

/** The stylesheet for the radio log, written as a string so hover and focus styles work without a CSS file. */
export function buildCss(theme: LogTheme): string {
  const c = COLOURS[theme];
  const r = `.zl-${theme}`;
  return `
${r}{background:${c.bg};color:${c.text};font-family:${MONO};font-size:12px;box-sizing:border-box;height:100%;min-height:0;display:flex;flex-direction:column;padding:8px}
${r} .zl-head{display:flex;align-items:center;margin:4px 2px 8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${c.muted}}
${r} .zl-spacer{flex:1}
${r} .zl-search{box-sizing:border-box;width:100%;margin:0 0 8px;padding:6px 8px;font:inherit;color:${c.text};background:${c.panel};border:1px solid ${c.border};border-radius:4px;text-transform:uppercase}
${r} .zl-search::placeholder{color:${c.muted};text-transform:none}
${r} .zl-search:focus-visible{outline:2px solid ${c.select};outline-offset:-1px}
${r} .zl-scroll{flex:1;min-height:0;overflow-y:auto}
${r} .zl-list{list-style:none;margin:0;padding:0}
${r} .zl-empty{padding:8px;border:1px dashed ${c.border};border-radius:4px;color:${c.muted}}
${r} .zl-line{display:flex;align-items:baseline;width:100%;margin:0 0 2px;padding:4px 6px;text-align:left;font:inherit;color:inherit;background:transparent;border:1px solid transparent;border-radius:3px;cursor:pointer}
${r} .zl-line:disabled{cursor:default}
${r} .zl-line:not(:disabled):hover{background:${c.panel};border-color:${c.border}}
${r} .zl-line:focus-visible{outline:2px solid ${c.select};outline-offset:-2px}
${r} .zl-line[data-selected="true"],${r} .zl-line[data-selected="true"]:hover{background:${c.panelSelected};border-color:${c.select}}
${r} .zl-line > * + *{margin-left:8px}
${r} .zl-time{color:${c.muted};flex:0 0 auto}
${r} .zl-kind{flex:0 0 42px;font-weight:700;font-size:11px}
${r} .zl-kind[data-kind="CLEARANCE"]{color:${c.clearance}}
${r} .zl-kind[data-kind="READBACK"]{color:${c.readback}}
${r} .zl-kind[data-kind="ALERT"]{color:${c.alert}}
${r} .zl-kind[data-kind="SYSTEM"]{color:${c.muted}}
${r} .zl-callsign{flex:0 0 64px;font-weight:700}
${r} .zl-text{flex:1;min-width:0;overflow-wrap:anywhere}
${r} .zl-line[data-kind="ALERT"] .zl-text{color:${c.alert}}
${r} .zl-ctrl{color:${c.muted};flex:0 0 auto}
`;
}
