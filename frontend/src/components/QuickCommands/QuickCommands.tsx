// Floating command card next to the selected aircraft on the map. It only offers
// what makes sense for the aircraft's current state and the controller's role,
// and sends each instruction straight to POST /clearances.

import { useEffect, useState } from 'react';
import type { ClearanceRequest, ClearanceType, Flight, Role } from '../../../../shared/apiTypes';
import type { ClearanceResult } from '../../../../shared/types';
import { FREQUENCIES, STATION_NAMES, TELEPHONY } from '../../../../shared/airport';
import { groundLine } from '../AirportMap/drawMap';

/** Same table as backend/src/clearances/permissions.ts (FR-15). */
const BY_ROLE: Record<Role, ClearanceType[]> = {
  approach: ['HEADING', 'ALTITUDE', 'SPEED', 'APPROACH', 'HOLD', 'RESUME', 'GOAROUND', 'CONTACT'],
  tower: ['LAND', 'GOAROUND', 'LINEUP', 'TAKEOFF', 'HEADING', 'ALTITUDE', 'SPEED', 'CONTACT'],
  ground: ['IFR', 'PUSHBACK', 'TAXI', 'CONTACT'],
  supervisor: ['HEADING', 'ALTITUDE', 'SPEED', 'APPROACH', 'LAND', 'GOAROUND', 'HOLD', 'RESUME', 'IFR', 'PUSHBACK', 'TAXI', 'LINEUP', 'TAKEOFF', 'CONTACT'],
  instructor: [],
  ops_readonly: [],
  admin: [],
};
const AIRBORNE = ['Inbound', 'Vectored', 'Holding', 'Final', 'GoAround', 'Airborne', 'Enroute'];

const PLAIN: Record<string, string> = {
  Inbound: 'Flying in, following the arrival route',
  Vectored: 'Following your heading / altitude / speed',
  Holding: 'Circling in the hold',
  Final: 'On final approach',
  GoAround: 'Going around',
  Airborne: 'Climbing out',
  Enroute: 'Overflying, other sector',
  Landed: 'Landed, braking on the runway',
  TakeOffRoll: 'Taking off',
  Pushback: 'Being pushed back by the tug',
  EngineStart: 'Starting engines, ready to taxi',
  Taxi: 'Taxiing to the holding point',
  TaxiIn: 'Taxiing to the stand',
  OnBlocks: 'Parked, turnaround in progress',
  Boarding: 'At the gate, needs IFR clearance',
  Cleared: 'Cleared, ready for push and start',
  HoldingPoint: 'Waiting at the holding point',
  LinedUp: 'Lined up, waiting for take-off clearance',
  Vacated: 'Off the runway, needs a taxi route',
  HandedOff: 'Handed off to Kirkuk',
};

const hhh = (h: number) => String(Math.round(h) % 360 || 360).padStart(3, '0');
const fl = (ft: number) => (ft >= 13000 ? `FL${Math.round(ft / 100)}` : `${Math.round(ft).toLocaleString('en-US')} ft`);
const telephony = (cs: string) => {
  const m = cs.match(/^([A-Z]+?)(\d.*)$/);
  return m && TELEPHONY[m[1]] ? `${TELEPHONY[m[1]]} ${m[2]}` : cs;
};

interface Btn { label: string; req: Omit<ClearanceRequest, 'callsign'>; tone?: 'go' | 'stop' }

interface Props {
  flight: Flight;
  role: Role | undefined;
  activeRunway: string | undefined;
  onSend: (req: ClearanceRequest) => Promise<ClearanceResult>;
  onClose: () => void;
}

