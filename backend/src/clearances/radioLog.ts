// FR-13: radio log of every instruction, readback and frequency change.
// Anyone can publish "radio.message" on the bus; this keeps the recent history.

import type { RadioLogEntry } from '../../../shared/apiTypes';
import type { EventBus } from '../core/bus';
import { newId, nowIso } from '../core/ids';

const MAX = 1000;

export class RadioLog {
  private entries: RadioLogEntry[] = [];

  constructor(private bus: EventBus) {
    bus.on('radio.message', (e) => {
      this.entries.push(e);
      if (this.entries.length > MAX) this.entries.shift();
    });
  }

  say(e: Omit<RadioLogEntry, 'id' | 'time'>): RadioLogEntry {
    const entry: RadioLogEntry = { ...e, id: newId('rad'), time: nowIso() };
    this.bus.emit('radio.message', entry);
    return entry;
  }

  list(opts: { callsign?: string; frequency?: string; limit?: number } = {}): RadioLogEntry[] {
    let out = this.entries;
    if (opts.callsign) out = out.filter((e) => e.callsign === opts.callsign!.toUpperCase());
    if (opts.frequency) out = out.filter((e) => e.frequency === opts.frequency);
    return out.slice(-(opts.limit ?? 200));
  }

  clear() {
    this.entries = [];
  }
}
