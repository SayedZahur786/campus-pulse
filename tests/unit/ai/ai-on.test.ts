// AI-on path with the Anthropic SDK mocked (no network): timeouts, validation and fallbacks.
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import type { PublicPlayer, Question, RevealPayload } from '@/lib/contracts/types';
import { AI_HOSTLINE_TIMEOUT_MS, AI_PACK_TIMEOUT_MS, AI_TIMEOUT_MS, HOSTLINE_MAX } from '@/lib/contracts/constants';

const h = vi.hoisted(() => ({
  mode: 'ok' as 'ok' | 'hang' | 'error',
  parsed: null as unknown,
  text: '',
  calls: [] as { body: Record<string, unknown>; opts: Record<string, unknown> }[],
}));

vi.mock('@anthropic-ai/sdk', () => {
  class APIError extends Error {
    status = 500;
  }
  function respond(body: Record<string, unknown>, opts: { signal: AbortSignal }, make: () => unknown) {
    h.calls.push({ body, opts });
    if (h.mode === 'hang') {
      return new Promise((_, reject) => opts.signal.addEventListener('abort', () => reject(new Error('aborted'))));
    }
    if (h.mode === 'error') return Promise.reject(new APIError('boom'));
    return Promise.resolve(make());
  }
  class Anthropic {
    static APIError = APIError;
    messages = {
      parse: (body: Record<string, unknown>, opts: { signal: AbortSignal }) =>
        respond(body, opts, () => ({ stop_reason: 'end_turn', parsed_output: h.parsed })),
      create: (body: Record<string, unknown>, opts: { signal: AbortSignal }) =>
        respond(body, opts, () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: h.text }] })),
    };
  }
  return { default: Anthropic };
});

import { botSubmit, clusterAnswers, generatePack, hostLine, injectAnswers, moderateBatch } from '@/lib/ai';

const saved = { mock: process.env.AI_MOCK, key: process.env.ANTHROPIC_API_KEY, fast: process.env.AI_MODEL_FAST };
beforeAll(() => {
  process.env.AI_MOCK = 'false';
  process.env.ANTHROPIC_API_KEY = 'test-key-not-real';
  process.env.AI_MODEL_FAST = 'claude-haiku-5-5';
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});
afterAll(() => {
  for (const [k, v] of [['AI_MOCK', saved.mock], ['ANTHROPIC_API_KEY', saved.key], ['AI_MODEL_FAST', saved.fast]] as const) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
  vi.restoreAllMocks();
});
afterEach(() => {
  h.mode = 'ok';
  h.parsed = null;
  h.text = '';
  h.calls = [];
  vi.useRealTimers();
});

const P = (id: string, nickname: string): PublicPlayer => ({
  id, nickname, avatar: '😎', score: 0, isHost: false, isBot: false, online: true, hasCow: false,
});
const PLAYERS = [P('u1', 'Aarav'), P('u2', 'Diya'), P('u3', 'Kabir')];
const HERD: RevealPayload = { kind: 'herd', clusters: [], majorityLabel: 'Maggi', cowTo: 'u3' };

/** Start `run`, advance fake time by `ms`, and return the settled value. */
async function afterMs<T>(ms: number, run: () => Promise<T>): Promise<T> {
  vi.useFakeTimers();
  const p = run();
  await vi.advanceTimersByTimeAsync(ms);
  return p;
}

describe('timeouts fall back deterministically', () => {
  it('hostLine gives the template line at its 3s deadline', async () => {
    h.mode = 'hang';
    const line = await afterMs(AI_HOSTLINE_TIMEOUT_MS, () => hostLine({ mode: 'herd', question: 'Best 2am food?', reveal: HERD, players: PLAYERS }));
    expect(line).toContain('Kabir');
    expect(h.calls[0].body.model).toBe('claude-haiku-5-5');
    expect(h.calls[0].opts.maxRetries).toBe(0);
  });

  it('clusterAnswers falls back at 4s', async () => {
    h.mode = 'hang';
    const res = await afterMs(AI_TIMEOUT_MS, () => clusterAnswers([{ userId: 'a', text: 'Maggi' }, { userId: 'b', text: 'maggie' }]));
    expect(res).toEqual([{ label: 'Maggi', memberIds: ['a', 'b'] }]);
  });

  it('moderateBatch falls back to quickModerate at 4s', async () => {
    h.mode = 'hang';
    const res = await afterMs(AI_TIMEOUT_MS, () => moderateBatch(['bhai kya scene hai', 'tu chutiya hai']));
    expect(res).toEqual([true, false]);
  });

  it('generatePack returns [] at 8s', async () => {
    h.mode = 'hang';
    const res = await afterMs(AI_PACK_TIMEOUT_MS, () => generatePack({ vibe: 'x', pack: 'party', spice: 1, modes: ['herd'], players: [] }));
    expect(res).toEqual([]);
  });

  it('botSubmit never waits more than 2s', async () => {
    h.mode = 'hang';
    const res = await afterMs(2_000, () => botSubmit({ family: 'write_vote', phase: 'answer', question: 'q', players: PLAYERS, selfId: 'b' }));
    expect(res.kind).toBe('answer');
  });

  it('API errors fall back too', async () => {
    h.mode = 'error';
    const res = await clusterAnswers([{ userId: 'a', text: 'Chai' }, { userId: 'b', text: 'tea' }]);
    expect(res).toHaveLength(1);
  });
});

