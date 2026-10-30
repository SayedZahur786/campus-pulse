// OWNER: S1. POST /api/rooms/[code]/submit → validated, moderated, committed; auto-advances when all are in.
import { parseBody, submitBody } from '@/lib/contracts/api';
import type { SubmitBody } from '@/lib/contracts/types';
import { submit } from '@/lib/engine';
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
    const body = (await parseBody(submitBody, req)) as SubmitBody;
    await submit(code, userId, body);
    return ok({ ok: true as const });
  });
}
