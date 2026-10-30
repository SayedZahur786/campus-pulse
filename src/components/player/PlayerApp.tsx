// OWNER: S2. The phone controller: picks the screen for the current room state and wires actions.
'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { AnimatePresence, motion } from 'motion/react';
import { Button } from '@/components/ui/button';
import { Logo } from '@/components/shared';
import type { RoomState, SubmitBody } from '@/lib/contracts/types';
import { getExtraFixture } from '@/lib/mock/extra-s2';
import { useRoom } from '@/lib/realtime/useRoom';
import { sendReaction } from '@/components/reveal/reactions';
import { EndedScreen } from './EndedScreen';
import { Lobby } from './Lobby';
import { phaseKey, pickScreen, safeSeconds, shouldAutoAdvance, type Screen } from './logic';
import { RevealScreen } from './RevealScreen';
import {
  BallotVote, IntroScreen, PickPlayerVote, PredictAnswer, SpectatorScreen, SubjectWait, WaitingScreen, WriteAnswer,
} from './RoundScreens';
import { RoundHeader, Shell, bigButton } from './parts';
import { usePlayerActions, type PlayerActions } from './useActions';

export function PlayerApp({ code }: { code: string }) {
  const mockKey = useSearchParams().get('mock');
  const room = useRoom(code);
  // useRoom only knows the lead fixtures; S2's extra fixtures are resolved here.
  const extra = mockKey ? getExtraFixture(mockKey) : null;
  const state = extra ?? room.state;
  const error = extra ? undefined : room.error;
  const secondsLeft = extra ? null : safeSeconds(room.secondsLeft);
  const mock = mockKey !== null;
  const actions = usePlayerActions(code, mock, room.refresh);

  const [localSubmitted, setLocalSubmitted] = useState<ReadonlySet<string>>(() => new Set());
  const advanceAttempts = useRef(new Map<string, number>());

  // Timer hit zero: any client in the room asks the server to advance (idempotent server-side).
  useEffect(() => {
    if (mock || !state?.round || state.room.status !== 'playing') return;
    const { id, phase } = state.round;
    if (phase === 'done') return;
    const key = phaseKey(id, phase);
    const now = Date.now();
    if (!shouldAutoAdvance({ secondsLeft, key, attempts: advanceAttempts.current, now, inRoom: state.me !== null })) return;
    advanceAttempts.current.set(key, now);
    void actions.advance(id, phase);
  }, [mock, state, secondsLeft, actions]);

  const submit = useCallback(
    async (body: SubmitBody) => {
      const ok = await actions.submit(body);
      if (ok) setLocalSubmitted((prev) => new Set(prev).add(phaseKey(body.roundId, body.kind === 'vote' ? 'vote' : 'answer')));
      return ok;
    },
    [actions],
  );

  const onReact = useCallback(
    (emoji: string) => {
      if (!mock) void sendReaction(code, emoji);
    },
    [code, mock],
  );

  return (
    <main className="relative h-dvh overflow-hidden font-sans" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      {error && state && (
        <div
          className="pointer-events-none absolute top-[max(0.5rem,env(safe-area-inset-top))] left-1/2 z-50 -translate-x-1/2 rounded-full bg-yellow px-3 py-1 text-xs font-bold text-black shadow-lg"
          role="status"
          data-testid="reconnecting"
        >
          reconnecting…
        </div>
      )}
      {!state ? (
        <StatusScreen code={code} error={error} onRetry={room.refresh} mockKey={mockKey} />
      ) : (
        <Screens state={state} secondsLeft={secondsLeft} actions={actions} submit={submit} onReact={onReact} localSubmitted={localSubmitted} />
      )}
    </main>
  );
}

