// OWNER: S1. POST /api/rooms → create a room, host joins as player.
import { createRoomBody, parseBody } from '@/lib/contracts/api';
import { createRoom } from '@/lib/engine';
import { requireUser } from '@/lib/server/auth';
import { handle, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export function POST(req: Request) {
  return handle(async () => {
    const { userId } = await requireUser(req);
    const body = await parseBody(createRoomBody, req);
    const { code } = await createRoom(userId, body.settings, body.host);
    return ok({ code });
  });
}
