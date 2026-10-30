// S3. Data source for OG images. Fixtures for code TEST1; real rooms come from the engine.
import 'server-only';
import type { RoomState } from '@/lib/contracts/types';
import { FIXTURES } from '@/lib/mock/fixtures';
import { getRoomState } from '@/lib/engine/state';

export async function loadRoom(code: string): Promise<RoomState | null> {
  const upper = code.toUpperCase();
  if (upper === 'TEST1') return FIXTURES.ended;
  return getRoomState(upper, null).catch((e: unknown) => {
    console.error('[og] getRoomState failed', (e as Error).message);
    return null;
  });
}
