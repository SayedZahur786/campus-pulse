// A JWKS or Auth fetch that never settles (ignores its abort signal) must not hang every authed request.
import { generateKeyPairSync, sign } from 'node:crypto';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const USER = '11111111-1111-4111-8111-111111111111';

function token(): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = enc({ alg: 'ES256', kid: 'k1', typ: 'JWT' });
  const body = enc({ sub: USER, role: 'authenticated', aud: 'authenticated', exp: Math.floor(Date.now() / 1000) + 600 });
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key: privateKey, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
}
const req = () => new Request('http://x/api', { headers: { authorization: `Bearer ${token()}` } });
const never = () => new Promise<Response>(() => {});

let calls: string[] = [];
beforeEach(() => {
  vi.resetModules();
  vi.useFakeTimers();
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'sb_publishable_test';
  calls = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('auth with a hung upstream', () => {
  it('falls back to the Auth server when the JWKS fetch never settles', async () => {
    vi.stubGlobal('fetch', (url: string) => {
      calls.push(String(url));
      return String(url).endsWith('/jwks.json') ? never() : Promise.resolve(new Response(JSON.stringify({ id: USER })));
    });
    const { optionalUser } = await import('@/lib/server/auth');
    const p = optionalUser(req());
    await vi.advanceTimersByTimeAsync(6_000);
    await expect(p).resolves.toEqual({ userId: USER });
  });

  it('does not keep sharing a stuck JWKS download with later requests', async () => {
    vi.stubGlobal('fetch', (url: string) => {
      calls.push(String(url));
      return String(url).endsWith('/jwks.json') ? never() : Promise.resolve(new Response(JSON.stringify({ id: USER })));
    });
    const { optionalUser } = await import('@/lib/server/auth');
    const first = optionalUser(req());
    await vi.advanceTimersByTimeAsync(6_000);
    await first;
    const second = optionalUser(req());
    await vi.advanceTimersByTimeAsync(6_000);
    await second;
    expect(calls.filter((u) => u.endsWith('/jwks.json'))).toHaveLength(2);
  });

  it('fails fast instead of hanging when the Auth server never answers', async () => {
    vi.stubGlobal('fetch', () => never());
    const { optionalUser } = await import('@/lib/server/auth');
    const p = optionalUser(req()).catch((e: { code?: string }) => e.code);
    await vi.advanceTimersByTimeAsync(15_000);
    await expect(p).resolves.toBe('INTERNAL');
  });
});
