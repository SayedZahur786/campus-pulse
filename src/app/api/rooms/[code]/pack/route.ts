// OWNER: S1. POST /api/rooms/[code]/pack → host only; ai.generatePack (8s cap) into rooms.generated.
import { packBody, parseBody } from '@/lib/contracts/api';
import { generateRoomPack } from '@/lib/engine';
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
    const { vibe } = await parseBody(packBody, req);
    return ok(await generateRoomPack(code, userId, vibe));
  });
}
