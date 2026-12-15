import { useMemo, useState } from 'react';
import {
  formatUtc,
  frequencyList,
  newestFirst,
  onlyCallsign,
  onlyFrequency,
  searchByCallsign,
  speakerLabel,
} from './logLogic';
import { buildCss } from './logTheme';
import type { RadioLogProps } from './types';

export function RadioLog({
  entries,
  selectedCallsign = null,
  onSelect,
  onlySelected = false,
  theme = 'night',
  className,
}: RadioLogProps) {
  const [query, setQuery] = useState('');
  const [frequency, setFrequency] = useState('');

  const frequencies = useMemo(() => frequencyList(entries), [entries]);

  const shown = useMemo(() => {
    let list = onlySelected ? onlyCallsign(entries, selectedCallsign) : entries;
    list = onlyFrequency(list, frequency);
    list = searchByCallsign(list, query);
    return newestFirst(list);
  }, [entries, onlySelected, selectedCallsign, frequency, query]);

  let emptyText = 'Nothing logged yet';
  if (query.trim() !== '') emptyText = `No matching clearances for "${query.trim().toUpperCase()}"`;
  else if (entries.length > 0) emptyText = 'No lines for this filter';

  return (
    <div className={`zl-${theme}${className ? ` ${className}` : ''}`} role="region" aria-label="Radio log">
      <style dangerouslySetInnerHTML={{ __html: buildCss(theme) }} />
      <div className="zl-head">
        <span>Radio log</span>
        <span className="zl-spacer" />
        <span>{shown.length} / {entries.length}</span>
      </div>

      <div className="zl-filters">
        <input
          type="search"
          className="zl-search"
          placeholder="Search callsign, e.g. THY123"
          aria-label="Search the radio log by callsign"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
        <select className="zl-freq" aria-label="Frequency" value={frequency} onChange={(e) => setFrequency(e.target.value)}>
          <option value="">All freq</option>
          {frequencies.map((f) => (
            <option key={f} value={f}>{f}</option>
          ))}
        </select>
      </div>

      <div className="zl-scroll">
        {shown.length === 0 ? (
          <div className="zl-empty">{emptyText}</div>
        ) : (
          <ul className="zl-list">
            {shown.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  className="zl-line"
                  data-speaker={e.speaker}
                  data-selected={e.callsign !== null && e.callsign === selectedCallsign}
                  disabled={!e.callsign}
                  onClick={() => e.callsign && onSelect?.(e.callsign)}
                >
                  <span className="zl-time">{formatUtc(e.time)}</span>
                  <span className="zl-speaker" data-speaker={e.speaker}>{speakerLabel(e.speaker)}</span>
                  <span className="zl-callsign">{e.callsign ?? ''}</span>
                  <span className="zl-text">{e.text}</span>
                  <span className="zl-meta">
                    {e.controllerId ? `${e.controllerId} · ` : ''}{e.frequency}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

export default RadioLog;
