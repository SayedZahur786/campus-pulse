// S3. Emoji reactions: clients broadcast event "react" on room:CODE directly (no API), the screen floats them up.
'use client';
import { useEffect, useState } from 'react';
import { onRoomEvent, sendRoomEvent } from '@/lib/realtime/channel';

export const REACTION_EMOJIS = ['😂', '🔥', '💀', '😱', '👏', '🐄'] as const;

export interface FloatingReaction {
  id: number;
  emoji: string;
  x: number; // 0..100 (% of width)
}

let lastSent = 0;

/** Broadcast a reaction. Throttled to 4/second per tab; only known emojis are sent. */
export async function sendReaction(code: string, emoji: string): Promise<void> {
  if (!(REACTION_EMOJIS as readonly string[]).includes(emoji)) return;
  const now = Date.now();
  if (now - lastSent < 250) return;
  lastSent = now;
  try {
    await sendRoomEvent(code, 'react', { emoji });
  } catch (e) {
    console.warn('[reactions] send failed', (e as Error).message);
  }
}

/** Live list of floating reactions for a room (each lives ~3s). */
export function useReactions(code: string | null, max = 40): FloatingReaction[] {
  const [items, setItems] = useState<FloatingReaction[]>([]);
  useEffect(() => {
    if (!code) return;
    let seq = 0;
    let off: (() => void) | undefined;
    try {
      off = onRoomEvent(code, 'react', (payload) => {
        const emoji = typeof payload.emoji === 'string' ? payload.emoji : '';
        if (!(REACTION_EMOJIS as readonly string[]).includes(emoji)) return;
        const item = { id: ++seq, emoji, x: 5 + Math.random() * 90 };
        setItems((xs) => [...xs.slice(-(max - 1)), item]);
        setTimeout(() => setItems((xs) => xs.filter((x) => x.id !== item.id)), 3200);
      });
    } catch (e) {
      console.warn('[reactions] unavailable', (e as Error).message);
    }
    return () => off?.();
  }, [code, max]);
  return items;
}
