import type { ClearanceRequest, ClearanceResult, ClearanceType, Flight, Track } from '../../../../shared/types';

export type CommandTarget = Flight & Track;

export type PanelTheme = 'night' | 'day';

export interface CommandPanelProps {
  // The selected aircraft, or null when nothing is selected.
  flight: CommandTarget | null;
  activeRunway?: string;
  // Limits what a role can do. The whole panel can be locked with disabled, for example when not logged in.
  allowedCommands?: ClearanceType[];
  disabled?: boolean;
  // Sends the clearance to the backend and returns whether it was accepted.
  onIssue: (request: ClearanceRequest) => Promise<ClearanceResult> | ClearanceResult;
  theme?: PanelTheme;
  className?: string;
}
