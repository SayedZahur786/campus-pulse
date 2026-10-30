// OpenAI provider path with fetch stubbed (no network): provider choice, request shape, validation and fallbacks.
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';
import { AI_TIMEOUT_MS } from '@/lib/contracts/constants';
import { aiEnabled, aiProvider, callJson, callText, modelFast, modelSmart } from '@/lib/ai/client';

const KEYS = ['AI_MOCK', 'ANTHROPIC_API_KEY', 'OPENAI_API_KEY', 'OPENAI_MODEL_FAST', 'OPENAI_MODEL_SMART'] as const;
const saved = Object.fromEntries(KEYS.map((k) => [k, process.env[k]]));

let calls: { url: string; init: RequestInit; body: Record<string, unknown> }[] = [];
let respond: (signal: AbortSignal) => Promise<Response> = async () => chat('');

function chat(content: string | null, extra: Record<string, unknown> = {}, status = 200): Response {
  return new Response(JSON.stringify({ choices: [{ finish_reason: 'stop', message: { content, ...extra } }] }), { status });
}

beforeAll(() => {
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.stubGlobal('fetch', (url: string, init: RequestInit) => {
    calls.push({ url, init, body: JSON.parse(String(init.body)) });
    return respond(init.signal!);
  });
});
beforeEach(() => {
  process.env.AI_MOCK = 'false';
  delete process.env.ANTHROPIC_API_KEY;
  process.env.OPENAI_API_KEY = 'sk-test-not-real';
  delete process.env.OPENAI_MODEL_FAST;
  delete process.env.OPENAI_MODEL_SMART;
});
afterEach(() => {
  calls = [];
  respond = async () => chat('');
  vi.useRealTimers();
});
afterAll(() => {
  for (const k of KEYS) {
    if (saved[k] === undefined) delete process.env[k];
    else process.env[k] = saved[k];
  }
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const Schema = z.object({ answers: z.array(z.string()) });
const base = { tag: 't', system: 'sys', user: 'hi', timeoutMs: AI_TIMEOUT_MS, maxTokens: 100 };

describe('provider choice', () => {
  it('uses OpenAI when only OPENAI_API_KEY is set, with OpenAI default models', () => {
    expect(aiProvider()).toBe('openai');
    expect(aiEnabled()).toBe(true);
    expect(modelFast()).toBe('gpt-5.4-mini');
    expect(modelSmart()).toBe('gpt-5.5');
  });

  it('honours OPENAI_MODEL_* overrides', () => {
    process.env.OPENAI_MODEL_FAST = 'gpt-4.1-mini';
    process.env.OPENAI_MODEL_SMART = 'gpt-5.4';
    expect([modelFast(), modelSmart()]).toEqual(['gpt-4.1-mini', 'gpt-5.4']);
  });

  it('prefers Anthropic when both keys are set', () => {
    process.env.ANTHROPIC_API_KEY = 'a-test-key';
    expect(aiProvider()).toBe('anthropic');
    expect(modelFast()).toMatch(/^claude-/);
  });

  it('AI_MOCK=true turns every provider off', () => {
    process.env.AI_MOCK = 'true';
    expect(aiProvider()).toBeNull();
  });
});

describe('callJson via OpenAI', () => {
  it('sends a strict json_schema request and returns the validated object', async () => {
    respond = async () => chat('{"answers":["Maggi","Cold pizza"]}');
    const out = await callJson({ ...base, model: 'gpt-5.4-mini', schema: Schema });
    expect(out).toEqual({ answers: ['Maggi', 'Cold pizza'] });
    const { url, init, body } = calls[0];
    expect(url).toBe('https://api.openai.com/v1/chat/completions');
    expect((init.headers as Record<string, string>).Authorization).toBe('Bearer sk-test-not-real');
    expect(body.model).toBe('gpt-5.4-mini');
    expect(body.max_completion_tokens).toBe(100);
    expect(body.reasoning_effort).toBe('none');
    expect(body.messages).toEqual([{ role: 'system', content: 'sys' }, { role: 'user', content: 'hi' }]);
    const format = body.response_format as { type: string; json_schema: { strict: boolean; schema: Record<string, unknown> } };
    expect(format.type).toBe('json_schema');
    expect(format.json_schema.strict).toBe(true);
    expect(format.json_schema.schema.$schema).toBeUndefined();
    expect(format.json_schema.schema.additionalProperties).toBe(false);
  });

  it('does not send reasoning_effort to non-reasoning models', async () => {
    respond = async () => chat('{"answers":[]}');
    await callJson({ ...base, model: 'gpt-4.1-mini', schema: Schema });
    expect(calls[0].body.reasoning_effort).toBeUndefined();
  });

  it.each([
    ['schema mismatch', async () => chat('{"answers":"nope"}')],
    ['invalid JSON', async () => chat('not json')],
    ['refusal', async () => chat(null, { refusal: 'no' })],
    ['truncated output', async () => new Response(JSON.stringify({ choices: [{ finish_reason: 'length', message: { content: '{"ans' } }] }))],
    ['HTTP 429', async () => new Response('{"error":{"message":"rate"}}', { status: 429 })],
    ['network error', async () => { throw new TypeError('fetch failed'); }],
  ])('returns null on %s', async (_name, r) => {
    respond = r;
    expect(await callJson({ ...base, model: 'gpt-5.4-mini', schema: Schema })).toBeNull();
  });

  it('returns null at the deadline and aborts the request', async () => {
    let aborted = false;
    respond = (signal) => new Promise((_, reject) => signal.addEventListener('abort', () => { aborted = true; reject(new Error('aborted')); }));
    vi.useFakeTimers();
    const p = callJson({ ...base, model: 'gpt-5.4-mini', schema: Schema });
    await vi.advanceTimersByTimeAsync(AI_TIMEOUT_MS);
    expect(await p).toBeNull();
    expect(aborted).toBe(true);
  });
});

describe('callText via OpenAI', () => {
  it('returns trimmed text without a response_format', async () => {
    respond = async () => chat('  Kabir wins the cow.  ');
    expect(await callText({ ...base, model: 'gpt-5.4-mini' })).toBe('Kabir wins the cow.');
    expect(calls[0].body.response_format).toBeUndefined();
  });

  it('returns null for empty text', async () => {
    respond = async () => chat('   ');
    expect(await callText({ ...base, model: 'gpt-5.4-mini' })).toBeNull();
  });
});
