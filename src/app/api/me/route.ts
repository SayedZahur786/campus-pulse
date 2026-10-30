// OWNER: S5. Delete everything we hold about the caller (DPDP right to erasure).
import { requireUser } from '@/lib/server/auth';
import { tx } from '@/lib/server/db';
import { handle, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function DELETE(req: Request) {
  return handle(async () => {
    const { userId } = await requireUser(req);
    await tx(async (c) => {
      await c.query('delete from submissions where user_id = $1', [userId]);
      await c.query('delete from room_players where user_id = $1', [userId]);
      await c.query('delete from reports where reporter_id = $1', [userId]);
      await c.query('delete from group_members where user_id = $1', [userId]);
      await c.query('delete from streaks where user_id = $1', [userId]);
      await c.query('delete from profiles where id = $1', [userId]);
      await c.query('delete from auth.users where id = $1', [userId]);
    });
    console.info('[me] deleted user data');
    return ok({ ok: true });
  });
}
