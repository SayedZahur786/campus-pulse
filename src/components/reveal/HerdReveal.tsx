// S3. Herd reveal: answers fall into cluster bins, majority bin pulses, pink cow drops with a moo.
'use client';
import { motion } from 'motion/react';
import type { RevealPayload } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';
import { PlayerAvatar, text, useConfetti, useStage, type PlayerLookup, type Size } from './util';

type Herd = Extract<RevealPayload, { kind: 'herd' }>;

export function HerdReveal({ reveal, players, size, stageKey }: { reveal: Herd; players: PlayerLookup; size: Size; stageKey: string }) {
  const clusters = [...reveal.clusters].sort((a, b) => b.memberIds.length - a.memberIds.length);
  const stage = useStage(4, 1100, stageKey); // 0 bins, 1 members fall, 2 majority, 3 cow
  useConfetti(stage >= 2 && !!reveal.majorityLabel, stageKey);

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className={cn('grid w-full gap-3', size === 'screen' ? 'grid-cols-3' : 'grid-cols-2')}>
        {clusters.map((c, i) => {
          const majority = stage >= 2 && c.label === reveal.majorityLabel;
          return (
            <motion.div key={c.label} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}
              className={cn('flex flex-col gap-2 rounded-2xl bg-surface', size === 'screen' ? 'p-5' : 'p-3',
                majority && 'ring-2 ring-mint', majority && 'animate-pulse')}>
              <div className="flex items-baseline justify-between gap-2">
                <span className={cn('truncate font-display font-bold', text.body[size])}>{c.label}</span>
                <span className={cn('font-bold tabular-nums text-yellow', text.body[size])}>{stage >= 1 ? c.memberIds.length : ''}</span>
              </div>
              <div className="flex flex-wrap gap-1">
                {stage >= 1 && c.memberIds.map((m, j) => (
                  <motion.span key={m} initial={{ y: -60, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: j * 0.12, type: 'spring', stiffness: 300, damping: 14 }} className="relative">
                    <PlayerAvatar id={m} players={players} size={size === 'screen' ? 'md' : 'sm'} />
                    {stage >= 3 && reveal.cowTo === m && (
                      <motion.span initial={{ y: -200, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
                        transition={{ type: 'spring', stiffness: 200, damping: 10 }}
                        className={cn('absolute -top-6 left-1/2 -translate-x-1/2', size === 'screen' ? 'text-5xl' : 'text-3xl')}>
                        🐄
                      </motion.span>
                    )}
                  </motion.span>
                ))}
              </div>
              {size === 'screen' && stage >= 1 && (
                <p className="truncate text-lg text-muted-foreground">{[...new Set(c.answers)].join(' · ')}</p>
              )}
            </motion.div>
          );
        })}
      </div>
      {stage >= 2 && (
        <motion.p initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={cn('text-center font-display font-bold', text.title[size])}>
          {reveal.majorityLabel ? <>The herd says <span className="text-mint">{reveal.majorityLabel}</span> 🐑</> : 'No majority. Total chaos. Nobody scores.'}
        </motion.p>
      )}
      {stage >= 3 && reveal.cowTo && (
        <motion.p initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }}
          className={cn('rounded-full bg-pink px-4 py-1 font-bold text-background', text.body[size])}>
          🐄 MOO! {players.name(reveal.cowTo)} gets the pink cow
        </motion.p>
      )}
    </div>
  );
}
