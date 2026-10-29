// OWNER: S1. POST /api/rooms/[code]/advance → idempotent conditional phase advance. Any signed-in client may
// call it when its timer hits zero; only the host may `force` (e.g. skip the reveal).
import { AppError, advanceBody, parseBody } from '@/lib/contracts/api';
import { advance, requireRoom } from '@/lib/engine';
import { getRound } from '@/lib/engine/repo';
import { requireUser } from '@/lib/server/auth';
import { handle, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ code: string }> };
export const maxDuration = 30;

export function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { code } = await params;
    const { userId } = await requireUser(req);
    const body = await parseBody(advanceBody, req);
    const room = await requireRoom(code);
    const round = await getRound(body.roundId);
    if (!round || round.room_id !== room.id) throw new AppError('INVALID_INPUT', 'Round is not in this room');
    if (body.force && room.host_id !== userId) throw new AppError('NOT_HOST', 'Only the host can skip ahead');
    const advanced = await advance(round.id, body.fromPhase, { force: !!body.force });
    return ok({ ok: true as const, advanced });
  });
}
