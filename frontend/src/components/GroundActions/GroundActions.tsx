// Clearances the command panel does not cover: approach, holding and the whole
// departure/arrival ground sequence (FR-23). Only the buttons that fit the
// selected flight's state and the user's role are shown.

import type { ClearanceRequest, ClearanceType, Flight, Role } from '../../../../shared/apiTypes';

interface Action {
  type: ClearanceType;
  label: string;
  roles: Role[];
  needsRunway?: boolean;
}

const ACTIONS: Record<string, Action[]> = {
  Inbound: [
    { type: 'APPROACH', label: 'Cleared approach', roles: ['approach'], needsRunway: true },
    { type: 'HOLD', label: 'Hold', roles: ['approach'] },
  ],
  Vectored: [
    { type: 'APPROACH', label: 'Cleared approach', roles: ['approach'], needsRunway: true },
    { type: 'HOLD', label: 'Hold', roles: ['approach'] },
  ],
  Holding: [
    { type: 'RESUME', label: 'Leave hold', roles: ['approach'] },
    { type: 'APPROACH', label: 'Cleared approach', roles: ['approach'], needsRunway: true },
  ],
  GoAround: [{ type: 'APPROACH', label: 'Cleared approach', roles: ['approach'], needsRunway: true }],
  Boarding: [{ type: 'IFR', label: 'IFR clearance', roles: ['ground'] }],
  Cleared: [{ type: 'PUSHBACK', label: 'Push & start', roles: ['ground'] }],
  EngineStart: [{ type: 'TAXI', label: 'Taxi to holding point', roles: ['ground'], needsRunway: true }],
  Vacated: [{ type: 'TAXI', label: 'Taxi to stand', roles: ['ground'] }],
  HoldingPoint: [
    { type: 'LINEUP', label: 'Line up and wait', roles: ['tower'], needsRunway: true },
    { type: 'TAKEOFF', label: 'Cleared for take-off', roles: ['tower'], needsRunway: true },
  ],
  LinedUp: [{ type: 'TAKEOFF', label: 'Cleared for take-off', roles: ['tower'], needsRunway: true }],
};

interface Props {
  flight: Flight | null;
  role: Role | undefined;
  activeRunway: string | undefined;
  onIssue: (req: ClearanceRequest) => void;
}

export function GroundActions({ flight, role, activeRunway, onIssue }: Props) {
  if (!flight || !role) return null;
  const actions = (ACTIONS[flight.state] ?? []).filter((a) => role === 'supervisor' || a.roles.includes(role));
  if (!actions.length) return null;

  return (
    <div className="ground-actions">
      <span className="muted">{flight.callsign} · {flight.state}</span>
      <div className="row">
        {actions.map((a) => (
          <button
            key={a.type}
            onClick={() =>
              onIssue({
                callsign: flight.callsign,
                type: a.type,
                runway: a.needsRunway && activeRunway ? `RWY${activeRunway}` : undefined,
              })
            }
          >
            {a.label}
          </button>
        ))}
      </div>
    </div>
  );
}
