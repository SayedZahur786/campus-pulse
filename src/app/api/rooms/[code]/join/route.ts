// OWNER: S1. POST /api/rooms/[code]/join → join or idempotently rejoin (late joiners spectate one round).
import { joinBody, parseBody } from '@/lib/contracts/api';
import { joinRoom } from '@/lib/engine';
import { requireUser } from '@/lib/server/auth';
import { handle, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ code: string }> };

export function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { code } = await params;
    const { userId } = await requireUser(req);
    const body = await parseBody(joinBody, req);
    await joinRoom(code, userId, { nickname: body.nickname, avatar: body.avatar, facts: body.facts });
    return ok({ ok: true as const });
  });
}
