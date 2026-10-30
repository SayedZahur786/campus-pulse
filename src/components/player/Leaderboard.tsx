// OWNER: S2. Rank list (cow icon via PlayerChip), used between rounds and on the end screen.
'use client';
import { motion } from 'motion/react';
import { PlayerChip } from '@/components/shared';
import type { RoomState } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';
import { standings } from './logic';

const MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

export function Leaderboard({ state, showDeltas }: { state: RoomState; showDeltas?: boolean }) {
  const rows = standings(state);
  const deltas = state.round?.results?.deltas ?? {};
  return (
    <ol className="flex flex-col gap-2" data-testid="leaderboard">
      {rows.map((r, i) => {
        const d = deltas[r.player.id];
        return (
          <motion.li
            key={r.player.id}
            layout
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: i * 0.05 }}
            className={cn(
              'flex items-center gap-3 rounded-2xl bg-surface px-3 py-2 ring-1 ring-border',
              r.player.id === state.me?.id && 'ring-2 ring-pink',
            )}
          >
            <span className="w-7 text-center font-display text-lg font-bold tabular-nums">{MEDALS[r.rank] ?? r.rank}</span>
            <PlayerChip player={r.player} index={r.index} size="sm" className="flex-1" />
            {showDeltas && d !== undefined && d > 0 && <span className="text-sm font-bold text-mint tabular-nums">+{d}</span>}
            <span className="w-14 text-right font-display font-bold tabular-nums">{r.score}</span>
          </motion.li>
        );
      })}
    </ol>
  );
}
