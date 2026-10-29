// LEAD stub → S5 may extend (keep the exported signatures).
'use client';
import { supabaseBrowser } from '@/lib/supabase/browser';

export interface Session {
  userId: string;
  accessToken: string;
}

let inflight: Promise<Session> | null = null;

/** Returns the current session, signing in anonymously if there is none. Concurrent calls share one sign-in. */
export function ensureSession(): Promise<Session> {
  inflight ??= (async () => {
    const supabase = supabaseBrowser();
    const { data } = await supabase.auth.getSession();
    if (data.session) return { userId: data.session.user.id, accessToken: data.session.access_token };
    const { data: signed, error } = await supabase.auth.signInAnonymously();
    if (error || !signed.session) throw new Error(error?.message ?? 'Anonymous sign-in failed');
    return { userId: signed.session.user.id, accessToken: signed.session.access_token };
  })().finally(() => {
    inflight = null;
  });
  return inflight;
}

/** Current session without signing in (null for spectators such as the big screen). */
export async function currentSession(): Promise<Session | null> {
  const { data } = await supabaseBrowser().auth.getSession();
  return data.session ? { userId: data.session.user.id, accessToken: data.session.access_token } : null;
}
