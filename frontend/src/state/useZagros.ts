// One hook that owns the connection to the backend: login, the live snapshot
// over Socket.IO, the radio log, and sending clearances.

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ApiError, createZagrosApi } from '../api/client';
import type { ClearanceRequest as ApiClearanceRequest, RadioLogEntry, Role, Snapshot } from '../../../shared/apiTypes';
import type { ClearanceRequest as UiClearanceRequest, ClearanceResult } from '../../../shared/types';
import { addEntry } from '../components/RadioLog';
import { toApiClearance } from './adapters';

export const API_URL: string = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export interface User {
  id: string;
  role: Role;
  name: string;
}

function message(err: unknown): string {
  if (err instanceof ApiError) return err.message;
  if (err instanceof TypeError) return `Can't reach the backend at ${API_URL}. Is it running (npm run dev)?`;
  return err instanceof Error ? err.message : String(err);
}

export function useZagros() {
  const api = useMemo(() => createZagrosApi(API_URL), []);
  const [user, setUser] = useState<User | null>(null);
  const [snapshot, setSnapshot] = useState<Snapshot | null>(null);
  const [radio, setRadio] = useState<RadioLogEntry[]>([]);
  const [error, setError] = useState<string | null>(null);
  const lastTick = useRef(0);
  const [live, setLive] = useState(false);

  const login = useCallback(
    async (username: string, password: string, otp?: string) => {
      setError(null);
      try {
        const u = await api.login(username, password, otp || undefined);
        setUser(u as User);
      } catch (e) {
        setError(message(e));
      }
    },
    [api],
  );

  // Once logged in: load the radio history, then listen for live updates.
  useEffect(() => {
    if (!user) return;
    api.radio().then(setRadio).catch((e) => setError(message(e)));
    const disconnect = api.connect({
      onSnapshot: (s) => {
        lastTick.current = Date.now();
        setSnapshot(s);
      },
      onRadio: (r) => setRadio((prev) => addEntry(prev, r)),
    });
    // "Live" turns off if no snapshot has arrived for 3 seconds.
    const timer = setInterval(() => setLive(Date.now() - lastTick.current < 3000), 1000);
    return () => {
      clearInterval(timer);
      disconnect();
    };
  }, [api, user]);

  const logout = useCallback(() => {
    setUser(null);
    setSnapshot(null);
    setRadio([]);
  }, []);

  /** Used by the command panel. A refusal (e.g. 409 RUNWAY_NOT_CLEAR) comes back as accepted: false. */
  const issue = useCallback(
    async (req: UiClearanceRequest): Promise<ClearanceResult> => {
      try {
        await api.clearance(toApiClearance(req));
        return { accepted: true };
      } catch (e) {
        return { accepted: false, reason: message(e) };
      }
    },
    [api],
  );

  /** Sends a backend clearance as-is (used by the quick-command card on the map). */
  const send = useCallback(
    async (req: ApiClearanceRequest): Promise<ClearanceResult> => {
      try {
        await api.clearance(req);
        return { accepted: true };
      } catch (e) {
        return { accepted: false, reason: message(e) };
      }
    },
    [api],
  );

  /** Runs any backend call and shows its error in the top bar instead of crashing. */
  const run = useCallback(async (fn: () => Promise<unknown>) => {
    try {
      setError(null);
      await fn();
    } catch (e) {
      setError(message(e));
    }
  }, []);

  return { api, user, snapshot, radio, error, live, login, logout, issue, send, run, setError };
}