export function QuickCommands({ flight: f, role, activeRunway, onSend, onClose }: Props) {
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<ClearanceResult | null>(null);
  const [hdg, setHdg] = useState('');
  useEffect(() => { setResult(null); setHdg(''); }, [f.callsign, f.state]);

  const rwy = f.runway ?? activeRunway ?? '36';
  const may = (t: ClearanceType) => !!role && BY_ROLE[role].includes(t);
  const myPos = role === 'approach' || role === 'tower' || role === 'ground' ? role : null;
  const otherFreq = myPos && f.position !== myPos && !f.emergency;

  const send = async (b: Btn) => {
    setBusy(true);
    const r = await onSend({ callsign: f.callsign, ...b.req });
    setResult(r.accepted ? { accepted: true, reason: b.label } : r);
    setBusy(false);
  };

  const main: Btn[] = [];
  const nav: Btn[] = [];
  const t = f.target;
  if (f.kind !== 'vehicle' && f.kind !== 'overflight') {
    switch (f.state) {
      case 'Final':
        if (!f.landingCleared) main.push({ label: `✓ Cleared to land RWY ${rwy}`, req: { type: 'LAND', runway: `RWY${rwy}` }, tone: 'go' });
        main.push({ label: 'Go around', req: { type: 'GOAROUND' }, tone: 'stop' });
        break;
      case 'Inbound':
      case 'Vectored':
        main.push({ label: `➜ Cleared ILS approach RWY ${rwy}`, req: { type: 'APPROACH', runway: `RWY${rwy}` }, tone: 'go' });
        main.push({ label: '◎ Hold', req: { type: 'HOLD' } });
        break;
      case 'Holding':
        main.push({ label: '➜ Leave the hold', req: { type: 'RESUME' }, tone: 'go' });
        main.push({ label: `Cleared approach RWY ${rwy}`, req: { type: 'APPROACH', runway: `RWY${rwy}` } });
        break;
      case 'GoAround':
        main.push({ label: `➜ Cleared approach RWY ${rwy}`, req: { type: 'APPROACH', runway: `RWY${rwy}` }, tone: 'go' });
        break;
      case 'Boarding':
        main.push({ label: '✓ Issue IFR clearance', req: { type: 'IFR', runway: `RWY${rwy}` }, tone: 'go' });
        break;
      case 'Cleared':
        main.push({ label: '⟲ Approve push & start', req: { type: 'PUSHBACK' }, tone: 'go' });
        break;
      case 'EngineStart':
        main.push({ label: `➜ Taxi to holding point · RWY ${rwy}`, req: { type: 'TAXI', runway: `RWY${rwy}` }, tone: 'go' });
        break;
      case 'Vacated':
        main.push({ label: '➜ Taxi to stand', req: { type: 'TAXI' }, tone: 'go' });
        break;
      case 'HoldingPoint':
        main.push({ label: `✈ Line up · cleared for take-off`, req: { type: 'TAKEOFF', runway: `RWY${rwy}` }, tone: 'go' });
        main.push({ label: 'Line up and wait', req: { type: 'LINEUP', runway: `RWY${rwy}` } });
        break;
      case 'LinedUp':
        main.push({ label: `✈ Cleared for take-off RWY ${rwy}`, req: { type: 'TAKEOFF', runway: `RWY${rwy}` }, tone: 'go' });
        break;
    }
    if (AIRBORNE.includes(f.state)) {
      const left = ((Math.round(t.headingDeg / 5) * 5 - 20 + 360) % 360) || 360;
      const right = ((Math.round(t.headingDeg / 5) * 5 + 20) % 360) || 360;
      const alt = Math.round(t.altitudeFt / 1000) * 1000;
      const spd = Math.round(t.speedKt / 10) * 10;
      nav.push(
        { label: `↺ HDG ${hhh(left)}`, req: { type: 'HEADING', value: left } },
        { label: `HDG ${hhh(right)} ↻`, req: { type: 'HEADING', value: right } },
        { label: `▲ ${fl(alt + 1000)}`, req: { type: 'ALTITUDE', value: Math.min(45000, alt + 1000) } },
        { label: `▼ ${fl(alt - 1000)}`, req: { type: 'ALTITUDE', value: Math.max(1000, alt - 1000) } },
        { label: `− ${Math.max(130, spd - 20)} kt`, req: { type: 'SPEED', value: Math.max(130, spd - 20) } },
        { label: `+ ${Math.min(350, spd + 20)} kt`, req: { type: 'SPEED', value: Math.min(350, spd + 20) } },
      );
    }
  }
  const mainOk = main.filter((b) => may(b.req.type));
  const navOk = nav.filter((b) => may(b.req.type));
  const canHdg = AIRBORNE.includes(f.state) && may('HEADING') && f.kind !== 'overflight';
  const nothing = !mainOk.length && !navOk.length;

  const status = f.track.onGround
    ? groundLine(f)
    : `${fl(f.track.altitudeFt)} · ${Math.round(f.track.groundSpeedKt)} kt · HDG ${hhh(f.track.headingDeg)}`;

  return (
    <div className="qc" onPointerDown={(e) => e.stopPropagation()}>
      <div className="qh">
        <b>{f.callsign}</b>
        <span className="tel">{telephony(f.callsign)}</span>
        <button className="qx" aria-label="Close" onClick={onClose}>×</button>
      </div>
      <div className="qs">
        {f.plan ? `${f.plan.aircraftType} ${f.plan.origin}→${f.plan.destination} · ` : ''}
        {status}
      </div>
      <div className="qp">{f.emergency ? `⚠ Squawk ${f.emergency} · ` : ''}{PLAIN[f.state] ?? f.state}</div>

      {otherFreq ? (
        <div className="qinfo">
          On {STATION_NAMES[f.position]} ({FREQUENCIES[f.position]}). Sign in as <b>{f.position}</b> to control it.
        </div>
      ) : f.kind === 'vehicle' ? (
        <div className="qinfo">Airport vehicle. Vehicles don't get ATC clearances here.</div>
      ) : nothing ? (
        <div className="qinfo">
          {role && BY_ROLE[role].length === 0 ? `Your role (${role}) watches but doesn't give clearances.` : 'Nothing to clear right now.'}
        </div>
      ) : (
        <>
          {mainOk.map((b) => (
            <button key={b.label} className={`full ${b.tone ?? ''}`} disabled={busy} onClick={() => send(b)}>{b.label}</button>
          ))}
          {navOk.length > 0 && (
            <div className="qgrid">
              {navOk.map((b) => (
                <button key={b.label} disabled={busy} onClick={() => send(b)}>{b.label}</button>
              ))}
            </div>
          )}
          {canHdg && (
            <form
              className="qhdg"
              onSubmit={(e) => {
                e.preventDefault();
                const v = Number(hdg);
                if (Number.isInteger(v) && v >= 1 && v <= 360) send({ label: `Heading ${hhh(v)}`, req: { type: 'HEADING', value: v } });
              }}
            >
              <span>Heading</span>
              <input value={hdg} onChange={(e) => setHdg(e.target.value.replace(/\D/g, '').slice(0, 3))} placeholder={hhh(t.headingDeg)} inputMode="numeric" />
              <button type="submit" disabled={busy}>Send</button>
            </form>
          )}
        </>
      )}
      {result && (
        <div className={result.accepted ? 'qok' : 'qwarn'}>
          {result.accepted ? `✓ ${result.reason}` : `⚠ ${result.reason}`}
        </div>
      )}
    </div>
  );
}

export default QuickCommands;
