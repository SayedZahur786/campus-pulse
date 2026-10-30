// S3. write_vote reveal: cards flip one by one, voter avatars fly in, then the author; seat pick crown,
// Turing AI glitch, Bluff truth glow, removed 🚫.
'use client';
import { useEffect, useRef } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { RevealPayload } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';
import { PlayerAvatar, text, useConfetti, useStage, type PlayerLookup, type Size } from './util';

type Entries = Extract<RevealPayload, { kind: 'write_vote' }>['entries'];

export function WriteVoteReveal({
  entries, players, size, stageKey,
}: { entries: Entries; players: PlayerLookup; size: Size; stageKey: string }) {
  // Least votes first, winner last: build suspense.
  const ordered = [...entries].sort((a, b) => a.voterIds.length - b.voterIds.length);
  const maxVotes = Math.max(0, ...entries.map((e) => e.voterIds.length));
  // stages: each card gets 2 steps (flip+votes, author), then final
  const stage = useStage(ordered.length * 2 + 1, size === 'screen' ? 900 : 650, stageKey);
  const done = stage >= ordered.length * 2;
  useConfetti(done && maxVotes > 0, stageKey);

  // Keep the card being revealed in view (the winner comes last, usually below the fold on phones).
  const cards = useRef<(HTMLDivElement | null)[]>([]);
  useEffect(() => {
    const current = cards.current[Math.min(Math.floor(stage / 2), ordered.length - 1)];
    current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [stage, ordered.length]);

  return (
    <div className={cn('flex w-full flex-col', size === 'screen' ? 'gap-5' : 'gap-2')}>
      {ordered.map((e, i) => {
        const shown = stage >= i * 2;
        const authorShown = stage >= i * 2 + 1;
        const winner = done && e.voterIds.length === maxVotes && maxVotes > 0;
        return (
          <motion.div
            key={e.id}
            ref={(el) => {
              cards.current[i] = el;
            }}
            initial={{ rotateX: 90, opacity: 0 }}
            animate={shown ? { rotateX: 0, opacity: 1 } : { rotateX: 90, opacity: 0 }}
            transition={{ type: 'spring', stiffness: 220, damping: 20 }}
            className={cn(
              'relative rounded-2xl bg-surface',
              size === 'screen' ? 'p-6' : 'p-3',
              winner && 'ring-2 ring-yellow',
              e.isTruth && authorShown && 'ring-2 ring-mint shadow-[0_0_40px_var(--mint)]',
              e.removed && 'opacity-60',
            )}
            data-testid="reveal-entry"
          >
            <div className="flex items-start justify-between gap-3">
              <p className={cn('font-display font-semibold', text.body[size], e.isAI && authorShown && 'animate-pulse')}>
                {e.isAI && authorShown ? <span className="mr-2">🤖</span> : null}
                {e.text}
              </p>
              <span className={cn('shrink-0 font-display font-bold tabular-nums text-yellow', text.body[size])}>
                {shown ? e.voterIds.length : ''}
              </span>
            </div>
            <div className="mt-2 flex min-h-8 flex-wrap items-center gap-1">
              <AnimatePresence>
                {shown && e.voterIds.map((v, j) => (
                  <motion.span key={v} initial={{ y: -40, opacity: 0, scale: 0.4 }} animate={{ y: 0, opacity: 1, scale: 1 }}
                    transition={{ delay: 0.08 * j, type: 'spring', stiffness: 400, damping: 18 }}>
                    <PlayerAvatar id={v} players={players} size={size === 'screen' ? 'md' : 'sm'} />
                  </motion.span>
                ))}
              </AnimatePresence>
              <span className="flex-1" />
              {authorShown && (
                <motion.span initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }}
                  className={cn('flex items-center gap-1 text-muted-foreground', text.small[size])}>
                  {e.isTruth ? '✅ the truth' : e.isAI ? 'written by the AI' : `by ${players.name(e.authorId)}`}
                  {!e.isTruth && !e.isAI && <PlayerAvatar id={e.authorId} players={players} size="sm" />}
                </motion.span>
              )}
            </div>
            {e.seatPick && authorShown && (
              <motion.span initial={{ scale: 3, rotate: -30, opacity: 0 }} animate={{ scale: 1, rotate: -12, opacity: 1 }}
                transition={{ type: 'spring', stiffness: 300, damping: 12 }}
                className={cn('absolute -top-3 -right-2 rounded-full bg-yellow px-2 py-0.5 font-bold text-background', text.small[size])}>
                👑 Seat&apos;s Pick
              </motion.span>
            )}
          </motion.div>
        );
      })}
    </div>
  );
}
