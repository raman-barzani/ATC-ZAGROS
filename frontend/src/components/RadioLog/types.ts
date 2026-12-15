import type { RadioLogEntry } from '../../../../shared/apiTypes';

// The log shows the backend's radio lines exactly as the API sends them
// (GET /radio and the radio.message socket event, FR-13).
// speaker 'controller' = the instruction, 'pilot' = the pilot's read-back, 'system' = frequency changes and similar.
export type { RadioLogEntry };

export type LogTheme = 'night' | 'day';

export interface RadioLogProps {
  /** Radio lines from the backend. */
  entries: RadioLogEntry[];
  /** The flight selected on the scope or strips. Its lines are highlighted. */
  selectedCallsign?: string | null;
  /** Called with the callsign when a line is clicked, so the scope and strips can select that flight. */
  onSelect?: (callsign: string) => void;
  /** Show only the selected flight's lines. Default false. */
  onlySelected?: boolean;
  theme?: LogTheme;
  className?: string;
}
