// Cached anonymous Supabase sessions for scripts and E2E (CLAUDE.md deviation 6).
// Supabase rate-limits anonymous sign-ups (~30/hour/IP), so every simulated player and every E2E
// browser keeps its session in `.sessions/<name>.json` (gitignored) and refreshes it instead of
// signing up again. Files hold refresh tokens: never print their contents.
import fs from 'node:fs';
import path from 'node:path';
import { createClient, type Session } from '@supabase/supabase-js';

export const SESSIONS_DIR = path.resolve(process.cwd(), '.sessions');

/** Refresh when the access token has less than this many seconds left. */
const REFRESH_MARGIN_S = 300;

export interface SupabaseEnv {
  url: string;
  key: string;
}

export function supabaseEnv(env: NodeJS.ProcessEnv = process.env): SupabaseEnv {
  const url = env.NEXT_PUBLIC_SUPABASE_URL;
  const key = env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error('NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY must be set (.env.local)');
  }
  return { url, key };
}

export function sessionPath(name: string, dir = SESSIONS_DIR): string {
  if (!/^[a-z0-9-]+$/i.test(name)) throw new Error(`invalid session name: ${name}`);
  return path.join(dir, `${name}.json`);
}

export function readCachedSession(name: string, dir = SESSIONS_DIR): Session | null {
  try {
    const parsed = JSON.parse(fs.readFileSync(sessionPath(name, dir), 'utf8')) as Partial<Session>;
    if (typeof parsed.access_token !== 'string' || typeof parsed.refresh_token !== 'string' || !parsed.user?.id) return null;
    return parsed as Session;
  } catch {
    return null;
  }
}

export function writeCachedSession(name: string, session: Session, dir = SESSIONS_DIR): void {
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  fs.writeFileSync(sessionPath(name, dir), JSON.stringify(session), { mode: 0o600 });
}

/** True if the access token is still valid for at least `marginS` seconds. */
export function isFresh(session: Pick<Session, 'expires_at'>, nowS = Date.now() / 1000, marginS = REFRESH_MARGIN_S): boolean {
  return typeof session.expires_at === 'number' && session.expires_at - nowS > marginS;
}

export type SessionSource = 'cache' | 'refreshed' | 'signed-up';

export interface LoadedSession {
  session: Session;
  source: SessionSource;
}

function authClient(env: SupabaseEnv) {
  return createClient(env.url, env.key, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

/**
 * Returns a usable session for `name`: the cached one if fresh, a refreshed one if it can be refreshed,
 * otherwise a brand-new anonymous user (the only path that counts against the sign-up rate limit).
 */
export async function loadSession(
  name: string,
  opts: { env?: SupabaseEnv; dir?: string; allowSignUp?: boolean; log?: (msg: string) => void } = {},
): Promise<LoadedSession> {
  const env = opts.env ?? supabaseEnv();
  const dir = opts.dir ?? SESSIONS_DIR;
  const log = opts.log ?? (() => {});
  const cached = readCachedSession(name, dir);
  if (cached && isFresh(cached)) return { session: cached, source: 'cache' };

  const client = authClient(env);
  if (cached) {
    const { data, error } = await client.auth.refreshSession({ refresh_token: cached.refresh_token });
    if (data.session && !error) {
      writeCachedSession(name, data.session, dir);
      return { session: data.session, source: 'refreshed' };
    }
    log(`session ${name}: refresh failed (${error?.message ?? 'no session'}), signing up a new anonymous user`);
  }

  if (opts.allowSignUp === false) throw new Error(`session ${name}: no usable cached session and sign-up is disabled`);
  const { data, error } = await client.auth.signInAnonymously();
  if (error || !data.session) {
    const msg = error?.message ?? 'no session returned';
    const limited = error?.status === 429 || /rate limit/i.test(msg);
    throw new Error(
      limited
        ? `anonymous sign-up rate limited by Supabase (~30/hour/IP). Wait, or run with fewer --players. (${msg})`
        : `anonymous sign-in failed for ${name}: ${msg}`,
    );
  }
  writeCachedSession(name, data.session, dir);
  return { session: data.session, source: 'signed-up' };
}

/**
 * Keeps one user's session valid for a long run. Concurrent callers share one refresh, because
 * Supabase refresh tokens rotate and a second refresh with the old token would fail.
 */
export class SessionHandle {
  private inflight: Promise<Session> | null = null;

  constructor(
    public readonly name: string,
    private session: Session,
    private readonly env: SupabaseEnv,
    private readonly dir = SESSIONS_DIR,
  ) {}

  get userId(): string {
    return this.session.user.id;
  }

  async accessToken(): Promise<string> {
    if (isFresh(this.session)) return this.session.access_token;
    this.inflight ??= loadSession(this.name, { env: this.env, dir: this.dir })
      .then((r) => (this.session = r.session))
      .finally(() => {
        this.inflight = null;
      });
    return (await this.inflight).access_token;
  }
}

/** Cookie name @supabase/ssr's browser client reads the session from. */
export function authCookieName(supabaseUrl: string): string {
  return `sb-${new URL(supabaseUrl).hostname.split('.')[0]}-auth-token`;
}

/** Max cookie chunk length used by @supabase/ssr. */
const COOKIE_CHUNK = 3180;

/** Encode a session the way @supabase/ssr writes it (`base64-` + base64url JSON, chunked if long). */
export function sessionCookies(supabaseUrl: string, session: Session): { name: string; value: string }[] {
  const name = authCookieName(supabaseUrl);
  const value = 'base64-' + Buffer.from(JSON.stringify(session), 'utf8').toString('base64url');
  if (value.length <= COOKIE_CHUNK) return [{ name, value }];
  const chunks: { name: string; value: string }[] = [];
  for (let i = 0; i * COOKIE_CHUNK < value.length; i++) {
    chunks.push({ name: `${name}.${i}`, value: value.slice(i * COOKIE_CHUNK, (i + 1) * COOKIE_CHUNK) });
  }
  return chunks;
}

/** Inverse of sessionCookies: rebuild the session from a browser's cookies (null if absent or unreadable). */
export function sessionFromCookies(supabaseUrl: string, cookies: { name: string; value: string }[]): Session | null {
  const name = authCookieName(supabaseUrl);
  const whole = cookies.find((c) => c.name === name)?.value;
  const chunks = cookies
    .filter((c) => c.name.startsWith(`${name}.`))
    .sort((a, b) => Number(a.name.slice(name.length + 1)) - Number(b.name.slice(name.length + 1)))
    .map((c) => c.value);
  const raw = whole ?? (chunks.length ? chunks.join('') : null);
  if (!raw) return null;
  try {
    const decoded = decodeURIComponent(raw);
    const json = decoded.startsWith('base64-') ? Buffer.from(decoded.slice(7), 'base64url').toString('utf8') : decoded;
    const s = JSON.parse(json) as Partial<Session>;
    return typeof s.access_token === 'string' && typeof s.refresh_token === 'string' && s.user?.id ? (s as Session) : null;
  } catch {
    return null;
  }
}
