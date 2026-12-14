import type { AlertType, PanelAlert } from './types';

export type Severity = 'warning' | 'caution';

/**
 * Red (warning) for a lost separation, terrain and runway incursion.
 * Amber (caution) for a predicted conflict and weather. Same rule as the radar scope (UC-02).
 */
export function severity(type: AlertType): Severity {
  return type === 'CONFLICT' || type === 'TERRAIN' || type === 'RUNWAY_INCURSION' ? 'warning' : 'caution';
}

const LABELS: Record<string, string> = {
  CONFLICT_PREDICTED: 'STCA PREDICTED',
  CONFLICT: 'STCA',
  TERRAIN: 'MSAW',
  RUNWAY_INCURSION: 'RWY INCURSION',
  WEATHER: 'WX',
};

/** Short label shown on the alert. Unknown types are shown as their name with spaces. */
export function alertLabel(type: string): string {
  return LABELS[type] ?? type.replace(/_/g, ' ');
}

/** "THY123 / QTR456". A weather alert with no flight shows a dash. */
export function callsignText(callsigns: string[]): string {
  return callsigns.length > 0 ? callsigns.join(' / ') : '—';
}

function timeOf(alert: PanelAlert): number {
  const t = Date.parse(alert.raisedAt);
  return Number.isNaN(t) ? 0 : t;
}

/** Open alerts first, red before amber, newest first. Does not change the input list. */
export function sortAlerts(alerts: PanelAlert[]): PanelAlert[] {
  const rank = (a: PanelAlert) => (a.acknowledged ? 2 : 0) + (severity(a.type) === 'warning' ? 0 : 1);
  return [...alerts].sort((a, b) => rank(a) - rank(b) || timeOf(b) - timeOf(a));
}

/** How many alerts are still open (not acknowledged). */
export function openCount(alerts: PanelAlert[]): number {
  return alerts.filter((a) => !a.acknowledged).length;
}

/** Open alerts whose id is not in `seen`. Used to beep only for new alerts. */
export function newOpenAlerts(seen: Set<string>, alerts: PanelAlert[]): PanelAlert[] {
  return alerts.filter((a) => !a.acknowledged && !seen.has(a.id));
}

/** UTC time as HH:MM:SSZ, the format used in the audit log. */
export function formatUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--:--';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}Z`;
}

/** Whole seconds left on the mute, or 0 when the sound is not muted. */
export function muteRemaining(mutedUntil: number | null, now: number): number {
  if (mutedUntil === null || now >= mutedUntil) return 0;
  return Math.ceil((mutedUntil - now) / 1000);
}
