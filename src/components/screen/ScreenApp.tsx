// S3. The big screen (/screen/CODE): spectator view of the room, laid out for 1920×1080 and laptops.
'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { useSearchParams } from 'next/navigation';
import type { RoomState } from '@/lib/contracts/types';
import { MODES } from '@/lib/contracts/modes';
import { useRoom } from '@/lib/realtime/useRoom';
import { Avatar, Countdown, Logo, playerColor } from '@/components/shared';
import { Leaderboard, Reveal, HostLine } from '@/components/reveal';
import { useConfetti, useStage } from '@/components/reveal/util';
import { cn } from '@/lib/utils';
import { FloatingReactions } from './FloatingReactions';

function joinUrl(code: string): string {
  const base = process.env.NEXT_PUBLIC_APP_URL || (typeof window !== 'undefined' ? window.location.origin : '');
  return `${base.replace(/\/$/, '')}/j/${code}?ref=qr`;
}

export function ScreenApp({ code }: { code: string }) {
  const mock = useSearchParams().get('mock');
  const { state, error, secondsLeft } = useRoom(code);
  const [tvMode, setTvMode] = useState(false);

  if (!state) {
    return (
      <main className="grid min-h-dvh place-items-center">
        <div className="text-center">
          <Logo className="text-6xl" />
          <p className="mt-6 text-2xl text-muted-foreground">{error ? `Can’t find room ${code}` : 'Connecting…'}</p>
        </div>
      </main>
    );
  }

  const roomCode = state.room.code;
  return (
    <main className="relative min-h-dvh overflow-hidden bg-background p-[3vw]" data-testid="screen">
      <FloatingReactions code={mock ? null : roomCode} />
      {error && <div className="fixed top-4 left-1/2 z-50 -translate-x-1/2 rounded-full bg-pink px-4 py-1 font-bold text-background">reconnecting…</div>}
      <AnimatePresence mode="wait">
        <motion.div key={`${state.room.status}:${state.round?.id ?? ''}:${state.round?.phase ?? ''}`}
          initial={{ opacity: 0, y: 30 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -30 }} transition={{ duration: 0.35 }}
          className="h-full">
          {state.room.status === 'lobby' && <Lobby state={state} />}
          {state.room.status === 'playing' && <Playing state={state} secondsLeft={secondsLeft} />}
          {state.room.status === 'ended' && <Ended state={state} />}
        </motion.div>
      </AnimatePresence>
      {state.room.status === 'playing' && !tvMode && (
        <div className="fixed right-[2vw] bottom-[2vw] z-30 flex items-center gap-3 rounded-2xl bg-surface p-3">
          <QRCodeSVG value={joinUrl(roomCode)} size={96} bgColor="#16161F" fgColor="#F5F5FA" />
          <div className="text-xl">Join:<div className="font-display text-3xl font-bold tracking-widest">{roomCode}</div></div>
        </div>
      )}
      <button type="button" onClick={() => setTvMode((t) => !t)}
        className="fixed bottom-2 left-2 z-30 text-sm text-muted-foreground/40 hover:text-muted-foreground">
        {tvMode ? 'show QR' : 'TV mode'}
      </button>
    </main>
  );
}

