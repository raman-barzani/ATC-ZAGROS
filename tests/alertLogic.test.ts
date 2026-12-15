import { describe, expect, it } from 'vitest';
import {
  alertLabel,
  callsignText,
  formatUtc,
  isOpen,
  muteRemaining,
  newBeepAlerts,
  openCount,
  severityRank,
  sortAlerts,
  upsertAlert,
  visibleAlerts,
} from '../frontend/src/components/AlertPanel/alertLogic';
import type { Alert } from '../frontend/src/components/AlertPanel/types';

const make = (id: string, severity: Alert['severity'], raisedAt: string, extra: Partial<Alert> = {}): Alert => ({
  id, key: id, type: 'STCA', severity, flightIds: [], callsigns: ['THY123'], message: '',
  raisedAt, updatedAt: raisedAt, status: 'active', confirmed: true, acknowledgedBy: null, ...extra,
});

describe('alertLabel', () => {
  it('uses the controller names for the backend alert types', () => {
    expect(alertLabel('STCA')).toBe('STCA');
    expect(alertLabel('STCA_PREDICTED')).toBe('STCA PREDICTED');
    expect(alertLabel('MSAW')).toBe('MSAW');
    expect(alertLabel('RIMCAS')).toBe('RWY INCURSION');
    expect(alertLabel('WEATHER')).toBe('WX');
    expect(alertLabel('GO_AROUND')).toBe('GO AROUND');
  });
  it('shows an unknown type with spaces', () => {
    expect(alertLabel('NEW_KIND')).toBe('NEW KIND');
  });
});

describe('callsignText', () => {
  it('joins callsigns and shows a dash when there are none', () => {
    expect(callsignText(['THY123', 'QTR456'])).toBe('THY123 / QTR456');
    expect(callsignText([])).toBe('—');
  });
});

describe('severityRank', () => {
  it('puts red before amber before info', () => {
    expect(severityRank('alert')).toBeLessThan(severityRank('warning'));
    expect(severityRank('warning')).toBeLessThan(severityRank('info'));
  });
});

describe('isOpen and openCount', () => {
  it('counts only active alerts that nobody acknowledged', () => {
    const list = [
      make('a', 'alert', '2026-12-15T10:00:00Z'),
      make('b', 'alert', '2026-12-15T10:00:00Z', { acknowledgedBy: 'TWR1' }),
      make('c', 'warning', '2026-12-15T10:00:00Z', { status: 'cleared' }),
    ];
    expect(isOpen(list[0])).toBe(true);
    expect(isOpen(list[1])).toBe(false);
    expect(isOpen(list[2])).toBe(false);
    expect(openCount(list)).toBe(1);
  });
});

describe('visibleAlerts', () => {
  const list = [make('a', 'alert', '2026-12-15T10:00:00Z'), make('b', 'alert', '2026-12-15T10:00:00Z', { status: 'cleared' })];
  it('hides cleared alerts by default', () => {
    expect(visibleAlerts(list, false).map((a) => a.id)).toEqual(['a']);
  });
  it('shows cleared alerts when asked', () => {
    expect(visibleAlerts(list, true).map((a) => a.id)).toEqual(['a', 'b']);
  });
});

describe('sortAlerts', () => {
  it('puts open first, then acknowledged, then cleared; red first; newest first', () => {
    const list = [
      make('clearedRed', 'alert', '2026-12-15T10:05:00Z', { status: 'cleared' }),
      make('ackedRed', 'alert', '2026-12-15T10:04:00Z', { acknowledgedBy: 'APP1' }),
      make('openAmberNew', 'warning', '2026-12-15T10:03:00Z'),
      make('openRedOld', 'alert', '2026-12-15T10:00:00Z'),
      make('openRedNew', 'alert', '2026-12-15T10:02:00Z'),
    ];
    expect(sortAlerts(list).map((a) => a.id)).toEqual(['openRedNew', 'openRedOld', 'openAmberNew', 'ackedRed', 'clearedRed']);
  });
  it('does not change the list it is given', () => {
    const list = [make('a', 'warning', '2026-12-15T10:00:00Z'), make('b', 'alert', '2026-12-15T10:00:00Z')];
    sortAlerts(list);
    expect(list.map((a) => a.id)).toEqual(['a', 'b']);
  });
});

describe('upsertAlert', () => {
  it('adds a new alert at the top', () => {
    const list = [make('a', 'warning', '2026-12-15T10:00:00Z')];
    expect(upsertAlert(list, make('b', 'alert', '2026-12-15T10:01:00Z')).map((a) => a.id)).toEqual(['b', 'a']);
  });
  it('replaces an alert with the same id, for alert.updated and alert.cleared', () => {
    const list = [make('a', 'warning', '2026-12-15T10:00:00Z')];
    const out = upsertAlert(list, make('a', 'alert', '2026-12-15T10:00:00Z', { status: 'cleared' }));
    expect(out).toHaveLength(1);
    expect(out[0].status).toBe('cleared');
    expect(list[0].status).toBe('active');
  });
});

describe('newBeepAlerts', () => {
  it('beeps only for new open red or amber alerts', () => {
    const seen = new Set(['old']);
    const list = [
      make('old', 'alert', '2026-12-15T10:00:00Z'),
      make('newRed', 'alert', '2026-12-15T10:01:00Z'),
      make('newInfo', 'info', '2026-12-15T10:01:00Z'),
      make('newAcked', 'alert', '2026-12-15T10:01:00Z', { acknowledgedBy: 'APP1' }),
    ];
    expect(newBeepAlerts(seen, list).map((a) => a.id)).toEqual(['newRed']);
  });
});

describe('formatUtc', () => {
  it('formats as HH:MM:SSZ in UTC', () => {
    expect(formatUtc('2026-12-15T09:05:07Z')).toBe('09:05:07Z');
  });
  it('shows dashes for a bad time', () => {
    expect(formatUtc('not a time')).toBe('--:--:--');
  });
});

describe('muteRemaining', () => {
  it('rounds up the seconds left and is 0 when not muted', () => {
    expect(muteRemaining(null, 1000)).toBe(0);
    expect(muteRemaining(5000, 1000)).toBe(4);
    expect(muteRemaining(5000, 4500)).toBe(1);
    expect(muteRemaining(5000, 6000)).toBe(0);
  });
});
