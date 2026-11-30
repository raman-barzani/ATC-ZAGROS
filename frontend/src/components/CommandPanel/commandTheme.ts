import type { PanelTheme } from './types';

interface Colours {
  bg: string;
  panel: string;
  border: string;
  text: string;
  muted: string;
  good: string;
  warn: string;
  danger: string;
  accent: string;
  accentText: string;
}

const COLOURS: Record<PanelTheme, Colours> = {
  night: {
    bg: '#0b1218', panel: '#111d27', border: '#1d3a4a', text: '#cfe8f3', muted: '#7f9fb2',
    good: '#66bb6a', warn: '#ffb300', danger: '#ff5252', accent: '#4fc3f7', accentText: '#06202b',
  },
  day: {
    bg: '#f4f6f8', panel: '#ffffff', border: '#c5d3dc', text: '#1c2b33', muted: '#5f7686',
    good: '#2e7d32', warn: '#ef6c00', danger: '#c62828', accent: '#0277bd', accentText: '#ffffff',
  },
};

const MONO = 'ui-monospace, Menlo, Consolas, "Courier New", monospace';

export function buildCss(theme: PanelTheme): string {
  const c = COLOURS[theme];
  const r = `.zc-${theme}`;
  return `
${r}{background:${c.bg};color:${c.text};font-family:${MONO};font-size:12px;box-sizing:border-box;height:100%;min-height:0;overflow-y:auto;padding:10px}
${r} .zc-empty{padding:10px;border:1px dashed ${c.border};border-radius:4px;color:${c.muted}}
${r} .zc-head{display:flex;align-items:baseline;margin-bottom:4px}
${r} .zc-head > * + *{margin-left:8px}
${r} .zc-callsign{font-size:16px;font-weight:700}
${r} .zc-state{padding:1px 6px;border:1px solid ${c.muted};border-radius:3px;font-size:11px;font-weight:700;color:${c.muted}}
${r} .zc-current{color:${c.muted};margin-bottom:10px}
${r} .zc-section{margin:12px 0 6px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${c.muted}}
${r} .zc-form{display:flex;align-items:center;margin-bottom:4px}
${r} .zc-form > * + *{margin-left:6px}
${r} .zc-label{flex:0 0 64px}
${r} .zc-input{flex:1;min-width:0;padding:5px 6px;font:inherit;color:inherit;background:${c.panel};border:1px solid ${c.border};border-radius:3px}
${r} .zc-input:focus-visible{outline:2px solid ${c.accent};outline-offset:1px}
${r} .zc-input[aria-invalid="true"]{border-color:${c.danger}}
${r} .zc-input:disabled{opacity:.5}
${r} .zc-unit{flex:0 0 22px;color:${c.muted}}
${r} .zc-btn{padding:5px 10px;font:inherit;font-weight:700;color:${c.text};background:${c.panel};border:1px solid ${c.muted};border-radius:3px;cursor:pointer}
${r} .zc-btn:hover:not(:disabled){border-color:${c.text}}
${r} .zc-btn:focus-visible{outline:2px solid ${c.accent};outline-offset:1px}
${r} .zc-btn:disabled{opacity:.4;cursor:not-allowed}
${r} .zc-btn[data-kind="primary"]{background:${c.accent};border-color:${c.accent};color:${c.accentText}}
${r} .zc-btn[data-kind="good"]{border-color:${c.good};color:${c.good}}
${r} .zc-btn[data-kind="warn"]{border-color:${c.warn};color:${c.warn}}
${r} .zc-btn[data-suggested="true"]{background:${c.warn};color:${c.bg};box-shadow:0 0 0 2px ${c.warn}}
${r} .zc-field-error{margin:0 0 6px 70px;color:${c.danger}}
${r} .zc-clearances{display:flex;flex-wrap:wrap}
${r} .zc-clearances .zc-btn{margin:0 6px 6px 0}
${r} .zc-outcome{margin-top:8px;padding:6px 8px;border-radius:4px;border:1px solid ${c.border}}
${r} .zc-outcome[data-accepted="true"]{border-color:${c.good};color:${c.good}}
${r} .zc-outcome[data-accepted="false"]{border-color:${c.danger};color:${c.danger}}
`;
}
