import { describe, expect, it } from 'vitest';
import { AlertEngine } from '../backend/src/alerts/alertEngine';
import type { AlertCandidate, Detector } from '../backend/src/alerts/types';
import { EventBus } from '../backend/src/core/bus';
import { FlightStore } from '../backend/src/flights/flightStore';
import { RunwayService } from '../backend/src/runway/runwayService';
import { WeatherService } from '../backend/src/simulation/weather';

function setup(detectors: Record<string, Detector>) {
  const bus = new EventBus();
  const store = new FlightStore(bus);
  const engine = new AlertEngine(bus, store, new RunwayService(store, bus), new WeatherService(bus), () => '36', detectors);
  const events: string[] = [];
  bus.on('alert.raised', (a) => events.push(`raised:${a.key}`));
  bus.on('alert.cleared', (a) => events.push(`cleared:${a.key}`));
  return { engine, events };
}

const candidate = (key: string): AlertCandidate => ({
  key,
  type: 'STCA',
  severity: 'alert',
  flightIds: ['a', 'b'],
  callsigns: ['A', 'B'],
  message: 'test',
});

describe('AlertEngine', () => {
  it('raises once, keeps while active, clears when gone', () => {
    let active = true;
    const { engine, events } = setup({ STCA: () => (active ? [candidate('STCA:a|b')] : []) });
    engine.evaluate();
    engine.evaluate();
    expect(events).toEqual(['raised:STCA:a|b']);
    active = false;
    engine.evaluate();
    expect(events).toEqual(['raised:STCA:a|b', 'cleared:STCA:a|b']);
    expect(engine.list()).toHaveLength(0);
  });

  it('NFR-03: a crashing detector keeps its alerts visible but unconfirmed', () => {
    let crash = false;
    const { engine } = setup({
      STCA: () => {
        if (crash) throw new Error('boom');
        return [candidate('STCA:a|b')];
      },
    });
    engine.evaluate();
    crash = true;
    const list = engine.evaluate();
    const stca = list.find((a) => a.key === 'STCA:a|b');
    expect(stca?.status).toBe('active');
    expect(stca?.confirmed).toBe(false);
    expect(list.some((a) => a.type === 'SYSTEM')).toBe(true);
  });

  it('acknowledgement records the controller', () => {
    const { engine } = setup({ STCA: () => [candidate('STCA:a|b')] });
    const [a] = engine.evaluate();
    expect(engine.acknowledge(a.id, 'APP1').acknowledgedBy).toBe('APP1');
  });
});
