// OWNER: S1. POST /api/rooms/[code]/settings → host only, lobby only.
import { parseBody, settingsBody } from '@/lib/contracts/api';
import { updateRoomSettings } from '@/lib/engine';
import { requireUser } from '@/lib/server/auth';
import { handle, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ code: string }> };

export function POST(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { code } = await params;
    const { userId } = await requireUser(req);
    const { settings } = await parseBody(settingsBody, req);
    await updateRoomSettings(code, userId, settings);
    return ok({ ok: true as const });
  });
}
