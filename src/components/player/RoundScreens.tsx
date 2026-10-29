// OWNER: S2. In-round phone screens: intro, answer (write / subject / predict), vote (ballot / pick), waiting, spectator.
'use client';
import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Avatar, Countdown, playerColor } from '@/components/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { MODES } from '@/lib/contracts/modes';
import type { BallotItem, RoomState, SubmitBody } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';
import { answerMaxLen, phaseTotal, vibrate, voteHint } from './logic';
import { QuestionCard, SubmittedRow, bigButton } from './parts';
import type { PlayerActions } from './useActions';

type Submit = (body: SubmitBody) => Promise<boolean>;

export function IntroScreen({ state, secondsLeft }: { state: RoomState; secondsLeft: number | null }) {
  const round = state.round!;
  const mode = MODES[round.mode];
  const subject = state.players.find((p) => p.id === round.question.subjectId);
  useEffect(() => vibrate(30), [round.id]);
  return (
    <motion.div
      className="flex flex-1 flex-col items-center justify-center gap-5 rounded-3xl bg-gradient-to-b from-pink/25 to-surface p-6 text-center ring-1 ring-pink/30"
      initial={{ scale: 0.85, opacity: 0 }}
      animate={{ scale: 1, opacity: 1 }}
      transition={{ type: 'spring', stiffness: 260, damping: 20 }}
    >
      <motion.div
        className="text-8xl"
        initial={{ rotate: -20, scale: 0.5 }}
        animate={{ rotate: 0, scale: 1 }}
        transition={{ type: 'spring', stiffness: 300, damping: 12, delay: 0.1 }}
      >
        {mode.emoji}
      </motion.div>
      <div>
        <div className="text-xs tracking-widest text-muted-foreground uppercase">
          Round {round.idx + 1} of {state.room.totalRounds}
        </div>
        <h1 className="mt-1 font-display text-4xl font-bold">{mode.name}</h1>
        <p className="mt-2 text-balance text-muted-foreground">{mode.tagline}</p>
      </div>
      {subject && (
        <p className="font-display text-lg font-bold text-yellow">
          {subject.avatar} {subject.id === state.me?.id ? "You're" : `${subject.nickname} is`} in the seat
        </p>
      )}
      <Countdown seconds={secondsLeft} total={phaseTotal(round.mode, 'intro')} size={64} />
    </motion.div>
  );
}

export function WriteAnswer({ state, submit }: { state: RoomState; submit: Submit }) {
  const round = state.round!;
  const max = answerMaxLen(round.mode);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const trimmed = text.trim();
  const placeholder = round.mode === 'herd' ? 'Think like the group…' : round.mode === 'bluff' ? 'Write a convincing fake…' : 'Type something funny…';

  const send = async () => {
    if (!trimmed || sending) return;
    setSending(true);
    const ok = await submit({ roundId: round.id, kind: 'answer', text: trimmed });
    setSending(false);
    if (ok) vibrate([20, 40, 20]);
  };

  return (
    <>
      <QuestionCard text={round.question.text} />
      <form
        className="flex flex-1 flex-col gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <div className="relative">
          <Textarea
            autoFocus
            value={text}
            maxLength={max}
            onChange={(e) => setText(e.target.value.replace(/\n/g, ' '))}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            enterKeyHint="send"
            placeholder={placeholder}
            className="min-h-28 resize-none rounded-2xl p-4 text-lg"
            data-testid="answer-input"
            aria-label="Your answer"
          />
          <span
            className={cn(
              'absolute right-3 bottom-2 text-xs tabular-nums text-muted-foreground',
              text.length >= max - 5 && 'text-pink',
            )}
            data-testid="char-count"
          >
            {text.length}/{max}
          </span>
        </div>
        <div className="flex-1" />
        <Button type="submit" className={bigButton} disabled={!trimmed || sending} data-testid="submit-answer">
          {sending ? 'Sending…' : 'Lock it in 🔒'}
        </Button>
      </form>
    </>
  );
}

export function SubjectWait({ state }: { state: RoomState }) {
  const round = state.round!;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center" data-testid="subject-wait">
      <motion.div className="text-8xl" animate={{ scale: [1, 1.12, 1] }} transition={{ repeat: Infinity, duration: 1.4 }}>
        🔥
      </motion.div>
      <div>
        <h2 className="font-display text-3xl font-bold">You&apos;re in the seat</h2>
        <p className="mt-2 text-muted-foreground">Everyone&apos;s writing about you…</p>
      </div>
      <QuestionCard text={round.question.text} className="w-full" />
      <SubmittedRow state={state} />
    </div>
  );
}

