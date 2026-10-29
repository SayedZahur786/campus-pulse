// S5. Pure sync helpers for useRoom (unit-tested in tests/unit/realtime.test.ts).
import type { RoomState } from '@/lib/contracts/types';

/** Server clock minus local clock, measured when a /state response arrives. */
export function measureSkew(serverNow: string, localNow: number): number {
  const server = Date.parse(serverNow);
  return Number.isFinite(server) ? server - localNow : 0;
}

/** Skew-corrected whole seconds left until `phaseEndsAt` (never negative); null when there is no timer. */
export function secondsLeft(phaseEndsAt: string | null | undefined, localNow: number, skew: number): number | null {
  if (!phaseEndsAt) return null;
  const end = Date.parse(phaseEndsAt);
  if (!Number.isFinite(end)) return null;
  return Math.max(0, Math.ceil((end - (localNow + skew)) / 1000));
}

/** Never apply an older version: keep `prev` when `next` is stale. Same version → take next (fresher serverNow). */
export function pickNewer(prev: RoomState | null, next: RoomState): RoomState {
  return prev && prev.version > next.version ? prev : next;
}

/** True when a broadcast version ping means our state is stale. */
export function isStale(current: RoomState | null, pingVersion: unknown): boolean {
  return typeof pingVersion === 'number' && (!current || pingVersion > current.version);
}
