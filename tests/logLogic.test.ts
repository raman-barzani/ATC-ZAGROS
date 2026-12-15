import { describe, expect, it } from 'vitest';
import {
  addEntry,
  formatUtc,
  frequencyList,
  newestFirst,
  onlyCallsign,
  onlyFrequency,
  searchByCallsign,
  speakerLabel,
} from '../frontend/src/components/RadioLog/logLogic';
import type { RadioLogEntry } from '../frontend/src/components/RadioLog/types';

const make = (id: string, time: string, callsign: string | null, frequency = '129.750',
  speaker: RadioLogEntry['speaker'] = 'controller'): RadioLogEntry => ({
  id, time, frequency, speaker, controllerId: speaker === 'controller' ? 'APP1' : null, callsign, text: 'test',
});

describe('speakerLabel', () => {
  it('tags controller, pilot and system lines', () => {
    expect(speakerLabel('controller')).toBe('ATC');
    expect(speakerLabel('pilot')).toBe('PLT');
    expect(speakerLabel('system')).toBe('SYS');
  });
});

describe('newestFirst', () => {
  it('puts the newest line first without changing the input', () => {
    const list = [make('a', '2026-12-15T10:00:00Z', 'THY123'), make('b', '2026-12-15T10:05:00Z', 'THY123')];
    expect(newestFirst(list).map((e) => e.id)).toEqual(['b', 'a']);
    expect(list.map((e) => e.id)).toEqual(['a', 'b']);
  });
});

describe('searchByCallsign', () => {
  const list = [
    make('a', '2026-12-15T10:00:00Z', 'THY123'),
    make('b', '2026-12-15T10:00:00Z', 'QTR456'),
    make('c', '2026-12-15T10:00:00Z', null, '129.750', 'system'),
  ];
  it('finds part of a callsign, ignoring case and spaces', () => {
    expect(searchByCallsign(list, 'thy 12').map((e) => e.id)).toEqual(['a']);
  });
  it('returns every line for an empty search', () => {
    expect(searchByCallsign(list, '  ')).toHaveLength(3);
  });
  it('returns nothing when no callsign matches', () => {
    expect(searchByCallsign(list, 'UAE88')).toEqual([]);
  });
});

describe('onlyCallsign', () => {
  const list = [make('a', '2026-12-15T10:00:00Z', 'THY123'), make('b', '2026-12-15T10:00:00Z', 'QTR456')];
  it('keeps only the selected flight', () => {
    expect(onlyCallsign(list, 'QTR456').map((e) => e.id)).toEqual(['b']);
  });
  it('keeps everything when no flight is selected', () => {
    expect(onlyCallsign(list, null)).toHaveLength(2);
  });
});

describe('onlyFrequency and frequencyList', () => {
  const list = [
    make('a', '2026-12-15T10:00:00Z', 'THY123', '129.750'),
    make('b', '2026-12-15T10:00:00Z', 'THY123', '128.800'),
    make('c', '2026-12-15T10:00:00Z', 'QTR456', '129.750'),
  ];
  it('filters by frequency, and an empty frequency keeps everything', () => {
    expect(onlyFrequency(list, '128.800').map((e) => e.id)).toEqual(['b']);
    expect(onlyFrequency(list, '')).toHaveLength(3);
  });
  it('lists each frequency once, lowest first', () => {
    expect(frequencyList(list)).toEqual(['128.800', '129.750']);
  });
});

describe('addEntry', () => {
  it('adds a new line', () => {
    const list = [make('a', '2026-12-15T10:00:00Z', 'THY123')];
    expect(addEntry(list, make('b', '2026-12-15T10:01:00Z', 'THY123')).map((e) => e.id)).toEqual(['a', 'b']);
  });
  it('does not add the same line twice', () => {
    const list = [make('a', '2026-12-15T10:00:00Z', 'THY123')];
    expect(addEntry(list, make('a', '2026-12-15T10:00:00Z', 'THY123'))).toHaveLength(1);
  });
  it('keeps only the newest lines when the list is full', () => {
    const list = [make('a', '2026-12-15T10:00:00Z', 'THY123'), make('b', '2026-12-15T10:01:00Z', 'THY123')];
    expect(addEntry(list, make('c', '2026-12-15T10:02:00Z', 'THY123'), 2).map((e) => e.id)).toEqual(['b', 'c']);
  });
});

describe('formatUtc', () => {
  it('formats as HH:MM:SSZ in UTC, and dashes for a bad time', () => {
    expect(formatUtc('2026-12-15T09:05:07Z')).toBe('09:05:07Z');
    expect(formatUtc('nope')).toBe('--:--:--');
  });
});
