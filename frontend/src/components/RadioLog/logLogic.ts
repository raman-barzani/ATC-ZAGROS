import type { RadioLogEntry } from './types';

/** Short tag at the start of a line: ATC for the controller, PLT for the pilot's read-back, SYS for the system. */
export function speakerLabel(speaker: RadioLogEntry['speaker']): string {
  if (speaker === 'controller') return 'ATC';
  if (speaker === 'pilot') return 'PLT';
  return 'SYS';
}

function timeOf(entry: RadioLogEntry): number {
  const t = Date.parse(entry.time);
  return Number.isNaN(t) ? 0 : t;
}

/** Newest line first. Does not change the list it is given. */
export function newestFirst(entries: RadioLogEntry[]): RadioLogEntry[] {
  return [...entries].sort((a, b) => timeOf(b) - timeOf(a));
}

/**
 * Lines whose callsign contains the search text, ignoring case and spaces ("thy 12" finds THY123).
 * An empty search returns every line.
 */
export function searchByCallsign(entries: RadioLogEntry[], query: string): RadioLogEntry[] {
  const q = query.replace(/\s/g, '').toUpperCase();
  if (q === '') return entries;
  return entries.filter((e) => e.callsign !== null && e.callsign.toUpperCase().includes(q));
}

/** Only the lines about one flight. With no callsign, every line. */
export function onlyCallsign(entries: RadioLogEntry[], callsign: string | null): RadioLogEntry[] {
  if (!callsign) return entries;
  return entries.filter((e) => e.callsign === callsign);
}

/** Only the lines on one frequency, for example "128.800". An empty frequency means every line. */
export function onlyFrequency(entries: RadioLogEntry[], frequency: string): RadioLogEntry[] {
  if (frequency === '') return entries;
  return entries.filter((e) => e.frequency === frequency);
}

/** Every frequency that appears in the log, lowest first, for the frequency drop-down. */
export function frequencyList(entries: RadioLogEntry[]): string[] {
  const found: string[] = [];
  for (const e of entries) {
    if (!found.includes(e.frequency)) found.push(e.frequency);
  }
  return found.sort();
}

/**
 * Adds a line from the radio.message socket event to the list.
 * A line already in the list (same id) is not added twice. Only the newest `max` lines are kept.
 */
export function addEntry(entries: RadioLogEntry[], entry: RadioLogEntry, max = 1000): RadioLogEntry[] {
  for (const e of entries) {
    if (e.id === entry.id) return entries;
  }
  const out = [...entries, entry];
  if (out.length > max) return out.slice(out.length - max);
  return out;
}

/** UTC time as HH:MM:SSZ, the format used in the alert panel and audit log. */
export function formatUtc(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '--:--:--';
  const two = (n: number) => String(n).padStart(2, '0');
  return `${two(d.getUTCHours())}:${two(d.getUTCMinutes())}:${two(d.getUTCSeconds())}Z`;
}