describe('model output is validated', () => {
  it('clusterAnswers: invalid / duplicate indices dropped, leftovers become singletons', async () => {
    h.parsed = { clusters: [{ label: 'Maggi', members: [0, 1, 1, 9] }, { label: 'Again', members: [1] }] };
    const res = await clusterAnswers([
      { userId: 'a', text: 'Maggi' }, { userId: 'b', text: 'instant noodles' }, { userId: 'c', text: 'Poha' },
    ]);
    expect(res).toEqual([{ label: 'Maggi', memberIds: ['a', 'b'] }, { label: 'Poha', memberIds: ['c'] }]);
  });

  it('moderateBatch: AI can only block, never unblock', async () => {
    h.parsed = { verdicts: [{ index: 0, ok: true }, { index: 1, ok: false }] };
    const res = await moderateBatch(['tu chutiya hai', 'fine text', 'other fine text']);
    // index 0 of the AI batch is "fine text" (blocked texts are never sent).
    expect(res).toEqual([false, true, false]);
  });

  it('generatePack keeps only rule-abiding questions', async () => {
    h.parsed = {
      questions: [
        { mode: 'hot_seat', text: '{subject} runs the mess for a week. Menu?', spice: 1, truth: '' },
        { mode: 'hot_seat', text: 'No placeholder here?', spice: 0, truth: '' },
        { mode: 'herd', text: 'Where does {subject} sleep?', spice: 0, truth: '' },
        { mode: 'herd', text: 'Best Goa beach?', spice: 2, truth: '' },
        { mode: 'herd', text: 'Best chai spot near campus?', spice: 0, truth: '' },
        { mode: 'herd', text: 'Best chai spot near campus?', spice: 0, truth: '' },
        { mode: 'turing', text: 'Not requested mode?', spice: 0, truth: '' },
        { mode: 'herd', text: 'Call 9876543210 for answers?', spice: 0, truth: '' },
      ],
    };
    const res = await generatePack({ vibe: 'hostel', pack: 'campus', spice: 1, modes: ['hot_seat', 'herd'], players: [{ nickname: 'Aarav' }] });
    expect(res.map((q) => q.text)).toEqual(['{subject} runs the mess for a week. Menu?', 'Best chai spot near campus?']);
    for (const q of res) {
      expect(q.pack).toBe('ai');
      expect(q.id).toMatch(/^ai-/);
      expect(q.truth).toBeUndefined();
    }
  });

  it('hostLine clamps long lines and rejects unsafe ones', async () => {
    h.text = `"${'Bhai what a round, '.repeat(20)}"\nsecond line`;
    const long = await hostLine({ mode: 'herd', question: 'q', reveal: HERD, players: PLAYERS });
    expect(Array.from(long).length).toBeLessThanOrEqual(HOSTLINE_MAX);
    expect(long.startsWith('Bhai')).toBe(true);
    h.text = 'Kabir is a chutiya';
    const unsafe = await hostLine({ mode: 'herd', question: 'q', reveal: HERD, players: PLAYERS });
    expect(unsafe).not.toContain('chutiya');
    expect(unsafe).toContain('Kabir');
  });

  it('injectAnswers drops copies of human answers and tops up from fallback', async () => {
    const q: Question = { id: 'q', mode: 'turing', text: 'Worst gift?', spice: 0, pack: 'party' };
    h.parsed = { answers: ['socks again', 'a mug that says boss'] };
    const res = await injectAnswers({ question: q, humanAnswers: ['Socks again!', 'a keychain'], count: 2 });
    expect(res).toHaveLength(2);
    expect(res[0]).toBe('a mug that says boss');
    expect(res[1]).not.toMatch(/socks again/i);
  });
});
