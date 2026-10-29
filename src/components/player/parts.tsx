// OWNER: S2. Small layout pieces shared by the phone screens.
'use client';
import { motion } from 'motion/react';
import { Avatar, Countdown, playerColor } from '@/components/shared';
import { MODES } from '@/lib/contracts/modes';
import type { RoomState } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';
import { phaseTotal } from './logic';

/** Full-height, never-scroll screen. Children decide which region (if any) scrolls. */
export function Shell({ testId, className, children }: { testId?: string; className?: string; children: React.ReactNode }) {
  return (
    <div data-testid={testId} className={cn('flex h-full min-h-0 flex-col gap-4 safe-px safe-pb pt-3', className)}>
      {children}
    </div>
  );
}

/** Top bar during a round: mode, round counter, countdown, my score. */
export function RoundHeader({ state, secondsLeft }: { state: RoomState; secondsLeft: number | null }) {
  const round = state.round;
  if (!round) return null;
  const mode = MODES[round.mode];
  const me = state.players.find((p) => p.id === state.me?.id);
  return (
    <header className="flex items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="truncate font-display text-sm font-bold">
          {mode.emoji} {mode.name}
        </div>
        <div className="text-xs text-muted-foreground tabular-nums">
          Round {round.idx + 1}/{state.room.totalRounds}
          {me && <> · {me.score} pts{me.hasCow && ' 🐄'}</>}
        </div>
      </div>
      {round.phase !== 'reveal' && round.phase !== 'intro' && <Countdown seconds={secondsLeft} total={phaseTotal(round.mode, round.phase)} size={48} />}
    </header>
  );
}

export function QuestionCard({ text, className }: { text: string; className?: string }) {
  return (
    <div className={cn('rounded-2xl bg-surface p-4 ring-1 ring-border', className)}>
      <p className="font-display text-xl leading-snug font-bold text-balance">{text}</p>
    </div>
  );
}

/** Avatars of everyone, lit up when they've submitted in the current phase. */
export function SubmittedRow({ state, label = true }: { state: RoomState; label?: boolean }) {
  const done = new Set(state.round?.submittedIds ?? []);
  return (
    <div className="flex flex-col items-center gap-2" data-testid="submitted-row">
      {label && (
        <div className="text-sm text-muted-foreground tabular-nums">
          {done.size}/{state.players.length} locked in
        </div>
      )}
      <div className="flex flex-wrap justify-center gap-2">
        {state.players.map((p, i) => {
          const isDone = done.has(p.id);
          return (
            <motion.div
              key={p.id}
              animate={isDone ? { scale: [1, 1.25, 1], opacity: 1 } : { opacity: 0.35 }}
              transition={{ duration: 0.35 }}
              className="relative"
              title={p.nickname}
            >
              <Avatar emoji={p.avatar} color={playerColor(i)} size="sm" />
              {isDone && <span className="absolute -right-1 -bottom-1 text-xs">✅</span>}
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

export const bigButton = 'h-14 w-full rounded-2xl text-lg font-bold';
