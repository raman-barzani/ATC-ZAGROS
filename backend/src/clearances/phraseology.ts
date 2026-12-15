// English radio phraseology (FR-13 / FR-20) for instructions and pilot readbacks.

import { FREQUENCIES, STATION_NAMES, TELEPHONY } from '../../../shared/airport';
import type { Clearance, Flight, Position, Wind } from '../../../shared/apiTypes';
import { headingDiff } from '../core/geo';

const TRANSITION_ALTITUDE_FT = 13000;

/** "PGT1831" -> "Sunturk 1831" */
export function telephony(callsign: string): string {
  const m = callsign.match(/^([A-Z]\d|[A-Z]+?)(\d+[A-Z]*)$/);
  if (m) {
    const name = TELEPHONY[m[1]] ?? TELEPHONY[callsign.slice(0, 3)];
    if (name) return `${name} ${m[2]}`;
  }
  const three = TELEPHONY[callsign.slice(0, 3)];
  if (three) return `${three} ${callsign.slice(3)}`;
  return callsign.replace(/-/g, ' ');
}

export function altitudeWords(ft: number): string {
  return ft >= TRANSITION_ALTITUDE_FT ? `flight level ${Math.round(ft / 100)}` : `altitude ${ft} feet`;
}

const windWords = (w: Wind) =>
  `wind ${String(Math.round(w.directionDeg)).padStart(3, '0')} degrees ${Math.round(w.speedKt)} knots`;

const hdg = (n: number) => String(Math.round(n) % 360 || 360).padStart(3, '0');

export function stationFor(frequency: string): string {
  const pos = (Object.keys(FREQUENCIES) as Position[]).find((p) => FREQUENCIES[p] === frequency);
  return pos ? STATION_NAMES[pos] : 'next station';
}

export function buildPhraseology(
  c: Pick<Clearance, 'type' | 'value' | 'runway' | 'frequency'>,
  f: Flight,
  ctx: { wind: Wind; taxiRoute?: string[]; destination?: string },
): { instruction: string; readback: string } {
  const cs = telephony(f.callsign);
  const rwy = c.runway ?? f.runway ?? '';
  let instruction = '';
  let readback = '';

  switch (c.type) {
    case 'HEADING': {
      const dir = headingDiff(f.track.headingDeg, c.value ?? 0) < 0 ? 'left' : 'right';
      instruction = `${cs}, turn ${dir} heading ${hdg(c.value ?? 0)}`;
      readback = `Turn ${dir} heading ${hdg(c.value ?? 0)}, ${cs}`;
      break;
    }
    case 'ALTITUDE': {
      const v = c.value ?? 0;
      const verb = v > f.track.altitudeFt ? 'climb' : 'descend';
      instruction = `${cs}, ${verb} ${altitudeWords(v)}`;
      readback = `${cap(verb)} ${altitudeWords(v)}, ${cs}`;
      break;
    }
    case 'SPEED': {
      const v = c.value ?? 0;
      const verb = v < f.track.groundSpeedKt ? 'reduce' : 'increase';
      instruction = `${cs}, ${verb} speed ${v} knots`;
      readback = `${cap(verb)} speed ${v} knots, ${cs}`;
      break;
    }
    case 'APPROACH':
      instruction = `${cs}, cleared ILS approach runway ${rwy}`;
      readback = `Cleared ILS approach runway ${rwy}, ${cs}`;
      break;
    case 'LAND':
      instruction = `${cs}, runway ${rwy}, ${windWords(ctx.wind)}, cleared to land`;
      readback = `Cleared to land runway ${rwy}, ${cs}`;
      break;
    case 'GOAROUND':
      instruction = `${cs}, go around, climb altitude 4000 feet, fly runway heading`;
      readback = `Going around, ${cs}`;
      break;
    case 'HOLD':
      instruction = `${cs}, hold present position, right turns, expect further clearance in 10 minutes`;
      readback = `Holding present position, ${cs}`;
      break;
    case 'RESUME':
      instruction = `${cs}, leave the hold, proceed to final approach fix`;
      readback = `Leaving the hold, ${cs}`;
      break;
    case 'IFR':
      instruction = `${cs}, cleared to ${ctx.destination ?? f.plan?.destination ?? 'destination'}, runway ${rwy}, climb ${altitudeWords(c.value ?? 12000)}, squawk ${f.squawk}`;
      readback = `Cleared to ${ctx.destination ?? f.plan?.destination}, runway ${rwy}, ${altitudeWords(c.value ?? 12000)}, squawk ${f.squawk}, ${cs}`;
      break;
    case 'PUSHBACK':
      instruction = `${cs}, pushback and start-up approved`;
      readback = `Pushback and start-up approved, ${cs}`;
      break;
    case 'TAXI': {
      const route = ctx.taxiRoute ?? [];
      const dest = route[route.length - 1] ?? '';
      const via = route.slice(0, -1).join(', ');
      const target = f.kind === 'departure' ? `holding point ${dest} runway ${rwy}` : `stand ${dest}`;
      instruction = `${cs}, taxi to ${target} via ${via}`;
      readback = `Taxi to ${target} via ${via}, ${cs}`;
      break;
    }
    case 'LINEUP':
      instruction = `${cs}, runway ${rwy}, line up and wait`;
      readback = `Lining up and waiting runway ${rwy}, ${cs}`;
      break;
    case 'TAKEOFF':
      instruction = `${cs}, runway ${rwy}, ${windWords(ctx.wind)}, cleared for take-off`;
      readback = `Cleared for take-off runway ${rwy}, ${cs}`;
      break;
    case 'CONTACT': {
      const station = stationFor(c.frequency ?? '');
      instruction = `${cs}, contact ${station} ${c.frequency}`;
      readback = `${station} ${c.frequency}, ${cs}`;
      break;
    }
  }
  // Lost-comms aircraft cannot read back (squawk 7600).
  if (f.squawk === '7600') readback = '(no reply - radio failure)';
  return { instruction, readback };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
