// OWNER: S1. GET /api/rooms/[code]/state → personalised RoomState. Works without a token (big screen, me: null).
import { getRoomState } from '@/lib/engine';
import { optionalUser } from '@/lib/server/auth';
import { handle, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ code: string }> };
export const maxDuration = 30;

export function GET(req: Request, { params }: Ctx) {
  return handle(async () => {
    const { code } = await params;
    const user = await optionalUser(req).catch(() => null);
    return ok(await getRoomState(code, user?.userId ?? null));
  });
}
