// OWNER: S2. Reveal phase on the phone: S3's reveal, my +points badge, leaderboard, host "Next".
'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import type { RoomState } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';
// TODO(lead): swap for `import { Reveal } from '@/components/reveal'` at merge (same props).
import { RevealPlaceholder as Reveal } from './RevealPlaceholder';
import { Leaderboard } from './Leaderboard';
import { myDelta, vibrate } from './logic';
import { ReactionBar } from './ReactionBar';
import { bigButton } from './parts';
import type { PlayerActions } from './useActions';

/** Seconds before the reveal ends when the phone flips to the leaderboard on its own. */
const AUTO_SCORES_AT = 4;

export function RevealScreen({
  state, secondsLeft, actions, onReact,
}: { state: RoomState; secondsLeft: number | null; actions: PlayerActions; onReact: (emoji: string) => void }) {
  const round = state.round!;
  const delta = myDelta(state);
  const [tab, setTab] = useState<'round' | 'scores'>('round');
  const [touched, setTouched] = useState(false);
  const [advancing, setAdvancing] = useState(false);
  const isLast = round.idx + 1 >= state.room.totalRounds;

  useEffect(() => {
    if (delta && delta > 0) vibrate([30, 60, 30]);
  }, [round.id, delta]);

  useEffect(() => {
    if (!touched && secondsLeft !== null && secondsLeft <= AUTO_SCORES_AT && secondsLeft > 0) setTab('scores');
  }, [secondsLeft, touched]);

  return (
    <>
      <div className="flex items-center justify-between gap-2">
        <div className="flex gap-1 rounded-xl bg-secondary p-1" role="tablist">
          {(['round', 'scores'] as const).map((t) => (
            <button
              key={t}
              type="button"
              role="tab"
              aria-selected={tab === t}
              data-testid={`tab-${t}`}
              onClick={() => {
                setTouched(true);
                setTab(t);
              }}
              className={cn('h-10 rounded-lg px-4 text-sm font-semibold', tab === t ? 'bg-pink text-primary-foreground' : 'text-muted-foreground')}
            >
              {t === 'round' ? 'Reveal' : 'Scores'}
            </button>
          ))}
        </div>
        <AnimatePresence>
          {delta !== null && (
            <motion.span
              key={round.id}
              initial={{ scale: 0, rotate: -15 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', stiffness: 500, damping: 15, delay: 0.4 }}
              className={cn(
                'rounded-full px-3 py-1 font-display text-xl font-bold tabular-nums',
                delta > 0 ? 'bg-mint text-black' : 'bg-secondary text-muted-foreground',
              )}
              data-testid="my-delta"
            >
              +{delta}
            </motion.span>
          )}
        </AnimatePresence>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto">
        {tab === 'round' ? <Reveal state={state} size="phone" /> : <Leaderboard state={state} showDeltas />}
      </div>

      {/* TODO(lead): wire sendReaction */}
      <ReactionBar onReact={onReact} />

      {state.me?.isHost && (
        <Button
          className={bigButton}
          data-testid="next-round"
          disabled={advancing}
          onClick={async () => {
            setAdvancing(true);
            await actions.advance(round.id, 'reveal', true);
            setAdvancing(false);
          }}
        >
          {isLast ? 'Final results 🏆' : 'Next ▶'}
        </Button>
      )}
    </>
  );
}
