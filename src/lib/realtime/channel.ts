// S5. One Realtime channel per room per tab, shared by useRoom (event "v") and reactions (event "react").
// Supabase rejects two channels with the same topic in one client, so everyone goes through here.
'use client';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabaseBrowser } from '@/lib/supabase/browser';

type Handler = (payload: Record<string, unknown>) => void;

interface Entry {
  channel: RealtimeChannel;
  handlers: Map<string, Set<Handler>>;
  refs: number;
}

const entries = new Map<string, Entry>();

function topic(code: string) {
  return `room:${code.toUpperCase()}`;
}

function ensure(code: string): Entry {
  const key = topic(code);
  let entry = entries.get(key);
  if (entry) return entry;
  const handlers = new Map<string, Set<Handler>>();
  const channel = supabaseBrowser().channel(key, { config: { broadcast: { self: true } } });
  for (const event of ['v', 'react']) {
    handlers.set(event, new Set());
    channel.on('broadcast', { event }, (msg) => {
      for (const h of handlers.get(event) ?? []) h((msg.payload ?? {}) as Record<string, unknown>);
    });
  }
  channel.subscribe();
  entry = { channel, handlers, refs: 0 };
  entries.set(key, entry);
  return entry;
}

/** Listen to a broadcast event on the room channel. Returns an unsubscribe function. */
export function onRoomEvent(code: string, event: 'v' | 'react', handler: Handler): () => void {
  const entry = ensure(code);
  entry.refs++;
  entry.handlers.get(event)!.add(handler);
  return () => {
    entry.handlers.get(event)!.delete(handler);
    if (--entry.refs <= 0) {
      entries.delete(topic(code));
      void supabaseBrowser().removeChannel(entry.channel);
    }
  };
}

/** Broadcast from this client (used for emoji reactions; no API call). */
export async function sendRoomEvent(code: string, event: 'react', payload: Record<string, unknown>): Promise<void> {
  const entry = ensure(code);
  await entry.channel.send({ type: 'broadcast', event, payload });
}

export function getRoomChannel(code: string): RealtimeChannel {
  return ensure(code).channel;
}