function Screens({
  state, secondsLeft, actions, submit, onReact, localSubmitted,
}: {
  state: RoomState; secondsLeft: number | null; actions: PlayerActions;
  submit: (b: SubmitBody) => Promise<boolean>; onReact: (emoji: string) => void; localSubmitted: ReadonlySet<string>;
}) {
  const screen = pickScreen(state, localSubmitted);
  const round = state.round;
  const transitionKey = round && state.room.status === 'playing' ? `${round.id}:${round.phase}:${screen}` : `${state.room.status}:${screen}`;
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={transitionKey}
        className="h-full"
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        exit={{ opacity: 0, x: -24 }}
        transition={{ duration: 0.2 }}
      >
        <ScreenBody screen={screen} state={state} secondsLeft={secondsLeft} actions={actions} submit={submit} onReact={onReact} />
      </motion.div>
    </AnimatePresence>
  );
}

function ScreenBody({
  screen, state, secondsLeft, actions, submit, onReact,
}: {
  screen: Screen; state: RoomState; secondsLeft: number | null; actions: PlayerActions;
  submit: (b: SubmitBody) => Promise<boolean>; onReact: (emoji: string) => void;
}) {
  switch (screen) {
    case 'lobby':
      return <Lobby state={state} actions={actions} onReact={onReact} />;
    case 'ended':
      return <EndedScreen state={state} actions={actions} />;
    case 'not_in_room':
      return <NotInRoom state={state} />;
    case 'starting':
      return (
        <Shell testId="starting" className="items-center justify-center text-center">
          <div className="animate-bounce text-6xl">🎲</div>
          <p className="font-display text-xl font-bold">Next round loading…</p>
        </Shell>
      );
    default: {
      const phase = state.round!.phase;
      return (
        <Shell testId={`phase-${phase}`}>
          <RoundHeader state={state} secondsLeft={secondsLeft} />
          {screen === 'intro' && <IntroScreen state={state} secondsLeft={secondsLeft} />}
          {screen === 'write' && <WriteAnswer key={state.round!.id} state={state} submit={submit} />}
          {screen === 'predict' && <PredictAnswer key={state.round!.id} state={state} submit={submit} />}
          {screen === 'subject' && <SubjectWait state={state} />}
          {screen === 'ballot' && <BallotVote key={state.round!.id} state={state} submit={submit} actions={actions} />}
          {screen === 'pick' && <PickPlayerVote key={state.round!.id} state={state} submit={submit} />}
          {screen === 'waiting' && <WaitingScreen state={state} />}
          {screen === 'spectator' && <SpectatorScreen state={state} />}
          {screen === 'reveal' && <RevealScreen state={state} secondsLeft={secondsLeft} actions={actions} onReact={onReact} />}
        </Shell>
      );
    }
  }
}

function NotInRoom({ state }: { state: RoomState }) {
  const code = state.room.code;
  return (
    <Shell testId="not-in-room" className="items-center justify-center text-center">
      <Logo className="text-xl" />
      <div className="text-6xl">🚪</div>
      <h1 className="font-display text-2xl font-bold">You&apos;re not in room {code}</h1>
      <p className="text-muted-foreground">
        {state.room.status === 'lobby' ? 'Join now, the game hasn’t started yet.' : 'Join and you’ll play from the next round.'}
      </p>
      <Button asChild className={bigButton}>
        <Link href={`/j/${code}`} data-testid="join-room">Join {code} ▶</Link>
      </Button>
    </Shell>
  );
}

function StatusScreen({
  code, error, onRetry, mockKey,
}: { code: string; error?: string; onRetry: () => Promise<void>; mockKey: string | null }) {
  if (!error) {
    return (
      <Shell testId="loading" className="items-center justify-center">
        <Logo className="animate-pulse text-2xl" />
        <p className="text-sm text-muted-foreground">Joining {code}…</p>
      </Shell>
    );
  }
  return (
    <Shell testId="load-error" className="items-center justify-center text-center">
      <div className="text-6xl">📡</div>
      <h1 className="font-display text-2xl font-bold">Can&apos;t reach room {code}</h1>
      <p className="text-sm text-muted-foreground">{error}</p>
      {mockKey ? (
        <p className="text-xs text-muted-foreground">Check the fixture key in src/lib/mock/fixtures.ts or extra-s2.ts.</p>
      ) : (
        <Button className={bigButton} onClick={() => void onRetry()}>Try again</Button>
      )}
      <Link href="/" className="text-sm text-muted-foreground underline">Back home</Link>
    </Shell>
  );
}
