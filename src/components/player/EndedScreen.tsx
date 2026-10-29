// OWNER: S2. End of game: my rank, AI wrap line, swipeable awards, share, rematch.
'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { motion } from 'motion/react';
import { toast } from 'sonner';
import { Avatar, playerColor } from '@/components/shared';
import { Button } from '@/components/ui/button';
import type { RoomState } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';
import { Leaderboard } from './Leaderboard';
import { rankOf, standings } from './logic';
import { Shell, bigButton } from './parts';
import type { PlayerActions } from './useActions';

export function EndedScreen({ state, actions }: { state: RoomState; actions: PlayerActions }) {
  const router = useRouter();
  const code = state.room.code;
  const me = state.me;
  const rank = rankOf(state);
  const myRow = standings(state).find((r) => r.player.id === me?.id);
  const winner = state.players.find((p) => p.id === state.final?.winnerId);
  const awards = state.final?.awards ?? [];
  const rematchCode = state.room.rematchCode;
  const [rematching, setRematching] = useState(false);
  const [slide, setSlide] = useState(0);
  const carousel = useRef<HTMLDivElement>(null);
  const byId = new Map(state.players.map((p, i) => [p.id, { p, i }]));

  useEffect(() => {
    let cancelled = false;
    void import('canvas-confetti')
      .then(({ default: confetti }) => {
        if (!cancelled) confetti({ particleCount: 120, spread: 80, origin: { y: 0.3 }, colors: ['#FF3D7F', '#FFD23F', '#3DFFB5'] });
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const share = async () => {
    const origin = window.location.origin;
    const url = `${origin}/api/og/result?code=${encodeURIComponent(code)}${me ? `&player=${encodeURIComponent(me.id)}` : ''}`;
    const text = rank ? `I finished #${rank} on Campus Pulse 🎉` : 'We just played Campus Pulse 🎉';
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Campus Pulse', text, url });
        return;
      } catch (e) {
        if ((e as Error).name === 'AbortError') return;
      }
    }
    window.open(`https://wa.me/?text=${encodeURIComponent(`${text} ${url}`)}`, '_blank', 'noopener');
  };

  const rematch = async () => {
    setRematching(true);
    const next = await actions.rematch();
    setRematching(false);
    if (!next) return;
    if (actions.mock) {
      toast.success(`Mock: rematch room ${next}`);
      router.push(`/play/${next}?mock=lobby_host`);
    } else {
      router.push(`/play/${next}`);
    }
  };

  return (
    <Shell testId="ended">
      <header className="text-center">
        <div className="text-xs tracking-widest text-muted-foreground uppercase">Game over</div>
        {winner && (
          <h1 className="font-display text-3xl font-bold">
            🏆 {winner.id === me?.id ? 'You win!' : `${winner.nickname} wins`}
          </h1>
        )}
        {rank !== null && myRow && (
          <motion.p
            initial={{ scale: 0.6, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="mt-1 font-display text-lg font-bold text-yellow"
            data-testid="my-rank"
          >
            You finished #{rank} · {myRow.score} pts
          </motion.p>
        )}
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
        {state.final?.wrapLine && (
          <p className="rounded-2xl bg-pink/15 p-3 text-center text-sm font-semibold text-balance ring-1 ring-pink/30" data-testid="wrap-line">
            🎙️ {state.final.wrapLine}
          </p>
        )}

        {awards.length > 0 && (
          <div>
            <div
              ref={carousel}
              className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none]"
              onScroll={(e) => {
                const el = e.currentTarget;
                const w = el.firstElementChild?.clientWidth ?? el.clientWidth;
                setSlide(Math.round(el.scrollLeft / (w + 12)));
              }}
              data-testid="awards"
            >
              {awards.map((a) => {
                const who = byId.get(a.playerId);
                return (
                  <div
                    key={a.id}
                    className={cn(
                      'flex w-[78%] shrink-0 snap-center flex-col items-center gap-2 rounded-3xl bg-surface p-4 text-center ring-1 ring-border',
                      a.playerId === me?.id && 'ring-2 ring-yellow',
                    )}
                    data-testid="award-card"
                  >
                    <span className="text-5xl">{a.emoji}</span>
                    <span className="font-display text-lg font-bold">{a.title}</span>
                    {who && (
                      <span className="flex items-center gap-2 font-semibold">
                        <Avatar emoji={who.p.avatar} color={playerColor(who.i)} size="sm" /> {who.p.nickname}
                      </span>
                    )}
                    <span className="text-xs text-muted-foreground">{a.reason}</span>
                  </div>
                );
              })}
            </div>
            <div className="flex justify-center gap-1.5" aria-hidden>
              {awards.map((a, i) => (
                <span key={a.id} className={cn('size-1.5 rounded-full bg-secondary', i === slide && 'bg-pink')} />
              ))}
            </div>
          </div>
        )}

        <Leaderboard state={state} />
      </div>

      <div className="flex flex-col gap-2">
        <Button variant="secondary" className={bigButton} onClick={share} data-testid="share">
          📤 Share my result
        </Button>
        {rematchCode ? (
          <Button asChild className={bigButton}>
            <Link href={me?.isHost ? `/play/${rematchCode}` : `/j/${rematchCode}`} data-testid="join-rematch">
              {me?.isHost ? 'Go to rematch ▶' : 'Join rematch ▶'}
            </Link>
          </Button>
        ) : me?.isHost ? (
          <Button className={bigButton} onClick={rematch} disabled={rematching} data-testid="rematch">
            {rematching ? 'Setting up…' : 'Rematch 🔁'}
          </Button>
        ) : (
          <p className="py-2 text-center text-sm text-muted-foreground">Waiting for the host to start a rematch…</p>
        )}
      </div>
    </Shell>
  );
}
