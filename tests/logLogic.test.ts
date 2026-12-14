import { describe, expect, it } from 'vitest';
import {
  alertToLog,
  formatUtc,
  kindLabel,
  newestFirst,
  onlyCallsign,
  searchByCallsign,
} from '../frontend/src/components/RadioLog/logLogic';
import type { LogEntry } from '../frontend/src/components/RadioLog/types';

const make = (id: string, time: string, callsign?: string, kind: LogEntry['kind'] = 'CLEARANCE'): LogEntry => ({
  id, time, kind, callsign, text: 'TEST',
});

const LOG = [
  make('1', '2026-12-14T11:00:00Z', 'THY123'),
  make('2', '2026-12-14T11:05:00Z', 'QTR456'),
  make('3', '2026-12-14T11:02:00Z', undefined, 'SYSTEM'),
  make('4', '2026-12-14T11:10:00Z', 'THY123', 'READBACK'),
];

describe('searchByCallsign', () => {
  it('finds a flight by part of its callsign, ignoring case and spaces', () => {
    expect(searchByCallsign(LOG, 'thy 12').map((e) => e.id)).toEqual(['1', '4']);
  });
  it('returns every line for an empty search', () => {
    expect(searchByCallsign(LOG, '  ')).toHaveLength(4);
  });
  it('does not match system lines that have no callsign', () => {
    expect(searchByCallsign(LOG, 'SYS')).toEqual([]);
  });
});

describe('newestFirst', () => {
  it('puts the newest line first', () => {
    expect(newestFirst(LOG).map((e) => e.id)).toEqual(['4', '2', '3', '1']);
  });
  it('does not change the input list', () => {
    newestFirst(LOG);
    expect(LOG.map((e) => e.id)).toEqual(['1', '2', '3', '4']);
  });
});

describe('onlyCallsign', () => {
  it('keeps only the selected flight', () => {
    expect(onlyCallsign(LOG, 'QTR456').map((e) => e.id)).toEqual(['2']);
  });
  it('keeps everything when nothing is selected', () => {
    expect(onlyCallsign(LOG, null)).toHaveLength(4);
  });
});

describe('kindLabel and formatUtc', () => {
  it('uses short tags', () => {
    expect(kindLabel('CLEARANCE')).toBe('CLR');
    expect(kindLabel('READBACK')).toBe('R/B');
  });
  it('shows UTC time', () => {
    expect(formatUtc('2026-12-14T14:42:05+03:00')).toBe('11:42:05Z');
  });
});

describe('alertToLog', () => {
  it('writes one line per flight in a conflict', () => {
    const lines = alertToLog({ id: 'a1', type: 'CONFLICT', callsigns: ['THY123', 'QTR456'], raisedAt: '2026-12-14T11:00:00Z' });
    expect(lines.map((l) => l.callsign)).toEqual(['THY123', 'QTR456']);
    expect(lines[0].kind).toBe('ALERT');
    expect(lines[0].text).toBe('STCA THY123 / QTR456');
  });
  it('writes one line with no callsign for weather', () => {
    const lines = alertToLog({ id: 'w1', type: 'WEATHER', callsigns: [], raisedAt: '2026-12-14T11:00:00Z', message: 'CB 12 NM N' });
    expect(lines).toHaveLength(1);
    expect(lines[0].callsign).toBeUndefined();
    expect(lines[0].text).toBe('WX — - CB 12 NM N');
  });
});
