// S3. Animated leaderboard (layout reorder). Shows the pink cow and this round's +delta.
'use client';
import { motion } from 'motion/react';
import type { PublicPlayer } from '@/lib/contracts/types';
import { Avatar, playerColor } from '@/components/shared';
import { cn } from '@/lib/utils';
import type { Size } from './util';

export function Leaderboard({
  players, deltas, size, meId, limit,
}: { players: PublicPlayer[]; deltas?: Record<string, number>; size: Size; meId?: string; limit?: number }) {
  const index = new Map(players.map((p, i) => [p.id, i]));
  const ranked = [...players].sort((a, b) => b.score - a.score).slice(0, limit ?? players.length);
  return (
    <ol className={cn('flex w-full flex-col', size === 'screen' ? 'gap-3' : 'gap-1.5')} data-testid="leaderboard">
      {ranked.map((p, i) => (
        <motion.li layout key={p.id} transition={{ type: 'spring', stiffness: 300, damping: 30 }}
          className={cn('flex items-center gap-3 rounded-xl bg-surface', size === 'screen' ? 'px-5 py-3 text-3xl' : 'px-3 py-2 text-base',
            p.id === meId && 'ring-2 ring-pink')}>
          <span className="w-8 font-display font-bold text-muted-foreground tabular-nums">{i + 1}</span>
          <Avatar emoji={p.avatar} color={playerColor(index.get(p.id) ?? 0)} size={size === 'screen' ? 'md' : 'sm'} dim={!p.online} />
          <span className="min-w-0 flex-1 truncate font-semibold">
            {p.nickname}
            {p.hasCow && <span className="ml-1" title="Holds the pink cow: can't finish #1">🐄</span>}
          </span>
          {deltas?.[p.id] ? (
            <motion.span initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="font-bold text-mint tabular-nums">
              +{deltas[p.id]}
            </motion.span>
          ) : null}
          <span className="w-20 text-right font-display font-bold tabular-nums">{p.score}</span>
        </motion.li>
      ))}
    </ol>
  );
}
