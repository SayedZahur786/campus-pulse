// S3. <Reveal state size /> — used by the phone app (S2) and the big screen. Dispatches on results.reveal.kind.
'use client';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { RoomState } from '@/lib/contracts/types';
import { MODES } from '@/lib/contracts/modes';
import { cn } from '@/lib/utils';
import { WriteVoteReveal } from './WriteVoteReveal';
import { HerdReveal } from './HerdReveal';
import { PickPlayerReveal } from './PickPlayerReveal';
import { PredictReveal } from './PredictReveal';
import { lookup, roundKey, text, type Size } from './util';

export { Leaderboard } from './Leaderboard';
export { sendReaction, useReactions, REACTION_EMOJIS } from './reactions';

export function Reveal({ state, size }: { state: RoomState; size: Size }) {
  const round = state.round;
  const results = round?.results;
  if (!round || !results) {
    return <p className={cn('text-center text-muted-foreground', text.body[size])}>Counting votes…</p>;
  }
  const players = lookup(state.players);
  const key = roundKey(state);
  const r = results.reveal;
  return (
    <div className={cn('flex w-full flex-col items-center', size === 'screen' ? 'gap-8' : 'gap-4')} data-testid="reveal">
      <div className={cn('text-center font-display font-bold', text.title[size])}>
        <span className="mr-2">{MODES[round.mode].emoji}</span>
        {round.question.text}
      </div>
      {r.kind === 'write_vote' && <WriteVoteReveal entries={r.entries} players={players} size={size} stageKey={key} />}
      {r.kind === 'herd' && <HerdReveal reveal={r} players={players} size={size} stageKey={key} />}
      {r.kind === 'pick_player' && <PickPlayerReveal reveal={r} players={players} size={size} stageKey={key} />}
      {r.kind === 'predict' && <PredictReveal reveal={r} players={players} size={size} stageKey={key} />}
      {results.hostLine && <HostLine line={results.hostLine} size={size} delayMs={size === 'screen' ? 5000 : 4000} />}
      {round.commitRoot && (
        <a href={`/verify/${round.id}`} target="_blank" rel="noreferrer"
          className={cn('rounded-full bg-surface px-3 py-1 text-muted-foreground hover:text-foreground', text.small[size])}
          data-testid="verified-chip">
          🔒 verified
        </a>
      )}
    </div>
  );
}

/** AI host one-liner, typed out after the reveal animation. */
export function HostLine({ line, size, delayMs = 0 }: { line: string; size: Size; delayMs?: number }) {
  const [n, setN] = useState(0);
  useEffect(() => {
    setN(0);
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (reduce) {
      setN(line.length);
      return;
    }
    let iv: ReturnType<typeof setInterval> | undefined;
    const start = setTimeout(() => {
      iv = setInterval(() => setN((x) => (x >= line.length ? (clearInterval(iv), x) : x + 1)), 28);
    }, delayMs);
    return () => {
      clearTimeout(start);
      if (iv) clearInterval(iv);
    };
  }, [line, delayMs]);
  if (n === 0) return null;
  return (
    <motion.p initial={{ opacity: 0 }} animate={{ opacity: 1 }}
      className={cn('max-w-3xl rounded-2xl bg-surface text-center italic', size === 'screen' ? 'p-6 text-3xl' : 'p-3 text-sm')}
      data-testid="host-line">
      🎙️ {line.slice(0, n)}
      {n < line.length && <span className="animate-pulse">▍</span>}
    </motion.p>
  );
}