export function PredictAnswer({ state, submit }: { state: RoomState; submit: Submit }) {
  const round = state.round!;
  const [choice, setChoice] = useState<'yes' | 'no' | null>(null);
  const [guess, setGuess] = useState(50);
  const [sending, setSending] = useState(false);

  const send = async () => {
    if (!choice || sending) return;
    setSending(true);
    const ok = await submit({ roundId: round.id, kind: 'answer', choice, guess });
    setSending(false);
    if (ok) vibrate([20, 40, 20]);
  };

  return (
    <>
      <QuestionCard text={round.question.text} />
      <div className="grid grid-cols-2 gap-3">
        {(['yes', 'no'] as const).map((c) => (
          <motion.button
            key={c}
            type="button"
            whileTap={{ scale: 0.94 }}
            onClick={() => {
              vibrate(15);
              setChoice(c);
            }}
            aria-pressed={choice === c}
            data-testid={`${c}-btn`}
            className={cn(
              'h-24 rounded-3xl font-display text-3xl font-bold ring-2 transition',
              c === 'yes' ? 'ring-mint' : 'ring-pink',
              choice === c
                ? c === 'yes' ? 'bg-mint text-black' : 'bg-pink text-black'
                : 'bg-surface',
              choice !== null && choice !== c && 'opacity-40',
            )}
          >
            {c === 'yes' ? 'YES' : 'NO'}
          </motion.button>
        ))}
      </div>
      <motion.div
        className="flex flex-col gap-3 rounded-2xl bg-surface p-4 ring-1 ring-border"
        animate={{ opacity: choice ? 1 : 0.35 }}
        aria-disabled={!choice}
      >
        <label htmlFor="guess" className="text-center text-sm font-semibold">
          How many of the group said YES?
        </label>
        <div className="text-center font-display text-4xl font-bold text-yellow tabular-nums">{guess}%</div>
        <input
          id="guess"
          type="range"
          min={0}
          max={100}
          step={1}
          value={guess}
          disabled={!choice}
          onChange={(e) => setGuess(Number(e.target.value))}
          className="h-10 w-full cursor-pointer appearance-none bg-transparent accent-[var(--yellow)] disabled:cursor-not-allowed [&::-moz-range-thumb]:size-9 [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border-0 [&::-moz-range-thumb]:bg-yellow [&::-moz-range-track]:h-3 [&::-moz-range-track]:rounded-full [&::-moz-range-track]:bg-secondary [&::-webkit-slider-runnable-track]:h-3 [&::-webkit-slider-runnable-track]:rounded-full [&::-webkit-slider-runnable-track]:bg-secondary [&::-webkit-slider-thumb]:-mt-3 [&::-webkit-slider-thumb]:size-9 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:bg-yellow [&::-webkit-slider-thumb]:shadow-lg"
          data-testid="guess-slider"
        />
      </motion.div>
      <div className="flex-1" />
      <Button className={bigButton} disabled={!choice || sending} onClick={send} data-testid="submit-answer">
        {sending ? 'Sending…' : choice ? 'Lock it in 🔒' : 'Pick YES or NO first'}
      </Button>
    </>
  );
}

const LONG_PRESS_MS = 550;

