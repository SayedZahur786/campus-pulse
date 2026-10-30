import { generateKeyPairSync, sign } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
const KID = 'test-kid';
const jwk = { ...publicKey.export({ format: 'jwk' }), kid: KID, alg: 'ES256', use: 'sig' };

function jwt(claims: Record<string, unknown>, kid = KID, key = privateKey): string {
  const enc = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = enc({ alg: 'ES256', kid, typ: 'JWT' });
  const body = enc(claims);
  const sig = sign('sha256', Buffer.from(`${head}.${body}`), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
  return `${head}.${body}.${sig}`;
}

const now = () => Math.floor(Date.now() / 1000);
const good = (over: Record<string, unknown> = {}) =>
  jwt({ sub: '11111111-1111-4111-8111-111111111111', role: 'authenticated', aud: 'authenticated', exp: now() + 600, ...over });
const req = (token?: string) => new Request('http://x/api', { headers: token ? { authorization: `Bearer ${token}` } : {} });

let fetchMock: ReturnType<typeof vi.fn>;

beforeAll(() => {
  process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://example.supabase.co';
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'sb_publishable_test';
  fetchMock = vi.fn(async (url: string) => {
    if (String(url).endsWith('/jwks.json')) return new Response(JSON.stringify({ keys: [jwk] }), { status: 200 });
    return new Response('{}', { status: 401 });
  });
  vi.stubGlobal('fetch', fetchMock);
});
afterAll(() => vi.unstubAllGlobals());

describe('server auth (local ES256 verification)', () => {
  it('accepts a valid token without calling /auth/v1/user', async () => {
    const { optionalUser } = await import('@/lib/server/auth');
    await expect(optionalUser(req(good()))).resolves.toEqual({ userId: '11111111-1111-4111-8111-111111111111' });
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/auth/v1/user'))).toBe(false);
  });

  it('rejects missing, expired, tampered, wrong-role and wrong-key tokens', async () => {
    const { optionalUser, requireUser } = await import('@/lib/server/auth');
    await expect(optionalUser(req())).resolves.toBeNull();
    await expect(optionalUser(req(good({ exp: now() - 3600 })))).resolves.toBeNull();
    await expect(optionalUser(req(good({ role: 'anon' })))).resolves.toBeNull();
    const t = good();
    const tampered = t.split('.').map((p, i) => (i === 1 ? Buffer.from(JSON.stringify({ sub: 'evil', role: 'authenticated', aud: 'authenticated', exp: now() + 600 })).toString('base64url') : p)).join('.');
    await expect(optionalUser(req(tampered))).resolves.toBeNull();
    const other = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey;
    await expect(optionalUser(req(good().split('.').slice(0, 2).join('.') + '.' + jwt({}, KID, other).split('.')[2]))).resolves.toBeNull();
    await expect(requireUser(req('garbage'))).rejects.toMatchObject({ code: 'UNAUTHENTICATED' });
  });

  it('refetches JWKS for an unknown kid and falls back to Auth when still unknown', async () => {
    const { optionalUser } = await import('@/lib/server/auth');
    await expect(optionalUser(req(jwt({ sub: 'x', role: 'authenticated', aud: 'authenticated', exp: now() + 60 }, 'rotated')))).resolves.toBeNull();
    expect(fetchMock.mock.calls.some(([u]) => String(u).endsWith('/auth/v1/user'))).toBe(true);
  });
});
