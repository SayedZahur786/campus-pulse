// LEAD stub → S5 replaces the internals. The exported signature is FROZEN.
// `?mock=<fixtureKey>` must keep returning that fixture with a fake ticking countdown.
'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import type { RoomState } from '@/lib/contracts/types';
import { getFixture } from '@/lib/mock/fixtures';
import { api } from '@/lib/client/api';
import { POLL_MS } from '@/lib/contracts/constants';

export interface UseRoomResult {
  state: RoomState | null;
  loading: boolean;
  error?: string;
  /** Skew-corrected seconds left in the current phase. */
  secondsLeft: number | null;
  refresh: () => Promise<void>;
}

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

/** Minimal polling implementation so the app works before S5 lands realtime + skew handling. */
function useLiveRoom(code: string | null): UseRoomResult {
  const [state, setState] = useState<RoomState | null>(null);
  const [error, setError] = useState<string>();
  const [now, setNow] = useState(() => Date.now());
  const skew = useRef(0);

  const refresh = useCallback(async () => {
    if (!code) return;
    try {
      const next = await api.state(code);
      skew.current = Date.parse(next.serverNow) - Date.now();
      setState((prev) => (prev && prev.version > next.version ? prev : next));
      setError(undefined);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [code]);

  useEffect(() => {
    if (!code) return;
    void refresh();
    const poll = setInterval(() => void refresh(), POLL_MS);
    const tick = setInterval(() => setNow(Date.now()), 250);
    return () => {
      clearInterval(poll);
      clearInterval(tick);
    };
  }, [code, refresh]);

  const endsAt = state?.round?.phaseEndsAt ? Date.parse(state.round.phaseEndsAt) : null;
  const secondsLeft = endsAt === null ? null : Math.max(0, Math.ceil((endsAt - (now + skew.current)) / 1000));
  return { state, loading: !state && !error, error, secondsLeft, refresh };
}
