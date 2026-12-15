import type { Alert, AlertSeverity, AlertType } from './types';

// Short labels shown on each alert, using the names controllers use.
const LABELS: Record<AlertType, string> = {
  STCA: 'STCA',
  STCA_PREDICTED: 'STCA PREDICTED',
  MSAW: 'MSAW',
  RIMCAS: 'RWY INCURSION',
  WEATHER: 'WX',
  GO_AROUND: 'GO AROUND',
  EMERGENCY: 'EMERGENCY',
  SYSTEM: 'SYSTEM',
};

/** Short label for an alert type. An unknown type is shown with spaces instead of underscores. */
export function alertLabel(type: string): string {
  const label = LABELS[type as AlertType];
  if (label) return label;
  return type.replace(/_/g, ' ');
}

/** "THY123 / QTR456". An alert with no flight, such as weather, shows a dash. */
export function callsignText(callsigns: string[]): string {
  if (callsigns.length === 0) return '—';
  return callsigns.join(' / ');
}

/** The backend's severity as a number, so alerts can be sorted. Lower comes first. */
export function severityRank(severity: AlertSeverity): number {
  if (severity === 'alert') return 0; // red
  if (severity === 'warning') return 1; // amber
  return 2; // info
}

/** True when the alert is still active and nobody has acknowledged it yet. */
export function isOpen(alert: Alert): boolean {
  return alert.status === 'active' && alert.acknowledgedBy === null;
}

/** How many alerts are still open. */
export function openCount(alerts: Alert[]): number {
  let count = 0;
  for (const a of alerts) {
    if (isOpen(a)) count++;
  }
  return count;
}

/** The alerts to show: only active ones, unless cleared alerts are wanted too. */
export function visibleAlerts(alerts: Alert[], showCleared: boolean): Alert[] {
  if (showCleared) return alerts;
  return alerts.filter((a) => a.status === 'active');
}

function timeOf(alert: Alert): number {
  const t = Date.parse(alert.raisedAt);
  return Number.isNaN(t) ? 0 : t;
}

/**
 * Order for the panel: open alerts first, then acknowledged, then cleared.
 * Inside each group red comes before amber before info, and the newest comes first.
 * Does not change the list it is given.
 */
export function sortAlerts(alerts: Alert[]): Alert[] {
  const group = (a: Alert) => {
    if (a.status === 'cleared') return 2;
    if (a.acknowledgedBy !== null) return 1;
    return 0;
  };
  return [...alerts].sort(
    (a, b) =>
      group(a) - group(b) ||
      severityRank(a.severity) - severityRank(b.severity) ||
      timeOf(b) - timeOf(a),
  );
}

/**
 * Adds an alert from a socket event to the list, or replaces the one with the same id.
 * Use it for alert.raised, alert.updated and alert.cleared.
 */
export function upsertAlert(alerts: Alert[], incoming: Alert): Alert[] {
  const index = alerts.findIndex((a) => a.id === incoming.id);
  if (index === -1) return [incoming, ...alerts];
  const copy = [...alerts];
  copy[index] = incoming;
  return copy;
}

/** Open red or amber alerts whose id is not in `seen`. Used to beep only once for each new alert. */
export function newBeepAlerts(seen: Set<string>, alerts: Alert[]): Alert[] {
  return alerts.filter((a) => isOpen(a) && a.severity !== 'info' && !seen.has(a.id));
}

/** UTC time as HH:MM:SSZ, the format used in the radio log and audit log. */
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
