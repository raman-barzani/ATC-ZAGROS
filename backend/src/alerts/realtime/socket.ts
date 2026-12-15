// WebSocket gateway (Socket.IO). Pushes a full snapshot every simulation
// tick (<= 1 s, NFR-01) plus discrete events as they happen.
//
// Client:
//   const socket = io(API_URL, { auth: { token } });
//   socket.on('snapshot', (s: Snapshot) => ...);
//   socket.on('alert.raised', (a: Alert) => ...);

import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import type { ZagrosEvents } from '../../../shared/apiTypes';
import type { Zagros } from '../container';
import type { AuthService } from '../core/auth';

const FORWARDED: Array<keyof ZagrosEvents> = [
  'clearance.issued',
  'alert.raised',
  'alert.updated',
  'alert.cleared',
  'radio.message',
  'runway.changed',
  'weather.changed',
  'flight.created',
  'flight.removed',
  'flight.stateChanged',
  'sim.status',
];

export function attachRealtime(server: HttpServer, zg: Zagros, auth: AuthService, corsOrigin: string[]) {
  const io = new Server(server, { cors: { origin: corsOrigin } });

  io.use((socket, next) => {
    try {
      socket.data.user = auth.verify(socket.handshake.auth?.token as string | undefined);
      next();
    } catch {
      next(new Error('unauthorized'));
    }
  });

  io.on('connection', (socket) => {
    // Each controller position joins its own room (FR-25), e.g. for frequency-specific radio.
    socket.join(`role:${socket.data.user.role}`);
    socket.emit('snapshot', zg.snapshot());
    socket.on('snapshot:request', () => socket.emit('snapshot', zg.snapshot()));
  });

  zg.bus.on('sim.tick', () => {
    if (io.engine.clientsCount > 0) io.emit('snapshot', zg.snapshot());
  });

  zg.bus.onAny((event, payload) => {
    if (FORWARDED.includes(event)) io.emit(event, payload);
  });

  return io;
}