export function BallotVote({ state, submit, actions }: { state: RoomState; submit: Submit; actions: PlayerActions }) {
  const round = state.round!;
  const me = state.me!;
  const [picked, setPicked] = useState<string | null>(null);
  const [reportItem, setReportItem] = useState<BallotItem | null>(null);
  const pressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressed = useRef(false);
  const ballot = round.ballot ?? [];

  const startPress = (item: BallotItem) => {
    longPressed.current = false;
    pressTimer.current = setTimeout(() => {
      longPressed.current = true;
      vibrate(40);
      setReportItem(item);
    }, LONG_PRESS_MS);
  };
  const endPress = () => {
    if (pressTimer.current) clearTimeout(pressTimer.current);
    pressTimer.current = null;
  };

  const vote = async (item: BallotItem) => {
    if (longPressed.current || picked) return;
    setPicked(item.id);
    vibrate(25);
    const ok = await submit({ roundId: round.id, kind: 'vote', ballotId: item.id });
    if (!ok) setPicked(null);
  };

  return (
    <>
      <div>
        <p className="text-sm font-semibold text-yellow">{voteHint(round.mode, me.isSubject)}</p>
        <p className="mt-1 font-display text-lg leading-snug font-bold">{round.question.text}</p>
      </div>
      <ul className="-mx-1 flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto px-1 pb-1" data-testid="ballot">
        {ballot.map((item, i) => {
          const own = item.id === me.ownBallotId;
          const chosen = picked === item.id;
          return (
            <motion.li
              key={item.id}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.05 }}
            >
              <motion.button
                type="button"
                disabled={own || (picked !== null && !chosen)}
                onClick={() => void vote(item)}
                onPointerDown={() => startPress(item)}
                onPointerUp={endPress}
                onPointerLeave={endPress}
                onContextMenu={(e) => e.preventDefault()}
                animate={chosen ? { scale: [1, 1.05, 1] } : {}}
                transition={{ duration: 0.3 }}
                data-testid="ballot-item"
                data-ballot-id={item.id}
                data-own={own || undefined}
                className={cn(
                  'flex min-h-14 w-full items-center justify-between gap-3 rounded-2xl bg-surface px-4 py-3 text-left text-base font-semibold ring-2 ring-border transition select-none',
                  own && 'opacity-40',
                  chosen && 'bg-pink/20 ring-pink',
                  picked !== null && !chosen && 'opacity-40',
                )}
              >
                <span className="text-balance">{item.text}</span>
                {own && <span className="shrink-0 rounded-full bg-secondary px-2 py-0.5 text-xs text-muted-foreground">yours</span>}
                {chosen && <span className="shrink-0 text-xl">✅</span>}
              </motion.button>
            </motion.li>
          );
        })}
      </ul>
      <p className="text-center text-xs text-muted-foreground">Long-press an answer to report it</p>

      <Dialog open={reportItem !== null} onOpenChange={(o) => !o && setReportItem(null)}>
        <DialogContent className="font-sans">
          <DialogHeader>
            <DialogTitle>Report this answer?</DialogTitle>
            <DialogDescription>&ldquo;{reportItem?.text}&rdquo;</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" className="h-12" onClick={() => setReportItem(null)}>Cancel</Button>
            <Button
              variant="destructive"
              className="h-12"
              data-testid="confirm-report"
              onClick={async () => {
                const item = reportItem;
                setReportItem(null);
                if (item && (await actions.report(round.id, item.id, 'player report'))) toast.success('Reported. Thanks for keeping it fun.');
              }}
            >
              Report
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function PickPlayerVote({ state, submit }: { state: RoomState; submit: Submit }) {
  const round = state.round!;
  const [picked, setPicked] = useState<string | null>(null);
  const others = state.players.map((p, index) => ({ p, index })).filter(({ p }) => p.id !== state.me?.id);

  const vote = async (playerId: string) => {
    if (picked) return;
    setPicked(playerId);
    vibrate(25);
    const ok = await submit({ roundId: round.id, kind: 'vote', playerId });
    if (!ok) setPicked(null);
  };

  return (
    <>
      <QuestionCard text={round.question.text} />
      <ul className="-mx-1 grid min-h-0 flex-1 auto-rows-min grid-cols-3 gap-3 overflow-y-auto p-1" data-testid="player-grid">
        {others.map(({ p, index }) => {
          const chosen = picked === p.id;
          return (
            <li key={p.id}>
              <motion.button
                type="button"
                whileTap={{ scale: 0.92 }}
                animate={chosen ? { scale: [1, 1.12, 1] } : {}}
                disabled={picked !== null && !chosen}
                onClick={() => void vote(p.id)}
                data-testid="vote-player"
                data-player-id={p.id}
                className={cn(
                  'flex w-full flex-col items-center gap-1 rounded-2xl bg-surface p-2 ring-2 ring-border transition',
                  chosen && 'bg-yellow/15 ring-yellow',
                  picked !== null && !chosen && 'opacity-40',
                )}
              >
                <Avatar emoji={p.avatar} color={playerColor(index)} size="lg" />
                <span className="max-w-full truncate text-sm font-semibold">{p.nickname}</span>
              </motion.button>
            </li>
          );
        })}
      </ul>
    </>
  );
}

export function WaitingScreen({ state }: { state: RoomState }) {
  const round = state.round!;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center" data-testid="waiting">
      <motion.div
        className="text-7xl"
        initial={{ scale: 0.3, rotate: -30 }}
        animate={{ scale: 1, rotate: 0 }}
        transition={{ type: 'spring', stiffness: 400, damping: 14 }}
      >
        ✅
      </motion.div>
      <div>
        <h2 className="font-display text-3xl font-bold">Locked in</h2>
        <p className="mt-2 text-muted-foreground">
          {round.phase === 'vote' ? 'Waiting for the other votes…' : 'Waiting for everyone else…'}
        </p>
      </div>
      <SubmittedRow state={state} />
    </div>
  );
}

export function SpectatorScreen({ state }: { state: RoomState }) {
  const round = state.round!;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 text-center" data-testid="spectator">
      <div className="text-7xl">👀</div>
      <div>
        <h2 className="font-display text-2xl font-bold">You&apos;re in from the next round</h2>
        <p className="mt-2 text-muted-foreground">Watching this one. Get your thumbs ready.</p>
      </div>
      <QuestionCard text={round.question.text} className="w-full" />
      <SubmittedRow state={state} />
    </div>
  );
}
