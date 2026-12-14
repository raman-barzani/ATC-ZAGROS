import type { AlertTheme } from './types';

interface Colours {
  bg: string;
  panel: string;
  panelSelected: string;
  border: string;
  text: string;
  muted: string;
  caution: string;
  warning: string;
  select: string;
}

// Same colours as the flight strips and the radar scope, so the screens match.
const COLOURS: Record<AlertTheme, Colours> = {
  night: {
    bg: '#0b1218', panel: '#111d27', panelSelected: '#17303f', border: '#1d3a4a', text: '#cfe8f3', muted: '#7f9fb2',
    caution: '#ffb300', warning: '#ff5252', select: '#cfe8f3',
  },
  day: {
    bg: '#f4f6f8', panel: '#ffffff', panelSelected: '#e3eef5', border: '#c5d3dc', text: '#1c2b33', muted: '#5f7686',
    caution: '#ef6c00', warning: '#c62828', select: '#1c2b33',
  },
};

const MONO = 'ui-monospace, Menlo, Consolas, "Courier New", monospace';

/** The stylesheet for the alert panel, written as a string so hover and focus styles work without a CSS file. */
export function buildCss(theme: AlertTheme): string {
  const c = COLOURS[theme];
  const r = `.za-${theme}`;
  return `
${r}{background:${c.bg};color:${c.text};font-family:${MONO};font-size:12px;box-sizing:border-box;height:100%;min-height:0;overflow-y:auto;padding:8px}
${r} .za-head{display:flex;align-items:center;margin:4px 2px 8px;font-size:11px;letter-spacing:.08em;text-transform:uppercase;color:${c.muted}}
${r} .za-head > * + *{margin-left:8px}
${r} .za-count[data-open="true"]{color:${c.warning};font-weight:700}
${r} .za-spacer{flex:1}
${r} .za-mute{font:inherit;font-size:11px;letter-spacing:.05em;padding:2px 8px;color:${c.muted};background:transparent;border:1px solid ${c.border};border-radius:3px;cursor:pointer}
${r} .za-mute:hover{border-color:${c.muted}}
${r} .za-mute[aria-pressed="true"]{color:${c.caution};border-color:${c.caution}}
${r} .za-list{list-style:none;margin:0;padding:0}
${r} .za-empty{padding:8px;border:1px dashed ${c.border};border-radius:4px;color:${c.muted}}
${r} .za-alert{display:flex;margin:0 0 6px;background:${c.panel};border:1px solid ${c.border};border-left-width:5px;border-radius:4px;overflow:hidden}
${r} .za-alert[data-severity="caution"]{border-left-color:${c.caution}}
${r} .za-alert[data-severity="warning"]{border-left-color:${c.warning}}
${r} .za-alert[data-severity="warning"][data-ack="false"]{border-color:${c.warning};animation:za-blink 1s step-end infinite}
${r} .za-alert[data-ack="true"]{opacity:.55}
${r} .za-alert[data-selected="true"]{background:${c.panelSelected};box-shadow:0 0 0 2px ${c.select}}
${r} .za-main{flex:1;min-width:0;display:block;padding:6px 8px;text-align:left;font:inherit;color:inherit;background:transparent;border:0;cursor:pointer}
${r} .za-main:disabled{cursor:default}
${r} .za-main:focus-visible,${r} .za-ack:focus-visible,${r} .za-mute:focus-visible{outline:2px solid ${c.select};outline-offset:-2px}
${r} .za-row{display:flex;align-items:baseline}
${r} .za-row + .za-row{margin-top:3px}
${r} .za-type{font-weight:700}
${r} .za-alert[data-severity="caution"] .za-type{color:${c.caution}}
${r} .za-alert[data-severity="warning"] .za-type{color:${c.warning}}
${r} .za-callsigns{font-weight:700;font-size:14px}
${r} .za-muted{color:${c.muted}}
${r} .za-ack,${r} .za-acked{flex:0 0 52px;font:inherit;font-size:11px;font-weight:700;letter-spacing:.05em;border:0;border-left:1px solid ${c.border}}
${r} .za-ack{color:${c.text};background:transparent;cursor:pointer}
${r} .za-ack:hover{background:${c.panelSelected}}
${r} .za-acked{display:flex;align-items:center;justify-content:center;color:${c.muted}}
@keyframes za-blink{50%{border-color:${c.border}}}
@media (prefers-reduced-motion: reduce){${r} .za-alert{animation:none !important}}
`;
}
