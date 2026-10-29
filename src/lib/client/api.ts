// FROZEN (lead). Typed fetchers for every endpoint in docs/MASTER_PLAN.md §6.4.
'use client';
import type { z } from 'zod';
import type { advanceBody, createRoomBody, joinBody, reportBody } from '@/lib/contracts/api';
import type { ApiError, ErrorCode, RoomSettings, RoomState, SubmitBody } from '@/lib/contracts/types';
import { currentSession, ensureSession } from './session';

export class ApiCallError extends Error {
  constructor(public readonly code: ErrorCode, message: string, public readonly status: number) {
    super(message);
  }
}

type Auth = 'required' | 'optional';

async function call<T>(method: 'GET' | 'POST' | 'DELETE', path: string, body?: unknown, auth: Auth = 'required'): Promise<T> {
  const session = auth === 'required' ? await ensureSession() : await currentSession().catch(() => null);
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(session ? { authorization: `Bearer ${session.accessToken}` } : {}),
      },
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
  } catch {
    throw new ApiCallError('INTERNAL', 'Network error', 0);
  }
  const json = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
  if (!res.ok || !json || json.error) {
    const err = json?.error;
    throw new ApiCallError(err?.code ?? 'INTERNAL', err?.message ?? `HTTP ${res.status}`, res.status);
  }
  return json;
}

const room = (code: string) => `/api/rooms/${encodeURIComponent(code.toUpperCase())}`;

export const api = {
  createRoom: (body: z.input<typeof createRoomBody>) => call<{ code: string }>('POST', '/api/rooms', body),
  state: (code: string) => call<RoomState>('GET', `${room(code)}/state`, undefined, 'optional'),
  join: (code: string, body: z.input<typeof joinBody>) => call<{ ok: true }>('POST', `${room(code)}/join`, body),
  settings: (code: string, settings: RoomSettings) => call<{ ok: true }>('POST', `${room(code)}/settings`, { settings }),
  pack: (code: string, vibe: string) => call<{ count: number }>('POST', `${room(code)}/pack`, { vibe }),
  addBot: (code: string) => call<{ ok: true }>('POST', `${room(code)}/bot`, {}),
  start: (code: string) => call<{ ok: true }>('POST', `${room(code)}/start`, {}),
  submit: (code: string, body: SubmitBody) => call<{ ok: true }>('POST', `${room(code)}/submit`, body),
  advance: (code: string, body: z.input<typeof advanceBody>) =>
    call<{ ok: true; advanced: boolean }>('POST', `${room(code)}/advance`, body),
  kick: (code: string, userId: string) => call<{ ok: true }>('POST', `${room(code)}/kick`, { userId }),
  rematch: (code: string) => call<{ code: string }>('POST', `${room(code)}/rematch`, {}),
  report: (body: z.input<typeof reportBody>) => call<{ ok: true }>('POST', '/api/report', body),
  deleteMe: () => call<{ ok: true }>('DELETE', '/api/me'),
};