function Lobby({ state }: { state: RoomState }) {
  const url = joinUrl(state.room.code);
  return (
    <div className="grid min-h-[90dvh] grid-cols-[auto_1fr] items-center gap-[4vw]">
      <div className="flex flex-col items-center gap-6 rounded-3xl bg-surface p-8">
        <QRCodeSVG value={url} size={360} bgColor="#16161F" fgColor="#F5F5FA" level="M" />
        <p className="text-2xl text-muted-foreground">Scan to join · no app needed</p>
      </div>
      <div className="flex flex-col gap-8">
        <Logo className="text-5xl" />
        <div>
          <p className="text-3xl text-muted-foreground">Room code</p>
          <p className="font-display text-[10rem] leading-none font-black tracking-[0.15em] text-yellow" data-testid="screen-code">
            {state.room.code}
          </p>
          <p className="mt-2 text-2xl text-muted-foreground">{url.replace(/^https?:\/\//, '').replace(/\?.*$/, '')}</p>
        </div>
        <div className="flex flex-wrap gap-6">
          <AnimatePresence>
            {state.players.map((p, i) => (
              <motion.div key={p.id} initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }}
                transition={{ type: 'spring', stiffness: 400, damping: 15 }} className="flex flex-col items-center gap-2">
                <Avatar emoji={p.avatar} color={playerColor(i)} size="xl" />
                <span className="text-2xl font-semibold">{p.nickname}{p.isHost && ' 👑'}</span>
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
        <p className="text-2xl text-muted-foreground">
          {state.players.length < 3 ? `Need ${3 - state.players.length} more to start…` : 'Waiting for the host to start ▶'}
        </p>
      </div>
    </div>
  );
}

function Playing({ state, secondsLeft }: { state: RoomState; secondsLeft: number | null }) {
  const round = state.round;
  if (!round) return null;
  const mode = MODES[round.mode];
  const total = mode.timers[round.phase] ?? 20;
  const header = (
    <div className="mb-[2vw] flex items-center justify-between text-3xl text-muted-foreground">
      <span>{mode.emoji} {mode.name}</span>
      <span>Round {round.idx + 1} / {state.room.totalRounds}</span>
    </div>
  );

  if (round.phase === 'intro') {
    return (
      <div className="grid min-h-[90dvh] place-items-center text-center">
        <motion.div initial={{ scale: 0.4, rotate: -8 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 200, damping: 12 }}>
          <div className="text-[14rem] leading-none">{mode.emoji}</div>
          <h1 className="mt-6 text-9xl font-black">{mode.name}</h1>
          <p className="mt-4 text-4xl text-muted-foreground">{mode.tagline}</p>
          <p className="mt-8 text-3xl text-yellow">Round {round.idx + 1} of {state.room.totalRounds}</p>
        </motion.div>
      </div>
    );
  }

  if (round.phase === 'reveal') {
    return (
      <div>
        {header}
        <div className="grid grid-cols-[2fr_1fr] gap-[3vw]">
          <Reveal state={state} size="screen" />
          <div>
            <h2 className="mb-4 text-3xl font-bold">Leaderboard</h2>
            <Leaderboard players={state.players} deltas={round.results?.deltas} size="screen" limit={8} />
          </div>
        </div>
      </div>
    );
  }

  // answer / vote
  const subject = round.question.subjectId ? state.players.find((p) => p.id === round.question.subjectId) : undefined;
  const required = state.players.filter((p) => p.online || p.isBot);
  return (
    <div className="flex min-h-[90dvh] flex-col">
      {header}
      <div className="flex flex-1 flex-col items-center justify-center gap-10 text-center">
        {subject && (
          <div className="flex items-center gap-4 text-4xl">
            <Avatar emoji={subject.avatar} size="lg" /> <span><b className="text-pink">{subject.nickname}</b> is in the hot seat 🔥</span>
          </div>
        )}
        <h1 className="max-w-[80vw] text-7xl leading-tight font-bold">{round.question.text}</h1>
        <p className="text-4xl text-muted-foreground">
          {round.phase === 'answer'
            ? round.family === 'predict' ? 'Answer YES or NO, then guess how many said YES' : 'Write your answer on your phone ✍️'
            : round.family === 'pick_player' ? 'Vote for a friend on your phone 👉' : 'Vote for the best one on your phone 🗳️'}
        </p>
        {round.phase === 'vote' && round.ballot && round.family === 'write_vote' && (
          <div className="grid w-full max-w-6xl grid-cols-2 gap-4">
            {round.ballot.map((b, i) => (
              <motion.div key={b.id} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.1 }}
                className="rounded-2xl bg-surface p-6 text-left text-3xl font-semibold">{b.text}</motion.div>
            ))}
          </div>
        )}
        <Countdown seconds={secondsLeft} total={total} size={160} />
        <div className="flex flex-wrap justify-center gap-4">
          {required.map((p) => {
            const done = round.submittedIds.includes(p.id);
            const i = state.players.indexOf(p);
            return (
              <motion.div key={p.id} animate={done ? { scale: [1, 1.25, 1], opacity: 1 } : { opacity: 0.35 }} className="flex flex-col items-center gap-1">
                <Avatar emoji={p.avatar} color={done ? playerColor(i) : undefined} size="lg" />
                <span className="text-xl">{done ? '✅' : '…'}</span>
              </motion.div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function Ended({ state }: { state: RoomState }) {
  const final = state.final;
  const awards = final?.awards ?? [];
  const stage = useStage(awards.length + 2, 2500, `ended:${state.room.code}`);
  const winner = state.players.find((p) => p.id === final?.winnerId);
  const showChampion = stage >= awards.length;
  useConfetti(showChampion, `champ:${state.room.code}`, true);
  const visibleAwards = Math.min(stage, awards.length);

  return (
    <div className="flex min-h-[90dvh] flex-col items-center gap-8 text-center">
      <h1 className="text-6xl font-black">Group Wrapped 🎁</h1>
      <div className="grid w-full max-w-6xl grid-cols-3 gap-5">
        {awards.slice(0, visibleAwards).filter((a) => a.id !== 'champion').map((a) => {
          const p = state.players.find((x) => x.id === a.playerId);
          return (
            <motion.div key={a.id} initial={{ rotateY: 90, opacity: 0 }} animate={{ rotateY: 0, opacity: 1 }} transition={{ type: 'spring', stiffness: 200, damping: 18 }}
              className="flex flex-col items-center gap-2 rounded-3xl bg-surface p-6">
              <span className="text-6xl">{a.emoji}</span>
              <span className="text-3xl font-bold">{a.title}</span>
              <span className="text-2xl">{p?.avatar} {p?.nickname}</span>
              <span className="text-xl text-muted-foreground">{a.reason}</span>
            </motion.div>
          );
        })}
      </div>
      {showChampion && winner && (
        <motion.div initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 180, damping: 10 }}
          className="flex flex-col items-center gap-3">
          <span className="text-4xl text-yellow">🏆 Champion</span>
          <Avatar emoji={winner.avatar} size="xl" color="var(--yellow)" />
          <span className="text-8xl font-black">{winner.nickname}</span>
        </motion.div>
      )}
      {stage >= awards.length + 1 && final?.wrapLine && <HostLine line={final.wrapLine} size="screen" />}
      {state.room.rematchCode && (
        <p className={cn('text-4xl text-mint')}>Rematch room: <b className="tracking-widest">{state.room.rematchCode}</b></p>
      )}
    </div>
  );
}
