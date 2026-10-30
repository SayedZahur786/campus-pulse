// FROZEN (lead). Verifies `Authorization: Bearer <supabase access_token>`.
// Fast path: verify the ES256 JWT locally against the project's JWKS (cached), so join bursts don't
// hammer Supabase Auth. Fallback: ask Supabase Auth (/auth/v1/user) for tokens we can't verify locally.
import 'server-only';
import { createPublicKey, verify, type JsonWebKey as NodeJwk, type KeyObject } from 'node:crypto';
import { AppError } from '@/lib/contracts/api';

const NETWORK_CACHE_MS = 60_000;
const JWKS_TTL_MS = 10 * 60_000;
const CLOCK_TOLERANCE_S = 30;
const JWKS_TIMEOUT_MS = 5_000;
const AUTH_TIMEOUT_MS = 8_000;

/**
 * Reject after `ms` with our own timer. fetch's AbortSignal alone has been seen to never fire on Vercel,
 * and a hung JWKS download is shared by every authed request on the instance, so it must not be trusted.
 */
function deadline<T>(p: Promise<T>, ms: number, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms);
  });
  return Promise.race([p, timeout]).finally(() => clearTimeout(timer));
}

export interface AuthedUser {
  userId: string;
}

/** Returns the caller's user id or throws AppError('UNAUTHENTICATED'). */
export async function requireUser(req: Request): Promise<AuthedUser> {
  const user = await optionalUser(req);
  if (!user) throw new AppError('UNAUTHENTICATED', 'Sign in again');
  return user;
}

/** Like requireUser but returns null when there is no (valid) token — for spectator routes. */
export async function optionalUser(req: Request): Promise<AuthedUser | null> {
  const header = req.headers.get('authorization') ?? '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token) return null;

  const local = await verifyLocally(token);
  if (local === 'invalid') return null;
  if (local) return local;
  return verifyWithAuthServer(token);
}

function env() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new AppError('INTERNAL', 'Supabase env is not configured');
  return { url, key };
}

// ── Local ES256 verification ────────────────────────────────────────────────

let jwks: { keys: Map<string, KeyObject>; until: number } | null = null;
let jwksInflight: Promise<Map<string, KeyObject>> | null = null;

async function loadJwks(force = false): Promise<Map<string, KeyObject>> {
  if (!force && jwks && jwks.until > Date.now()) return jwks.keys;
  const inflight = (jwksInflight ??= (async () => {
    const res = await fetch(`${env().url}/auth/v1/.well-known/jwks.json`, { signal: AbortSignal.timeout(JWKS_TIMEOUT_MS), cache: 'no-store' });
    if (!res.ok) throw new Error(`jwks status ${res.status}`);
    const body = (await res.json()) as { keys?: (NodeJwk & { kid?: string; alg?: string })[] };
    const keys = new Map<string, KeyObject>();
    for (const k of body.keys ?? []) {
      if (k.kid && k.alg === 'ES256') keys.set(k.kid, createPublicKey({ key: k, format: 'jwk' }));
    }
    jwks = { keys, until: Date.now() + JWKS_TTL_MS };
    return keys;
  })());
  try {
    return await deadline(inflight, JWKS_TIMEOUT_MS, 'jwks');
  } finally {
    // Settled or abandoned: either way the next caller must start a fresh download, never join a stuck one.
    if (jwksInflight === inflight) jwksInflight = null;
  }
}

/** AuthedUser if the token verifies, 'invalid' if it is definitely bad, null if we can't decide locally. */
async function verifyLocally(token: string): Promise<AuthedUser | 'invalid' | null> {
  const parts = token.split('.');
  if (parts.length !== 3) return 'invalid';
  let header: { alg?: string; kid?: string };
  let claims: { sub?: string; exp?: number; role?: string; aud?: string | string[] };
  try {
    header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
    claims = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  } catch {
    return 'invalid';
  }
  if (header.alg !== 'ES256' || !header.kid) return null; // legacy HS256 project: let Auth decide

  let keys: Map<string, KeyObject>;
  try {
    keys = await loadJwks();
    if (!keys.has(header.kid)) keys = await loadJwks(true); // key rotation
  } catch (e) {
    console.warn('[auth] jwks unavailable, falling back to auth server', (e as Error).message);
    return null;
  }
  const key = keys.get(header.kid);
  if (!key) return null;

  const ok = verify(
    'sha256',
    Buffer.from(`${parts[0]}.${parts[1]}`),
    { key, dsaEncoding: 'ieee-p1363' },
    Buffer.from(parts[2], 'base64url'),
  );
  if (!ok) return 'invalid';
  const now = Math.floor(Date.now() / 1000);
  if (typeof claims.exp !== 'number' || claims.exp + CLOCK_TOLERANCE_S < now) return 'invalid';
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (claims.role !== 'authenticated' || !aud.includes('authenticated') || !claims.sub) return 'invalid';
  return { userId: claims.sub };
}

// ── Network fallback ────────────────────────────────────────────────────────

const cache = new Map<string, { userId: string; until: number }>();

async function verifyWithAuthServer(token: string): Promise<AuthedUser | null> {
  const hit = cache.get(token);
  if (hit && hit.until > Date.now()) return { userId: hit.userId };

  const { url, key } = env();
  let res: Response;
  let body: { id?: string };
  try {
    ({ res, body } = await deadline((async () => {
      const r = await fetch(`${url}/auth/v1/user`, {
        headers: { apikey: key, authorization: `Bearer ${token}` },
        signal: AbortSignal.timeout(AUTH_TIMEOUT_MS),
        cache: 'no-store',
      });
      return { res: r, body: r.ok ? ((await r.json()) as { id?: string }) : {} };
    })(), AUTH_TIMEOUT_MS, 'auth server'));
  } catch (e) {
    console.error('[auth] verify failed', (e as Error).message);
    throw new AppError('INTERNAL', 'Auth service unreachable');
  }
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) {
    console.error('[auth] verify status', res.status);
    throw new AppError('INTERNAL', 'Auth service error');
  }
  if (!body.id) return null;

  if (cache.size > 5_000) cache.clear();
  cache.set(token, { userId: body.id, until: Date.now() + NETWORK_CACHE_MS });
  return { userId: body.id };
}
