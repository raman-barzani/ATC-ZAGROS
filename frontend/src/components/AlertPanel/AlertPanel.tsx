import { useEffect, useMemo, useRef, useState } from 'react';
import {
  alertLabel,
  callsignText,
  formatUtc,
  isOpen,
  muteRemaining,
  newBeepAlerts,
  openCount,
  sortAlerts,
  visibleAlerts,
} from './alertLogic';
import { buildCss } from './alertTheme';
import type { Alert, AlertPanelProps } from './types';

/** A short beep for a new alert. Sound is optional, so any error (for example no audio device) is ignored. */
function playBeep(audio: { current: AudioContext | null }) {
  try {
    if (audio.current === null) audio.current = new AudioContext();
    const ctx = audio.current;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
  } catch {
    // no sound available
  }
}

/** Which of the three states an alert is in, for the styles. */
function stateOf(a: Alert): 'open' | 'acked' | 'cleared' {
  if (a.status === 'cleared') return 'cleared';
  if (a.acknowledgedBy !== null) return 'acked';
  return 'open';
}

export function AlertPanel({
  alerts,
  selectedCallsign = null,
  onSelect,
  onAcknowledge,
  showCleared = false,
  muteSeconds = 60,
  sound = true,
  theme = 'night',
  className,
}: AlertPanelProps) {
  const shown = useMemo(() => sortAlerts(visibleAlerts(alerts, showCleared)), [alerts, showCleared]);
  const open = openCount(alerts);

  const [mutedUntil, setMutedUntil] = useState<number | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const remaining = muteRemaining(mutedUntil, now);

  const seen = useRef<Set<string> | null>(null);
  const audio = useRef<AudioContext | null>(null);

  // While muted, tick once a second so the countdown updates, then unmute at the end.
  useEffect(() => {
    if (mutedUntil === null) return;
    const timer = setInterval(() => {
      const t = Date.now();
      setNow(t);
      if (t >= mutedUntil) setMutedUntil(null);
    }, 1000);
    return () => clearInterval(timer);
  }, [mutedUntil]);

  // Beep once when a new open red or amber alert arrives.
  // Alerts that were already there when the panel opened do not beep.
  useEffect(() => {
    if (seen.current === null) {
      seen.current = new Set(alerts.map((a) => a.id));
      return;
    }
    const fresh = newBeepAlerts(seen.current, alerts);
    for (const a of alerts) seen.current.add(a.id);
    const muted = mutedUntil !== null && Date.now() < mutedUntil;
    if (fresh.length > 0 && sound && !muted) playBeep(audio);
  }, [alerts, sound, mutedUntil]);

  const toggleMute = () => {
    if (remaining > 0) {
      setMutedUntil(null);
      return;
    }
    const t = Date.now();
    setNow(t);
    setMutedUntil(t + muteSeconds * 1000);
  };

  return (
    <div className={`za-${theme}${className ? ` ${className}` : ''}`} role="region" aria-label="Safety alerts">
      <style dangerouslySetInnerHTML={{ __html: buildCss(theme) }} />
      <div className="za-head">
        <span>Alerts</span>
        <span className="za-count" data-open={open > 0} aria-live="polite">{open} open</span>
        <span className="za-spacer" />
        <button type="button" className="za-btn" aria-pressed={remaining > 0} onClick={toggleMute}>
          {remaining > 0 ? `Muted ${remaining}s` : 'Mute'}
        </button>
      </div>

      {shown.length === 0 ? (
        <div className="za-empty">No active alerts</div>
      ) : (
        <ul className="za-list">
          {shown.map((a) => {
            const first = a.callsigns[0];
            const selected = selectedCallsign !== null && a.callsigns.includes(selectedCallsign);
            const state = stateOf(a);
            return (
              <li key={a.id} className="za-alert" data-severity={a.severity} data-state={state}
                data-open={isOpen(a)} data-selected={selected}>
                <button type="button" className="za-main" disabled={!first} onClick={() => first && onSelect?.(first)}>
                  <span className="za-row">
                    <span className="za-type">{alertLabel(a.type)}</span>
                    {a.confirmed ? null : <span className="za-tag" title="Not confirmed by the second check yet">UNCONFIRMED</span>}
                    <span className="za-spacer" />
                    <span className="za-muted">{formatUtc(a.raisedAt)}</span>
                  </span>
                  <span className="za-row">
                    <span className="za-callsigns">{callsignText(a.callsigns)}</span>
                  </span>
                  {a.message ? (
                    <span className="za-row">
                      <span className="za-muted">{a.message}</span>
                    </span>
                  ) : null}
                </button>
                {state === 'open' ? (
                  <button type="button" className="za-ack" aria-label={`Acknowledge ${alertLabel(a.type)} alert`}
                    onClick={() => onAcknowledge?.(a.id)}>
                    ACK
                  </button>
                ) : (
                  <span className="za-acked">
                    <span>{state === 'cleared' ? 'CLEARED' : 'ACKED'}</span>
                    {state === 'acked' && a.acknowledgedBy ? <span>{a.acknowledgedBy}</span> : null}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export default AlertPanel;
