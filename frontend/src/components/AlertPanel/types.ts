import type { Alert, AlertSeverity, AlertType } from '../../../../shared/apiTypes';

// The panel shows the backend's alerts exactly as the API sends them
// (GET /alerts and the alert.raised / alert.updated / alert.cleared socket events).
export type { Alert, AlertSeverity, AlertType };

export type AlertTheme = 'night' | 'day';

export interface AlertPanelProps {
  /** Alerts from the backend. */
  alerts: Alert[];
  /** The flight selected on the scope or strips. Its alerts are highlighted. */
  selectedCallsign?: string | null;
  /** Called with a callsign when an alert is clicked, so the scope and strips can select that flight. */
  onSelect?: (callsign: string) => void;
  /** Called with the alert id when ACK is pressed. The parent sends POST /alerts/:id/ack. */
  onAcknowledge?: (id: string) => void;
  /** Also show alerts that have cleared. Default false. */
  showCleared?: boolean;
  /** How long the Mute button silences the beep, in seconds. Default 60. */
  muteSeconds?: number;
  /** Beep when a new red or amber alert appears. Default true. */
  sound?: boolean;
  theme?: AlertTheme;
  className?: string;
}
