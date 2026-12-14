import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { ClearanceRequest, ClearanceType } from '../../../../shared/types';
import { stateLabel } from '../FlightStrips/stripLogic';
import {
  ALL_COMMANDS,
  VALIDATORS,
  commandAvailability,
  describeRequest,
} from './commandLogic';
import type { InstructionType } from './commandLogic';
import { buildCss } from './commandTheme';
import type { CommandPanelProps } from './types';

interface Outcome {
  type: ClearanceType;
  text: string;
  accepted: boolean;
}

type Inputs = Record<InstructionType, string>;
type Errors = Partial<Record<InstructionType, string>>;

const EMPTY_INPUTS: Inputs = { HEADING: '', ALTITUDE: '', SPEED: '' };

const INSTRUCTIONS: { type: InstructionType; label: string; unit: string }[] = [
  { type: 'HEADING', label: 'Heading', unit: '\u00b0' },
  { type: 'ALTITUDE', label: 'Altitude', unit: 'ft' },
  { type: 'SPEED', label: 'Speed', unit: 'kt' },
];

export function CommandPanel({
  flight,
  activeRunway,
  allowedCommands = ALL_COMMANDS,
  disabled = false,
  onIssue,
  theme = 'night',
  className,
}: CommandPanelProps) {
  const [inputs, setInputs] = useState<Inputs>(EMPTY_INPUTS);
  const [errors, setErrors] = useState<Errors>({});
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<Outcome | null>(null);
  const callsign = flight?.callsign ?? null;
  // Remembers the selected aircraft so a slow reply for a previous one can be ignored.
  const currentCallsign = useRef<string | null>(callsign);

  // Selecting another aircraft clears the form and the last message.
  useEffect(() => {
    currentCallsign.current = callsign;
    setInputs(EMPTY_INPUTS);
    setErrors({});
    setOutcome(null);
  }, [callsign]);

  const availability = (type: ClearanceType) => commandAvailability(type, flight, activeRunway, allowedCommands);
  // Everything stays locked while a request is waiting for the backend.
  const locked = disabled || busy;

  const send = async (request: ClearanceRequest) => {
    setBusy(true);
    setOutcome(null);
    const text = describeRequest(request);
    try {
      const result = await onIssue(request);
      // The user has already selected another aircraft, so this reply is not shown.
      if (currentCallsign.current !== request.callsign) return;
      setOutcome({
        type: request.type,
        accepted: result.accepted,
        text: result.accepted
          ? `${text} sent to ${request.callsign}`
          : `Rejected: ${result.reason ?? 'no reason given'}`,
      });
      if (result.accepted && request.type in EMPTY_INPUTS) {
        setInputs((prev) => ({ ...prev, [request.type]: '' }));
      }
    } catch {
      if (currentCallsign.current !== request.callsign) return;
      setOutcome({ type: request.type, accepted: false, text: 'Could not send the clearance. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const submitInstruction = (type: InstructionType) => (event: FormEvent) => {
    event.preventDefault();
    if (!flight || locked || !availability(type).enabled) return;
    const result = VALIDATORS[type](inputs[type]);
    if (!result.ok) {
      setErrors((prev) => ({ ...prev, [type]: result.error }));
      return;
    }
    setErrors((prev) => ({ ...prev, [type]: undefined }));
    void send({ callsign: flight.callsign, type, value: result.value });
  };

  const sendClearance = (type: 'LANDING' | 'TAKEOFF' | 'GO_AROUND') => {
    if (!flight || locked || !availability(type).enabled) return;
    void send({ callsign: flight.callsign, type, runwayId: type === 'GO_AROUND' ? undefined : activeRunway });
  };

  const rootClass = `zc-${theme}${className ? ` ${className}` : ''}`;
  // After a rejected landing the Go around button is highlighted, as in SD-01.
  const suggestGoAround = outcome?.type === 'LANDING' && !outcome.accepted;

  const clearanceButton = (type: 'LANDING' | 'TAKEOFF' | 'GO_AROUND', label: string, kind: string) => {
    const state = availability(type);
    return (
      <button
        type="button"
        className="zc-btn"
        data-kind={kind}
        data-suggested={type === 'GO_AROUND' && suggestGoAround}
        disabled={locked || !state.enabled}
        title={state.enabled ? undefined : state.reason}
        onClick={() => sendClearance(type)}
      >
        {label}
      </button>
    );
  };

  return (
    <div className={rootClass} role="region" aria-label="Command panel">
      <style dangerouslySetInnerHTML={{ __html: buildCss(theme) }} />
      {!flight ? (
        <div className="zc-empty">Select an aircraft on the scope or a flight strip.</div>
      ) : (
        <>
          <div className="zc-head">
            <span className="zc-callsign">{flight.callsign}</span>
            <span className="zc-state">{stateLabel(flight.state)}</span>
          </div>
          <div className="zc-current">
            HDG {Math.round(flight.headingDeg)}&deg; &nbsp; ALT {Math.round(flight.altitudeFt)} ft &nbsp; SPD {Math.round(flight.groundSpeedKt)} kt
          </div>

          <div className="zc-section">Instructions</div>
          {INSTRUCTIONS.map(({ type, label, unit }) => {
            const state = availability(type);
            const error = errors[type];
            const id = `zc-${type.toLowerCase()}`;
            return (
              <div key={type}>
                <form className="zc-form" onSubmit={submitInstruction(type)} noValidate>
                  <label className="zc-label" htmlFor={id}>{label}</label>
                  <input
                    id={id}
                    className="zc-input"
                    inputMode="numeric"
                    autoComplete="off"
                    maxLength={5}
                    value={inputs[type]}
                    placeholder={
                      type === 'HEADING' ? String(Math.round(flight.headingDeg))
                        : type === 'ALTITUDE' ? String(Math.round(flight.altitudeFt / 100) * 100)
                          : String(Math.round(flight.groundSpeedKt))
                    }
                    disabled={locked || !state.enabled}
                    title={state.enabled ? undefined : state.reason}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${id}-error` : undefined}
                    onChange={(e) => {
                      const value = e.target.value;
                      setInputs((prev) => ({ ...prev, [type]: value }));
                      setErrors((prev) => ({ ...prev, [type]: undefined }));
                    }}
                  />
                  <span className="zc-unit">{unit}</span>
                  <button type="submit" className="zc-btn" data-kind="primary" disabled={locked || !state.enabled}>
                    Send
                  </button>
                </form>
                {error && <p id={`${id}-error`} className="zc-field-error">{error}</p>}
              </div>
            );
          })}

          <div className="zc-section">Clearances</div>
          <div className="zc-clearances">
            {clearanceButton('LANDING', `Cleared to land${activeRunway ? ` ${activeRunway}` : ''}`, 'good')}
            {clearanceButton('TAKEOFF', `Cleared for take-off${activeRunway ? ` ${activeRunway}` : ''}`, 'good')}
            {clearanceButton('GO_AROUND', 'Go around', 'warn')}
          </div>

          <div role="status" aria-live="polite">
            {busy && <div className="zc-outcome">Sending...</div>}
            {outcome && !busy && (
              <div className="zc-outcome" data-accepted={outcome.accepted}>{outcome.text}</div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

export default CommandPanel;
