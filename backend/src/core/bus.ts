// Typed in-process event bus. Modules talk to each other only through this
// (NFR-07). It can be swapped for Redis Streams later without touching modules.

import { EventEmitter } from 'node:events';
import type { ZagrosEvents } from '../../../shared/apiTypes';

export type EventName = keyof ZagrosEvents;
type Handler<K extends EventName> = (payload: ZagrosEvents[K]) => void;
type AnyHandler = (event: EventName, payload: ZagrosEvents[EventName]) => void;

export class EventBus {
  private emitter = new EventEmitter();
  private anyHandlers: AnyHandler[] = [];

  constructor() {
    this.emitter.setMaxListeners(100);
  }

  emit<K extends EventName>(event: K, payload: ZagrosEvents[K]): void {
    for (const h of this.anyHandlers) {
      try {
        h(event, payload);
      } catch (err) {
        console.error('[bus] onAny handler failed', err);
      }
    }
    this.emitter.emit(event, payload);
  }

  on<K extends EventName>(event: K, handler: Handler<K>): () => void {
    // A failing listener must never stop the others (NFR-03).
    const safe = (payload: ZagrosEvents[K]) => {
      try {
        handler(payload);
      } catch (err) {
        console.error(`[bus] handler for "${event}" failed`, err);
      }
    };
    this.emitter.on(event, safe);
    return () => {
      this.emitter.off(event, safe);
    };
  }

  /** Subscribe to every event (used by the WebSocket gateway). */
  onAny(handler: AnyHandler): void {
    this.anyHandlers.push(handler);
  }
}
