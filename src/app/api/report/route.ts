// OWNER: S5. Report a ballot entry. Reporter must be a player in the room.
import { reportBody, parseBody, AppError } from '@/lib/contracts/api';
import { requireUser } from '@/lib/server/auth';
import { db } from '@/lib/server/db';
import { handle, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(req: Request) {
  return handle(async () => {
    const { userId } = await requireUser(req);
    const body = await parseBody(reportBody, req);
    const { rows } = await db().query<{ room_id: string }>(
      `select r.id as room_id
         from rooms r
         join room_players p on p.room_id = r.id and p.user_id = $2
         join rounds rd on rd.room_id = r.id and rd.id = $3
        where r.code = $1`,
      [body.roomCode, userId, body.roundId],
    );
    if (!rows[0]) throw new AppError('NOT_IN_ROOM', 'You are not in this room');
    await db().query(
      'insert into reports (room_id, round_id, ballot_id, reporter_id, reason) values ($1, $2, $3, $4, $5)',
      [rows[0].room_id, body.roundId, body.ballotId, userId, body.reason || null],
    );
    console.info('[report] filed', { roomId: rows[0].room_id, roundId: body.roundId, ballotId: body.ballotId });
    return ok({ ok: true });
  });
}
