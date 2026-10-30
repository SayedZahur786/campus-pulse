// OWNER: S1. POST /api/rooms/[code]/start → host only; builds the plan and opens round 0 (intro).
import { emptyBody, parseBody } from '@/lib/contracts/api';
import { assertHost, requireRoom, startGame } from '@/lib/engine';
import { requireUser } from '@/lib/server/auth';
import { handle, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ code: string }> };

export function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { code } = await params;
    const { userId } = await requireUser(req);
    await parseBody(emptyBody, req);
    const room = await requireRoom(code);
    assertHost(room, userId);
    await startGame(room.id);
    return ok({ ok: true as const });
  });
}
