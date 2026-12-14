import { useMemo, useState } from 'react';
import { formatUtc, kindLabel, newestFirst, onlyCallsign, searchByCallsign } from './logLogic';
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

  const shown = useMemo(() => {
    const forFlight = onlySelected ? onlyCallsign(entries, selectedCallsign) : entries;
    return newestFirst(searchByCallsign(forFlight, query));
  }, [entries, onlySelected, selectedCallsign, query]);

  return (
    <div className={`zl-${theme}${className ? ` ${className}` : ''}`} role="region" aria-label="Radio and system log">
      <style dangerouslySetInnerHTML={{ __html: buildCss(theme) }} />
      <div className="zl-head">
        <span>Radio &amp; system log</span>
        <span className="zl-spacer" />
        <span>{shown.length} / {entries.length}</span>
      </div>

      <input
        type="search"
        className="zl-search"
        placeholder="Search callsign, e.g. THY123"
        aria-label="Search the log by callsign"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="zl-scroll">
        {shown.length === 0 ? (
          <div className="zl-empty">{query ? `No lines for "${query.toUpperCase()}"` : 'Nothing logged yet'}</div>
        ) : (
          <ul className="zl-list">
            {shown.map((e) => (
              <li key={e.id}>
                <button
                  type="button"
                  className="zl-line"
                  data-kind={e.kind}
                  data-selected={e.callsign !== undefined && e.callsign === selectedCallsign}
                  disabled={!e.callsign}
                  onClick={() => e.callsign && onSelect?.(e.callsign)}
                >
                  <span className="zl-time">{formatUtc(e.time)}</span>
                  <span className="zl-kind" data-kind={e.kind}>{kindLabel(e.kind)}</span>
                  <span className="zl-callsign">{e.callsign ?? ''}</span>
                  <span className="zl-text">{e.text}</span>
                  {e.controllerId ? <span className="zl-ctrl">{e.controllerId}</span> : null}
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
