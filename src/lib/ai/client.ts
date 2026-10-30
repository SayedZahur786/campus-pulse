// Thin wrapper over the Anthropic SDK (or OpenAI over fetch) with hard timeouts. Every caller has a deterministic
// fallback: these helpers return null on mock mode, timeout, refusal, API error or schema mismatch, never throw.
import Anthropic from '@anthropic-ai/sdk';
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod';
import { z } from 'zod';
import { OpenAIError, openaiChat } from './openai';

export type AiProvider = 'anthropic' | 'openai';

/**
 * Anthropic when ANTHROPIC_API_KEY is set, else OpenAI when OPENAI_API_KEY is set, else null (AI off).
 * AI_MOCK=true or no key means off (CLAUDE.md deviation 5). Read per call so env changes apply.
 */
export function aiProvider(): AiProvider | null {
  if (process.env.AI_MOCK === 'true') return null;
  if (process.env.ANTHROPIC_API_KEY) return 'anthropic';
  if (process.env.OPENAI_API_KEY) return 'openai';
  return null;
}

export const aiEnabled = (): boolean => aiProvider() !== null;

// Separate env vars per provider so a Claude model id never reaches OpenAI (or the reverse).
export const modelFast = () =>
  aiProvider() === 'openai' ? process.env.OPENAI_MODEL_FAST || 'gpt-5.4-mini' : process.env.AI_MODEL_FAST || 'claude-haiku-5-5';
export const modelSmart = () =>
  aiProvider() === 'openai' ? process.env.OPENAI_MODEL_SMART || 'gpt-5.5' : process.env.AI_MODEL_SMART || 'claude-sonnet-5-5';

let client: Anthropic | null = null;
let clientKey = '';
function getClient(): Anthropic {
  const key = process.env.ANTHROPIC_API_KEY ?? '';
  if (!client || clientKey !== key) {
    // Retries are off: a retry would blow the game's latency budget, the fallback is better.
    client = new Anthropic({ apiKey: key, maxRetries: 0 });
    clientKey = key;
  }
  return client;
}

/**
 * Latency-oriented thinking config. Haiku accepts `disabled`; Sonnet 5.5 rejects `disabled` and uses
 * `between_tools` (no thinking for single-turn calls); other models get adaptive at low effort.
 */
function thinkingFor(model: string): Anthropic.ThinkingConfigParam | undefined {
  if (model.includes('haiku')) return { type: 'disabled' };
  if (model.includes('sonnet-5')) return { type: 'between_tools' };
  return undefined;
}

interface CallOpts {
  tag: string;          // for logs only
  model: string;
  system: string;
  user: string;
  timeoutMs: number;
  maxTokens: number;
}

async function withDeadline<T>(tag: string, timeoutMs: number, run: (signal: AbortSignal) => Promise<T>): Promise<T | null> {
  const ctrl = new AbortController();
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<null>((resolve) => {
    timer = setTimeout(() => {
      ctrl.abort();
      resolve(null);
    }, timeoutMs);
  });
  const started = Date.now();
  try {
    const result = await Promise.race([run(ctrl.signal), deadline]);
    if (result === null) console.warn(`[ai:${tag}] timed out after ${timeoutMs}ms, using fallback`);
    return result;
  } catch (err) {
    const msg =
      err instanceof Anthropic.APIError || err instanceof OpenAIError
        ? `${err.status ?? ''} ${err.name}`
        : err instanceof Error ? err.name : 'unknown';
    console.warn(`[ai:${tag}] failed after ${Date.now() - started}ms (${msg}), using fallback`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** OpenAI strict JSON schema: zod's output already sets additionalProperties=false; drop the $schema marker. */
function openaiSchema(schema: z.ZodType): Record<string, unknown> {
  const { $schema: _drop, ...rest } = z.toJSONSchema(schema) as Record<string, unknown>;
  return rest;
}

/** Structured JSON call validated against `schema`. Null on any failure. */
export async function callJson<S extends z.ZodType>(opts: CallOpts & { schema: S }): Promise<z.infer<S> | null> {
  const provider = aiProvider();
  if (!provider) return null;
  if (provider === 'openai') {
    return withDeadline(opts.tag, opts.timeoutMs, async (signal) => {
      const res = await openaiChat({ ...opts, jsonSchema: openaiSchema(opts.schema), signal });
      if (res.unusable || !res.content) {
        console.warn(`[ai:${opts.tag}] refusal or truncated output, using fallback`);
        return null;
      }
      let raw: unknown;
      try {
        raw = JSON.parse(res.content);
      } catch {
        console.warn(`[ai:${opts.tag}] output was not JSON, using fallback`);
        return null;
      }
      const parsed = opts.schema.safeParse(raw);
      if (!parsed.success) {
        console.warn(`[ai:${opts.tag}] output failed schema, using fallback`);
        return null;
      }
      return parsed.data as z.infer<S>;
    });
  }
  return withDeadline(opts.tag, opts.timeoutMs, async (signal) => {
    const thinking = thinkingFor(opts.model);
    const res = await getClient().messages.parse(
      {
        model: opts.model,
        max_tokens: opts.maxTokens,
        system: opts.system,
        messages: [{ role: 'user', content: opts.user }],
        output_config: { format: zodOutputFormat(opts.schema), effort: 'low' },
        ...(thinking ? { thinking } : {}),
      },
      { signal, timeout: opts.timeoutMs, maxRetries: 0 },
    );
    if (res.stop_reason === 'refusal' || res.stop_reason === 'max_tokens') {
      console.warn(`[ai:${opts.tag}] stop_reason=${res.stop_reason}, using fallback`);
      return null;
    }
    const parsed = opts.schema.safeParse(res.parsed_output);
    if (!parsed.success) {
      console.warn(`[ai:${opts.tag}] output failed schema, using fallback`);
      return null;
    }
    return parsed.data as z.infer<S>;
  });
}

/** Plain text call. Null on any failure. */
export async function callText(opts: CallOpts): Promise<string | null> {
  const provider = aiProvider();
  if (!provider) return null;
  if (provider === 'openai') {
    return withDeadline(opts.tag, opts.timeoutMs, async (signal) => {
      const res = await openaiChat({ ...opts, signal });
      return res.unusable ? null : res.content?.trim() || null;
    });
  }
  return withDeadline(opts.tag, opts.timeoutMs, async (signal) => {
    const thinking = thinkingFor(opts.model);
    const res = await getClient().messages.create(
      {
        model: opts.model,
        max_tokens: opts.maxTokens,
        system: opts.system,
        messages: [{ role: 'user', content: opts.user }],
        output_config: { effort: 'low' },
        ...(thinking ? { thinking } : {}),
      },
      { signal, timeout: opts.timeoutMs, maxRetries: 0 },
    );
    if (res.stop_reason === 'refusal') return null;
    const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('').trim();
    return text || null;
  });
}
