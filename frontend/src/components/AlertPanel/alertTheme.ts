import type { AlertTheme } from './types';

interface Colours {
  bg: string;
  panel: string;
  panelSelected: string;
  border: string;
  text: string;
  muted: string;
  info: string;
  amber: string;
  red: string;
  select: string;
}

// Same colours as the flight strips and the radar scope, so the screens match (NFR-05 Night and Day modes).
const COLOURS: Record<AlertTheme, Colours> = {
  night: {
    bg: '#0b1218', panel: '#111d27', panelSelected: '#17303f', border: '#1d3a4a', text: '#cfe8f3', muted: '#7f9fb2',
    info: '#4fc3f7', amber: '#ffb300', red: '#ff5252', select: '#cfe8f3',
  },
  day: {
    bg: '#f4f6f8', panel: '#ffffff', panelSelected: '#e3eef5', border: '#c5d3dc', text: '#1c2b33', muted: '#5f7686',
    info: '#0277bd', amber: '#ef6c00', red: '#c62828', select: '#1c2b33',
  },
};

const MONO = 'ui-monospace, Menlo, Consolas, "Courier New", monospace';

/** The stylesheet for the alert panel, as a string so hover and focus styles work without a CSS file. */
export function buildCss(theme: AlertTheme): string {
  const c = COLOURS[theme];
  const r = `.za-${theme}`;
  return `
${r}{background:${c.bg};color:${c.text};font-family:${MONO};font-size:12px;box-sizing:border-box;height:100%;min-height:0;overflow-y:auto;padding:8px}
${r} .za-head{display:flex;align-items:center;gap:8px;margin:4px 2px 8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${c.muted}}
${r} .za-count[data-open="true"]{color:${c.red};font-weight:700}
${r} .za-spacer{flex:1}
${r} .za-btn{font:inherit;font-size:11px;letter-spacing:.05em;padding:2px 8px;color:${c.muted};background:transparent;border:1px solid ${c.border};border-radius:3px;cursor:pointer}
${r} .za-btn:hover{border-color:${c.muted}}
${r} .za-btn[aria-pressed="true"]{color:${c.amber};border-color:${c.amber}}
${r} .za-list{list-style:none;margin:0;padding:0}
${r} .za-empty{padding:8px;border:1px dashed ${c.border};border-radius:4px;color:${c.muted}}
${r} .za-alert{display:flex;margin:0 0 6px;background:${c.panel};border:1px solid ${c.border};border-left-width:5px;border-radius:4px;overflow:hidden}
${r} .za-alert[data-severity="info"]{border-left-color:${c.info}}
${r} .za-alert[data-severity="warning"]{border-left-color:${c.amber}}
${r} .za-alert[data-severity="alert"]{border-left-color:${c.red}}
${r} .za-alert[data-severity="alert"][data-open="true"]{border-color:${c.red};animation:za-blink 1s step-end infinite}
${r} .za-alert[data-state="acked"]{opacity:.6}
${r} .za-alert[data-state="cleared"]{opacity:.4}
${r} .za-alert[data-selected="true"]{background:${c.panelSelected};box-shadow:0 0 0 2px ${c.select}}
${r} .za-main{flex:1;min-width:0;display:block;padding:6px 8px;text-align:left;font:inherit;color:inherit;background:transparent;border:0;cursor:pointer}
${r} .za-main:disabled{cursor:default}
${r} .za-main:focus-visible,${r} .za-ack:focus-visible,${r} .za-btn:focus-visible{outline:2px solid ${c.select};outline-offset:-2px}
${r} .za-row{display:flex;align-items:baseline;gap:6px}
${r} .za-row + .za-row{margin-top:3px}
${r} .za-type{font-weight:700}
${r} .za-alert[data-severity="info"] .za-type{color:${c.info}}
${r} .za-alert[data-severity="warning"] .za-type{color:${c.amber}}
${r} .za-alert[data-severity="alert"] .za-type{color:${c.red}}
${r} .za-tag{font-size:10px;letter-spacing:.05em;padding:0 4px;border:1px solid ${c.amber};border-radius:2px;color:${c.amber}}
${r} .za-callsigns{font-weight:700;font-size:14px}
${r} .za-muted{color:${c.muted}}
${r} .za-ack,${r} .za-acked{flex:0 0 58px;font:inherit;font-size:11px;font-weight:700;letter-spacing:.05em;border:0;border-left:1px solid ${c.border}}
${r} .za-ack{color:${c.text};background:transparent;cursor:pointer}
${r} .za-ack:hover{background:${c.panelSelected}}
${r} .za-acked{display:flex;flex-direction:column;align-items:center;justify-content:center;color:${c.muted};font-weight:400}
@keyframes za-blink{50%{border-color:${c.border}}}
@media (prefers-reduced-motion: reduce){${r} .za-alert{animation:none !important}}
`;
}
