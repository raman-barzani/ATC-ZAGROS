import { useEffect, useMemo, useRef } from 'react';
import { formatLevel, isEmergency, routeText, splitBays, stateLabel, stateTone } from './stripLogic';
import { buildCss } from './stripTheme';
import type { FlightStripsProps, StripFlight } from './types';

interface BayProps {
  title: string;
  emptyText: string;
  flights: StripFlight[];
  selectedCallsign: string | null;
  alerted: Set<string>;
  onSelect?: (callsign: string) => void;
  register: (callsign: string, el: HTMLButtonElement | null) => void;
}

function Bay({ title, emptyText, flights, selectedCallsign, alerted, onSelect, register }: BayProps) {
  return (
    <section aria-label={title}>
      <div className="zs-title">
        <span>{title}</span>
        <span>{flights.length}</span>
      </div>
      {flights.length === 0 ? (
        <div className="zs-empty">{emptyText}</div>
      ) : (
        <ul className="zs-list">
          {flights.map((f) => (
            <li key={f.callsign}>
              <button
                type="button"
                className="zs-strip"
                ref={(el) => register(f.callsign, el)}
                aria-pressed={f.callsign === selectedCallsign}
                data-alert={alerted.has(f.callsign)}
                data-emergency={isEmergency(f)}
                onClick={() => onSelect?.(f.callsign)}
              >
                <span className="zs-bar" data-kind={f.kind} />
                <span className="zs-body">
                  <span className="zs-row">
                    <span className="zs-callsign">{f.callsign}</span>
                    <span className="zs-muted">{f.flightPlan?.aircraftType ?? ''}</span>
                    <span className="zs-spacer" />
                    <span className="zs-badge" data-tone={stateTone(f.state)}>{stateLabel(f.state)}</span>
                  </span>
                  <span className="zs-row">
                    <span>{routeText(f.flightPlan)}</span>
                    <span className="zs-spacer" />
                    <span className="zs-muted">{f.flightPlan ? formatLevel(f.flightPlan.requestedLevel) : ''}</span>
                    <span className="zs-muted">SQ {f.squawk}</span>
                  </span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export function FlightStrips({
  flights,
  selectedCallsign = null,
  onSelect,
  alertedCallsigns = [],
  theme = 'night',
  className,
}: FlightStripsProps) {
  const { arrivals, departures } = useMemo(() => splitBays(flights), [flights]);
  const alerted = useMemo(() => new Set(alertedCallsigns), [alertedCallsigns]);
  const elements = useRef(new Map<string, HTMLButtonElement>());

  const register = (callsign: string, el: HTMLButtonElement | null) => {
    if (el) elements.current.set(callsign, el);
    else elements.current.delete(callsign);
  };

  // When an aircraft is selected on the scope, scroll its strip into view.
  useEffect(() => {
    if (!selectedCallsign) return;
    elements.current.get(selectedCallsign)?.scrollIntoView?.({ block: 'nearest' });
  }, [selectedCallsign]);

  return (
    <div className={`zs-${theme}${className ? ` ${className}` : ''}`} role="region" aria-label="Flight strips">
      <style dangerouslySetInnerHTML={{ __html: buildCss(theme) }} />
      <Bay title="Arrivals" emptyText="No arrivals" flights={arrivals} selectedCallsign={selectedCallsign}
        alerted={alerted} onSelect={onSelect} register={register} />
      <Bay title="Departures" emptyText="No departures" flights={departures} selectedCallsign={selectedCallsign}
        alerted={alerted} onSelect={onSelect} register={register} />
    </div>
  );
}

export default FlightStrips;
