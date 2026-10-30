// S3. Shared helpers for reveal components.
'use client';
import { useEffect, useState } from 'react';
import type { PublicPlayer, RoomState } from '@/lib/contracts/types';
import { Avatar, playerColor } from '@/components/shared';

export type Size = 'phone' | 'screen';

export interface PlayerLookup {
  get: (id: string) => { player: PublicPlayer; index: number } | undefined;
  name: (id: string) => string;
}

export function lookup(players: PublicPlayer[]): PlayerLookup {
  const map = new Map(players.map((p, index) => [p.id, { player: p, index }]));
  return {
    get: (id) => map.get(id),
    name: (id) => (id === 'ai' ? 'The AI 🤖' : id === 'truth' ? 'The truth' : (map.get(id)?.player.nickname ?? 'Someone')),
  };
}

export function PlayerAvatar({ id, players, size }: { id: string; players: PlayerLookup; size: 'sm' | 'md' | 'lg' | 'xl' }) {
  const hit = players.get(id);
  if (!hit) return <Avatar emoji={id === 'ai' ? '🤖' : '❔'} size={size} />;
  return <Avatar emoji={hit.player.avatar} color={playerColor(hit.index)} size={size} />;
}

/** Advances 0..steps-1 every `ms`, restarting when `key` changes. Reduced motion jumps to the end. */
export function useStage(steps: number, ms: number, key: string): number {
  const [stage, setStage] = useState(0);
  useEffect(() => {
    const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setStage(steps - 1);
      return;
    }
    setStage(0);
    let s = 0;
    const t = setInterval(() => {
      s++;
      setStage(Math.min(s, steps - 1));
      if (s >= steps - 1) clearInterval(t);
    }, ms);
    return () => clearInterval(t);
  }, [steps, ms, key]);
  return stage;
}

/** Fire confetti once per key (client only, lazy-loaded). */
export function useConfetti(fire: boolean, key: string, big = false) {
  useEffect(() => {
    if (!fire) return;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let cancelled = false;
    void import('canvas-confetti').then(({ default: confetti }) => {
      if (cancelled) return;
      const colors = ['#FF3D7F', '#FFD23F', '#3DFFB5', '#5CC8FF'];
      confetti({ particleCount: big ? 220 : 120, spread: big ? 110 : 80, origin: { y: 0.6 }, colors, disableForReducedMotion: true });
    });
    return () => {
      cancelled = true;
    };
  }, [fire, key, big]);
}

export const text = {
  title: { phone: 'text-xl', screen: 'text-5xl' },
  body: { phone: 'text-base', screen: 'text-3xl' },
  small: { phone: 'text-xs', screen: 'text-xl' },
  big: { phone: 'text-6xl', screen: 'text-[12rem]' },
} as const;

export function roundKey(state: RoomState): string {
  return `${state.round?.id ?? 'none'}:${state.round?.phase ?? ''}`;
}
