// OWNER: S1. POST /api/rooms/[code]/kick → host only.
import { kickBody, parseBody } from '@/lib/contracts/api';
import { kick } from '@/lib/engine';
import { requireUser } from '@/lib/server/auth';
import { handle, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ code: string }> };

export function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { code } = await params;
    const { userId } = await requireUser(req);
    const body = await parseBody(kickBody, req);
    await kick(code, userId, body.userId);
    return ok({ ok: true as const });
  });
}
