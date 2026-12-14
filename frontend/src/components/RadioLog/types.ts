/**
 * What a log line records:
 * CLEARANCE  an instruction the controller gave (heading, altitude, landing, take-off, taxi)
 * READBACK   the pilot's read-back of a clearance (UC-14)
 * ALERT      a safety alert that was raised (UC-02 shows alerts on the scope and in the log)
 * SYSTEM     anything else the system records, for example a runway change
 */
export type LogKind = 'CLEARANCE' | 'READBACK' | 'ALERT' | 'SYSTEM';

/** One line in the radio and system log. */
export interface LogEntry {
  id: string;
  /** When it happened, as an ISO time in UTC, for example "2026-12-14T11:42:05Z". */
  time: string;
  kind: LogKind;
  /** The flight it is about. Missing for system lines such as a runway change. */
  callsign?: string;
  /** What was said or recorded, for example "CLEARED TO LAND RWY 18". */
  text: string;
  /** Controller who gave the clearance, for example "APP1" (objective 3: logged with time and controller ID). */
  controllerId?: string;
}

export type LogTheme = 'night' | 'day';

export interface RadioLogProps {
  entries: LogEntry[];
  selectedCallsign?: string | null;
  /** Called with the callsign when a log line is clicked, so the scope and strips can select it. */
  onSelect?: (callsign: string) => void;
  /** Show only the selected flight's lines. Default false. */
  onlySelected?: boolean;
  theme?: LogTheme;
  className?: string;
}
