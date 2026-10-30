// Minimal OpenAI Chat Completions call over fetch (no SDK dependency). Used by ./client when only
// OPENAI_API_KEY is set. Throws on HTTP/network errors; ./client turns every failure into a fallback.
import 'server-only';

const ENDPOINT = 'https://api.openai.com/v1/chat/completions';

export class OpenAIError extends Error {
  constructor(readonly status: number) {
    super(`OpenAI HTTP ${status}`);
    this.name = 'OpenAIError';
  }
}

export interface OpenAIRequest {
  model: string;
  system: string;
  user: string;
  maxTokens: number;
  /** Strict structured output when set. */
  jsonSchema?: Record<string, unknown>;
  signal: AbortSignal;
}

export interface OpenAIResult {
  content: string | null;
  /** True when the model refused or ran out of tokens: the content is not usable. */
  unusable: boolean;
}

interface ChatResponse {
  choices?: { finish_reason?: string; message?: { content?: string | null; refusal?: string | null } }[];
}

/** GPT-5.x reasoning models accept effort "none" (lowest latency); older models reject the parameter. */
const supportsNoReasoning = (model: string) => /^gpt-5\.\d/.test(model);

export async function openaiChat(r: OpenAIRequest): Promise<OpenAIResult> {
  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.OPENAI_API_KEY ?? ''}`, 'Content-Type': 'application/json' },
    signal: r.signal,
    body: JSON.stringify({
      model: r.model,
      max_completion_tokens: r.maxTokens,
      messages: [{ role: 'system', content: r.system }, { role: 'user', content: r.user }],
      ...(supportsNoReasoning(r.model) ? { reasoning_effort: 'none' } : {}),
      ...(r.jsonSchema
        ? { response_format: { type: 'json_schema', json_schema: { name: 'output', strict: true, schema: r.jsonSchema } } }
        : {}),
    }),
  });
  if (!res.ok) throw new OpenAIError(res.status);
  const choice = ((await res.json()) as ChatResponse).choices?.[0];
  const message = choice?.message;
  return {
    content: message?.content ?? null,
    unusable: !!message?.refusal || choice?.finish_reason === 'length' || choice?.finish_reason === 'content_filter',
  };
}
