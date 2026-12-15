// Frontend helper for talking to the ZAGROS backend.
// Needs: npm install socket.io-client   (in the frontend project)
//
//   const api = createZagrosApi('http://localhost:4000');
//   await api.login('tower', 'zagros123');
//   api.connect({ onSnapshot: (s) => draw(s), onAlert: (a) => beep(a) });
//   await api.clearance({ callsign: 'PGT1831', type: 'LAND', runway: 'RWY36' });

import { io, type Socket } from 'socket.io-client';
import type { Alert, Clearance, ClearanceRequest, RadioLogEntry, Snapshot } from '../../../shared/apiTypes';

export class ApiError extends Error {
  constructor(public status: number, public code: string, message: string) {
    super(message);
  }
}

export function createZagrosApi(baseUrl: string) {
  let token: string | null = null;
  let socket: Socket | null = null;

  async function call<T>(method: string, path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 204) return undefined as T;
    const data = await res.json();
    if (!res.ok) throw new ApiError(res.status, data.error, data.message); // e.g. 409 RUNWAY_NOT_CLEAR
    return data as T;
  }

  return {
    async login(username: string, password: string, otp?: string) {
      const r = await call<{ token: string; user: { id: string; role: string; name: string } }>('POST', '/auth/login', { username, password, otp });
      token = r.token;
      return r.user;
    },

    /** Live updates. Snapshot arrives every simulated second. */
    connect(handlers: {
      onSnapshot?: (s: Snapshot) => void;
      onAlert?: (a: Alert) => void;
      onAlertCleared?: (a: Alert) => void;
      onRadio?: (r: RadioLogEntry) => void;
      onClearance?: (c: Clearance) => void;
    }) {
      socket?.disconnect();
      socket = io(baseUrl, { auth: { token } });
      if (handlers.onSnapshot) socket.on('snapshot', handlers.onSnapshot);
      if (handlers.onAlert) socket.on('alert.raised', handlers.onAlert);
      if (handlers.onAlertCleared) socket.on('alert.cleared', handlers.onAlertCleared);
      if (handlers.onRadio) socket.on('radio.message', handlers.onRadio);
      if (handlers.onClearance) socket.on('clearance.issued', handlers.onClearance);
      return () => socket?.disconnect();
    },

    snapshot: () => call<Snapshot>('GET', '/snapshot'),

    /** Sends an Idempotency-Key so a double click never issues twice (NFR-06). */
    clearance: (req: ClearanceRequest) =>
      call<{ clearance: Clearance; duplicate: boolean }>('POST', '/clearances', req, {
        'Idempotency-Key': req.idempotencyKey ?? crypto.randomUUID(),
      }),

    ackAlert: (id: string) => call<Alert>('POST', `/alerts/${id}/ack`),
    radio: (callsign?: string) => call<RadioLogEntry[]>('GET', `/radio${callsign ? `?callsign=${callsign}` : ''}`),
    runScenario: (name: string) => call('POST', `/sim/scenarios/${name}`),
    pause: () => call('POST', '/sim/pause'),
    resume: () => call('POST', '/sim/start'),
    setSpeed: (speed: 1 | 2 | 4 | 8) => call('POST', '/sim/speed', { speed }),
    setAiAssist: (on: boolean) => call('POST', '/sim/ai-assist', { on }),
  };
}
