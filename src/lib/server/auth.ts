// FROZEN (lead). Verifies `Authorization: Bearer <supabase access_token>` against Supabase Auth.
import 'server-only';
import { AppError } from '@/lib/contracts/api';

const CACHE_MS = 60_000;
const cache = new Map<string, { userId: string; until: number }>();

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

  const hit = cache.get(token);
  if (hit && hit.until > Date.now()) return { userId: hit.userId };

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) throw new AppError('INTERNAL', 'Supabase env is not configured');

  let res: Response;
  try {
    res = await fetch(`${url}/auth/v1/user`, {
      headers: { apikey: key, authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5_000),
      cache: 'no-store',
    });
  } catch (e) {
    console.error('[auth] verify failed', (e as Error).message);
    throw new AppError('INTERNAL', 'Auth service unreachable');
  }
  if (res.status === 401 || res.status === 403) return null;
  if (!res.ok) {
    console.error('[auth] verify status', res.status);
    throw new AppError('INTERNAL', 'Auth service error');
  }
  const body = (await res.json()) as { id?: string };
  if (!body.id) return null;

  if (cache.size > 5_000) cache.clear();
  cache.set(token, { userId: body.id, until: Date.now() + CACHE_MS });
  return { userId: body.id };
}
