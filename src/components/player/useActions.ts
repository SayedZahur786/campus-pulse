// OWNER: S2. Every phone action goes through here: real `api` calls, or local fakes in `?mock=` mode.
'use client';
import { useCallback, useMemo } from 'react';
import { toast } from 'sonner';
import { api, ApiCallError } from '@/lib/client/api';
import type { Phase, RoomSettings, SubmitBody } from '@/lib/contracts/types';
import { errorMessage } from './logic';

type FakeResult<T> = T | (() => T);

const delay = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface PlayerActions {
  mock: boolean;
  /** Returns true when the submission is in (ALREADY_SUBMITTED counts as in). */
  submit: (body: SubmitBody) => Promise<boolean>;
  /** Timer-driven or host-forced advance. Errors are swallowed unless `force`. */
  advance: (roundId: string, fromPhase: Exclude<Phase, 'done'>, force?: boolean) => Promise<void>;
  settings: (settings: RoomSettings) => Promise<boolean>;
  pack: (vibe: string) => Promise<number | null>;
  addBot: () => Promise<boolean>;
  start: () => Promise<boolean>;
  kick: (userId: string) => Promise<boolean>;
  rematch: () => Promise<string | null>;
  report: (roundId: string, ballotId: string, reason?: string) => Promise<boolean>;
}

export function usePlayerActions(code: string, mock: boolean, refresh: () => Promise<void>): PlayerActions {
  /** Runs a live call (or a fake in mock mode). Toasts failures and returns null. */
  const run = useCallback(
    async <T,>(label: string, live: () => Promise<T>, fake: FakeResult<T>, opts: { silent?: boolean } = {}): Promise<T | null> => {
      try {
        if (mock) {
          await delay(250);
          return typeof fake === 'function' ? (fake as () => T)() : fake;
        }
        const out = await live();
        void refresh();
        return out;
      } catch (e) {
        if (!opts.silent) {
          console.warn(`[player] ${label} failed`, e instanceof ApiCallError ? `${e.code} ${e.status}` : e);
          toast.error(errorMessage(e));
        }
        return null;
      }
    },
    [mock, refresh],
  );

  return useMemo<PlayerActions>(
    () => ({
      mock,
      submit: async (body) => {
        try {
          if (mock) {
            await delay(250);
            // Lets you see the moderation toast in mock mode: type "spicy".
            if ('text' in body && /spicy/i.test(body.text)) throw new ApiCallError('MODERATED', 'flagged', 422);
            return true;
          }
          await api.submit(code, body);
          void refresh();
          return true;
        } catch (e) {
          if (e instanceof ApiCallError && e.code === 'ALREADY_SUBMITTED') {
            void refresh();
            return true;
          }
          console.warn('[player] submit failed', e instanceof ApiCallError ? `${e.code} ${e.status}` : e);
          toast.error(errorMessage(e));
          return false;
        }
      },
      advance: async (roundId, fromPhase, force) => {
        await run('advance', () => api.advance(code, { roundId, fromPhase, force }), { ok: true as const, advanced: true }, { silent: !force });
      },
      settings: async (settings) => (await run('settings', () => api.settings(code, settings), { ok: true as const })) !== null,
      pack: async (vibe) => (await run('pack', () => api.pack(code, vibe), { count: 24 }))?.count ?? null,
      addBot: async () => {
        const ok = (await run('addBot', () => api.addBot(code), { ok: true as const })) !== null;
        if (ok && mock) toast.success('Mock: Chai Bot added');
        return ok;
      },
      start: async () => {
        const ok = (await run('start', () => api.start(code), { ok: true as const })) !== null;
        if (ok && mock) toast.success('Mock: game started');
        return ok;
      },
      kick: async (userId) => (await run('kick', () => api.kick(code, userId), { ok: true as const })) !== null,
      rematch: async () => (await run('rematch', () => api.rematch(code), { code: 'NEXT2' }))?.code ?? null,
      report: async (roundId, ballotId, reason = '') =>
        (await run('report', () => api.report({ roomCode: code, roundId, ballotId, reason }), { ok: true as const })) !== null,
    }),
    [code, mock, refresh, run],
  );
}
