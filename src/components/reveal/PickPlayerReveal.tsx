// S3. Most Likely reveal: vote bar race, then the title stamps on the winner.
'use client';
import { motion } from 'motion/react';
import type { RevealPayload } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';
import { PlayerAvatar, text, useConfetti, useStage, type PlayerLookup, type Size } from './util';

type Pick = Extract<RevealPayload, { kind: 'pick_player' }>;

export function PickPlayerReveal({ reveal, players, size, stageKey }: { reveal: Pick; players: PlayerLookup; size: Size; stageKey: string }) {
  const tally = [...reveal.tally].sort((a, b) => b.voterIds.length - a.voterIds.length);
  const max = Math.max(1, ...tally.map((t) => t.voterIds.length));
  const stage = useStage(3, 1400, stageKey); // 0 bars at 0, 1 race, 2 stamp
  useConfetti(stage >= 2 && reveal.titleTo.length > 0, stageKey);

  return (
    <div className={cn('flex w-full flex-col', size === 'screen' ? 'gap-4' : 'gap-2')}>
      {tally.map((t) => {
        const isTitle = reveal.titleTo.includes(t.playerId);
        return (
          <div key={t.playerId} className="flex items-center gap-3">
            <PlayerAvatar id={t.playerId} players={players} size={size === 'screen' ? 'lg' : 'md'} />
            <div className="relative flex-1">
              <div className={cn('flex items-center justify-between', text.body[size])}>
                <span className="font-semibold">{players.name(t.playerId)}</span>
                <span className="font-bold tabular-nums text-yellow">{stage >= 1 ? t.voterIds.length : 0}</span>
              </div>
              <div className={cn('mt-1 overflow-hidden rounded-full bg-secondary', size === 'screen' ? 'h-5' : 'h-2.5')}>
                <motion.div className={cn('h-full rounded-full', isTitle && stage >= 2 ? 'bg-yellow' : 'bg-pink')}
                  initial={{ width: 0 }} animate={{ width: stage >= 1 ? `${(t.voterIds.length / max) * 100}%` : 0 }}
                  transition={{ duration: 1.2, ease: 'easeOut' }} />
              </div>
              {isTitle && stage >= 2 && (
                <motion.span initial={{ scale: 3, opacity: 0, rotate: -20 }} animate={{ scale: 1, opacity: 1, rotate: -6 }}
                  transition={{ type: 'spring', stiffness: 300, damping: 12 }}
                  className={cn('absolute -top-3 right-10 rounded-md border-2 border-yellow px-2 font-display font-black uppercase text-yellow', text.small[size])}>
                  👑 Most likely
                </motion.span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
