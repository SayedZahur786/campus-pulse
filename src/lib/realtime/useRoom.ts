// S5. Real-time room state. The exported signature is FROZEN; `?mock=<fixtureKey>` returns a fixture.
// Sync = Realtime version ping ("v" on room:CODE) + personalized GET /state, with a 2s poll as fallback.
'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { RoomState } from '@/lib/contracts/types';
import { getFixture } from '@/lib/mock/fixtures';
import { api } from '@/lib/client/api';
import { POLL_MS } from '@/lib/contracts/constants';
import { onRoomEvent } from './channel';
import { isStale, measureSkew, pickNewer, secondsLeft as computeSecondsLeft } from './sync';

export interface UseRoomResult {
  state: RoomState | null;
  loading: boolean;
  error?: string;
  /** Skew-corrected seconds left in the current phase. */
  secondsLeft: number | null;
  refresh: () => Promise<void>;
}

const FAILS_BEFORE_ERROR = 2;

export function useRoom(code: string): UseRoomResult {
  const mockKey = useSearchParams().get('mock');
  const mock = useMockRoom(mockKey);
  const live = useLiveRoom(mockKey ? null : code);
  return mockKey ? mock : live;
}

function useMockRoom(key: string | null): UseRoomResult {
  const state = key ? getFixture(key) : null;
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  useEffect(() => {
    if (!state?.round?.phaseEndsAt) return;
    const total = Math.max(1, Math.round((Date.parse(state.round.phaseEndsAt) - Date.parse(state.serverNow)) / 1000));
    setSecondsLeft(total);
    const t = setInterval(() => setSecondsLeft((s) => (s === null || s <= 0 ? total : s - 1)), 1000);
    return () => clearInterval(t);
  }, [state]);
  return {
    state,
    loading: false,
    error: key && !state ? `Unknown fixture "${key}"` : undefined,
    secondsLeft,
    refresh: async () => {},
  };
}

function useLiveRoom(code: string | null): UseRoomResult {
  const [state, setState] = useState<RoomState | null>(null);
  const [error, setError] = useState<string>();
  const [now, setNow] = useState(() => Date.now());
  const skew = useRef(0);
  const stateRef = useRef<RoomState | null>(null);
  const fails = useRef(0);
  const inflight = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  const refresh = useCallback(async (): Promise<void> => {
    if (!code) return;
    // Coalesce: one request at a time; if asked again mid-flight, fetch once more afterwards.
    if (inflight.current) {
      again.current = true;
      return inflight.current;
    }
    inflight.current = (async () => {
      do {
        again.current = false;
        try {
          const next = await api.state(code);
          skew.current = measureSkew(next.serverNow, Date.now());
          const merged = pickNewer(stateRef.current, next);
          stateRef.current = merged;
          setState(merged);
          fails.current = 0;
          setError(undefined);
        } catch (e) {
          fails.current++;
          if (fails.current >= FAILS_BEFORE_ERROR) setError((e as Error).message || 'Reconnecting…');
        }
      } while (again.current);
    })().finally(() => {
      inflight.current = null;
    });
    return inflight.current;
  }, [code]);

  // Version pings
  useEffect(() => {
    if (!code) return;
    let off: (() => void) | undefined;
    try {
      off = onRoomEvent(code, 'v', (payload) => {
        if (isStale(stateRef.current, payload.version)) void refresh();
      });
    } catch (e) {
      console.warn('[useRoom] realtime unavailable, polling only', (e as Error).message);
    }
    return () => off?.();
  }, [code, refresh]);

  // Initial fetch, visible-only polling, refetch on focus/online, 250ms countdown ticker
  useEffect(() => {
    if (!code) return;
    void refresh();
    const poll = setInterval(() => {
      if (document.visibilityState === 'visible') void refresh();
    }, POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 250);
    const wake = () => {
      if (document.visibilityState === 'visible') void refresh();
    };
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('online', wake);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
      document.removeEventListener('visibilitychange', wake);
      window.removeEventListener('online', wake);
    };
  }, [code, refresh]);

  return {
    state,
    loading: !state && !error,
    error,
    secondsLeft: computeSecondsLeft(state?.round?.phaseEndsAt, now, skew.current),
    refresh,
  };
}
