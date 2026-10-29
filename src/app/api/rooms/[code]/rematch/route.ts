// OWNER: S1. POST /api/rooms/[code]/rematch → host only, after the game ends; idempotent, returns the new code.
import { emptyBody, parseBody } from '@/lib/contracts/api';
import { rematch } from '@/lib/engine';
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
    return ok(await rematch(code, userId));
  });
}
