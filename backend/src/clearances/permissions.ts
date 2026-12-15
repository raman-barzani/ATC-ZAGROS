// FR-15 / NFR-04: which role may issue which clearance.

import type { ClearanceType, Position, Role } from '../../../shared/apiTypes';

export const CLEARANCES_BY_ROLE: Record<Role, ClearanceType[]> = {
  approach: ['HEADING', 'ALTITUDE', 'SPEED', 'APPROACH', 'HOLD', 'RESUME', 'GOAROUND', 'CONTACT'],
  tower: ['LAND', 'GOAROUND', 'LINEUP', 'TAKEOFF', 'HEADING', 'ALTITUDE', 'SPEED', 'CONTACT'],
  ground: ['IFR', 'PUSHBACK', 'TAXI', 'CONTACT'],
  supervisor: [
    'HEADING', 'ALTITUDE', 'SPEED', 'APPROACH', 'LAND', 'GOAROUND', 'HOLD', 'RESUME',
    'IFR', 'PUSHBACK', 'TAXI', 'LINEUP', 'TAKEOFF', 'CONTACT',
  ],
  instructor: [], // runs scenarios, does not control traffic
  ops_readonly: [],
  admin: [], // users and backups only, no ops control
};

/** Controller roles map to a position; they may only talk to "their" traffic. */
export const ROLE_POSITION: Partial<Record<Role, Position>> = {
  approach: 'approach',
  tower: 'tower',
  ground: 'ground',
};

export const canIssue = (role: Role, type: ClearanceType) => CLEARANCES_BY_ROLE[role].includes(type);
