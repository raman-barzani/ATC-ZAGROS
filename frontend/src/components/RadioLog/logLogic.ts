import { alertLabel, callsignText } from '../AlertPanel/alertLogic';
import type { PanelAlert } from '../AlertPanel/types';
import type { LogEntry, LogKind } from './types';

export { formatUtc } from '../AlertPanel/alertLogic';

const KIND_LABELS: Record<LogKind, string> = {
  CLEARANCE: 'CLR',
  READBACK: 'R/B',
  ALERT: 'ALERT',
  SYSTEM: 'SYS',
};

/** Short tag shown at the start of a log line. */
export function kindLabel(kind: LogKind): string {
  return KIND_LABELS[kind] ?? kind;
}

function timeOf(entry: LogEntry): number {
  const t = Date.parse(entry.time);
  return Number.isNaN(t) ? 0 : t;
}

/** Newest line first. Does not change the input list. */
export function newestFirst(entries: LogEntry[]): LogEntry[] {
  return [...entries].sort((a, b) => timeOf(b) - timeOf(a));
}

/**
 * Lines whose callsign contains the search text, ignoring case and spaces ("thy 12" finds THY123).
 * An empty search returns every line.
 */
export function searchByCallsign(entries: LogEntry[], query: string): LogEntry[] {
  const q = query.replace(/\s/g, '').toUpperCase();
  if (q === '') return entries;
  return entries.filter((e) => (e.callsign ?? '').toUpperCase().includes(q));
}

/** Only the lines about one flight. With no callsign, every line. */
export function onlyCallsign(entries: LogEntry[], callsign: string | null): LogEntry[] {
  if (!callsign) return entries;
  return entries.filter((e) => e.callsign === callsign);
}

/**
 * Turns a safety alert into log lines, one per flight it concerns (a weather alert with no flight gives one line),
 * so alerts appear in the log as well as on the scope.
 */
export function alertToLog(alert: PanelAlert): LogEntry[] {
  const text = `${alertLabel(alert.type)} ${callsignText(alert.callsigns)}${alert.message ? ` - ${alert.message}` : ''}`;
  if (alert.callsigns.length === 0) {
    return [{ id: `${alert.id}`, time: alert.raisedAt, kind: 'ALERT', text }];
  }
  return alert.callsigns.map((callsign) => ({
    id: `${alert.id}-${callsign}`, time: alert.raisedAt, kind: 'ALERT', callsign, text,
  }));
}
