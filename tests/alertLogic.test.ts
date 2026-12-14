import { describe, expect, it } from 'vitest';
import {
  alertLabel,
  callsignText,
  formatUtc,
  muteRemaining,
  newOpenAlerts,
  openCount,
  severity,
  sortAlerts,
} from '../frontend/src/components/AlertPanel/alertLogic';
import type { PanelAlert } from '../frontend/src/components/AlertPanel/types';

const make = (id: string, type: PanelAlert['type'], raisedAt: string, acknowledged = false): PanelAlert => ({
  id, type, callsigns: ['THY123'], raisedAt, acknowledged,
});

describe('severity', () => {
  it('shows lost separation, terrain and runway incursion in red', () => {
    expect(severity('CONFLICT')).toBe('warning');
    expect(severity('TERRAIN')).toBe('warning');
    expect(severity('RUNWAY_INCURSION')).toBe('warning');
  });
  it('shows a predicted conflict and weather in amber', () => {
    expect(severity('CONFLICT_PREDICTED')).toBe('caution');
    expect(severity('WEATHER')).toBe('caution');
  });
});

describe('alertLabel', () => {
  it('uses the ATC short names', () => {
    expect(alertLabel('CONFLICT')).toBe('STCA');
    expect(alertLabel('TERRAIN')).toBe('MSAW');
    expect(alertLabel('RUNWAY_INCURSION')).toBe('RWY INCURSION');
  });
  it('shows an unknown type with spaces', () => {
    expect(alertLabel('BIRD_STRIKE')).toBe('BIRD STRIKE');
  });
});

describe('callsignText', () => {
  it('joins the callsigns of a conflict pair', () => {
    expect(callsignText(['THY123', 'QTR456'])).toBe('THY123 / QTR456');
  });
  it('shows a dash when the alert has no flight', () => {
    expect(callsignText([])).toBe('—');
  });
});

describe('sortAlerts', () => {
  it('puts open alerts first, red before amber, newest first', () => {
    const sorted = sortAlerts([
      make('old-amber', 'CONFLICT_PREDICTED', '2026-12-14T10:00:00Z'),
      make('acked-red', 'CONFLICT', '2026-12-14T12:00:00Z', true),
      make('old-red', 'TERRAIN', '2026-12-14T10:00:00Z'),
      make('new-red', 'RUNWAY_INCURSION', '2026-12-14T11:00:00Z'),
    ]);
    expect(sorted.map((a) => a.id)).toEqual(['new-red', 'old-red', 'old-amber', 'acked-red']);
  });
  it('does not change the input list', () => {
    const list = [make('a', 'WEATHER', '2026-12-14T10:00:00Z'), make('b', 'CONFLICT', '2026-12-14T10:00:00Z')];
    sortAlerts(list);
    expect(list.map((a) => a.id)).toEqual(['a', 'b']);
  });
});

describe('openCount and newOpenAlerts', () => {
  const list = [
    make('a', 'CONFLICT', '2026-12-14T10:00:00Z'),
    make('b', 'TERRAIN', '2026-12-14T10:00:00Z', true),
    make('c', 'WEATHER', '2026-12-14T10:00:00Z'),
  ];
  it('counts only alerts that are not acknowledged', () => {
    expect(openCount(list)).toBe(2);
  });
  it('finds open alerts that were not seen before', () => {
    expect(newOpenAlerts(new Set(['a']), list).map((x) => x.id)).toEqual(['c']);
  });
});

describe('formatUtc', () => {
  it('shows the time in UTC with a Z', () => {
    expect(formatUtc('2026-12-14T11:42:05Z')).toBe('11:42:05Z');
    expect(formatUtc('2026-12-14T14:42:05+03:00')).toBe('11:42:05Z');
  });
  it('shows dashes for a bad time', () => {
    expect(formatUtc('not a time')).toBe('--:--:--');
  });
});

describe('muteRemaining', () => {
  it('is 0 when not muted or when the mute has ended', () => {
    expect(muteRemaining(null, 1000)).toBe(0);
    expect(muteRemaining(5000, 6000)).toBe(0);
  });
  it('rounds up to whole seconds', () => {
    expect(muteRemaining(60_000, 500)).toBe(60);
    expect(muteRemaining(60_000, 59_500)).toBe(1);
  });
});
