// OWNER: S1. Fire-and-forget work (host lines, wrap lines, anchoring).
// Inside a Next request this uses `after()`; outside one (tests, scripts) it runs detached and is tracked
// so callers can `flushDeferred()` before cleaning up.
import 'server-only';
import { after } from 'next/server';

const pending = new Set<Promise<void>>();

export function defer(label: string, fn: () => Promise<void>): void {
  const run = async () => {
    try {
      await fn();
    } catch (e) {
      console.error(`[engine] deferred ${label} failed:`, (e as Error).message);
    }
  };
  try {
    after(run);
  } catch {
    const p = run().finally(() => pending.delete(p));
    pending.add(p);
  }
}

/** Await every detached deferred task (no-op inside requests, where `after()` owns them). */
export async function flushDeferred(): Promise<void> {
  while (pending.size) await Promise.all([...pending]);
}
