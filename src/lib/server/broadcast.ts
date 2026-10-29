// FROZEN (lead). Every mutating route ends with `await bumpAndBroadcast(roomId, code)`.
// Increments rooms.version and broadcasts event "v" {version} on Realtime channel `room:CODE`
// (via public.bump_and_broadcast → realtime.send). Clients refetch /state on a higher version.
import 'server-only';
import { db, type Queryable } from './db';

export async function bumpAndBroadcast(roomId: string, _code?: string, q: Queryable = db()): Promise<number | null> {
  try {
    const { rows } = await q.query<{ v: number | null }>('select public.bump_and_broadcast($1) as v', [roomId]);
    return rows[0]?.v ?? null;
  } catch (e) {
    // A failed ping must never fail the mutation: clients also poll every 2s.
    console.error('[broadcast] failed', roomId, (e as Error).message);
    return null;
  }
}
