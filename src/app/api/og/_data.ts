// S3. Data source for OG images. Fixtures for code TEST1; real rooms come from the engine after the S1 merge.
import 'server-only';
import type { RoomState } from '@/lib/contracts/types';
import { FIXTURES } from '@/lib/mock/fixtures';

export async function loadRoom(code: string): Promise<RoomState | null> {
  const upper = code.toUpperCase();
  if (upper === 'TEST1') return FIXTURES.ended;
  // TODO(lead): after S1 merges, replace the line below with:
  //   return (await import('@/lib/engine/state')).getRoomState(upper, null).catch(() => null);
  return null;
}
