// S5. Join a room: check it exists, collect profile + 18+, POST /join, go to /play/CODE.
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Logo } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { api, ApiCallError } from '@/lib/client/api';
import { ensureSession } from '@/lib/client/session';
import { joinRef, track } from '@/lib/analytics';
import type { RoomState } from '@/lib/contracts/types';
import { ProfileForm, type Profile } from '../_components/ProfileForm';

type Gate = 'checking' | 'ready' | 'not_found' | 'ended' | 'error';

const MESSAGES: Record<string, string> = {
  ROOM_NOT_FOUND: 'That room doesn’t exist. Check the code?',
  ROOM_FULL: 'This room is full (12 max). Ask the host for a rematch room.',
  NOT_ADULT: 'You need to be 18+ to play.',
};

export function JoinClient({ code }: { code: string }) {
  const router = useRouter();
  const [gate, setGate] = useState<Gate>('checking');
  const [room, setRoom] = useState<RoomState | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        // Sign in first so a returning player (already in the room) skips the form.
        await ensureSession();
        const s = await api.state(code);
        if (cancelled) return;
        setRoom(s);
        if (s.room.status === 'ended') return setGate('ended');
        if (s.me && !s.me.isSpectator) return router.replace(`/play/${code}`);
        setGate('ready');
      } catch (e) {
        if (cancelled) return;
        setGate(e instanceof ApiCallError && e.code === 'ROOM_NOT_FOUND' ? 'not_found' : 'error');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [code, router]);

  async function join(profile: Profile) {
    setBusy(true);
    setError(undefined);
    try {
      await api.join(code, profile);
      track('player_joined', { ref: joinRef(new URLSearchParams(window.location.search)) });
      router.push(`/play/${code}`);
    } catch (e) {
      setError(e instanceof ApiCallError ? (MESSAGES[e.code] ?? e.message) : 'Could not join, try again');
      setBusy(false);
    }
  }

  const host = room?.players.find((p) => p.isHost);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 safe-px safe-pt safe-pb">
      <header className="flex items-center justify-between pt-4">
        <Link href="/"><Logo className="text-xl" /></Link>
        <span className="rounded-full bg-surface px-3 py-1 font-display text-lg tracking-[0.25em]">{code}</span>
      </header>

      {gate === 'checking' && <p className="mt-20 text-center text-muted-foreground">Finding the room…</p>}

      {gate === 'not_found' && (
        <Notice emoji="🤔" title="Room not found" body={MESSAGES.ROOM_NOT_FOUND} />
      )}
      {gate === 'ended' && (
        <Notice
          emoji="🏁"
          title="This game has ended"
          body={room?.room.rematchCode ? 'The group started a rematch.' : 'Ask the host to start a new room.'}
          action={room?.room.rematchCode ? { label: 'Join the rematch', href: `/j/${room.room.rematchCode}` } : undefined}
        />
      )}
      {gate === 'error' && <Notice emoji="📡" title="Can’t reach the game" body="Check your connection and refresh." />}

      {gate === 'ready' && (
        <>
          <section>
            <h1 className="text-3xl font-bold">You’re invited 🎉</h1>
            <p className="text-muted-foreground">
              {host ? `${host.nickname}’s room` : 'A Campus Pulse room'} · {room?.players.length ?? 0} playing
              {room?.room.status === 'playing' && ' · game in progress, you’ll join next round'}
            </p>
          </section>
          <ProfileForm submitLabel="Let’s go" busy={busy} withFacts onSubmit={join} />
          {error && <p className="text-center text-destructive" role="alert">{error}</p>}
        </>
      )}
    </main>
  );
}

function Notice({ emoji, title, body, action }: { emoji: string; title: string; body: string; action?: { label: string; href: string } }) {
  return (
    <div className="mt-16 flex flex-col items-center gap-3 text-center">
      <span className="text-6xl">{emoji}</span>
      <h1 className="text-2xl font-bold">{title}</h1>
      <p className="text-muted-foreground">{body}</p>
      {action ? (
        <Button asChild size="lg" className="mt-2"><Link href={action.href}>{action.label}</Link></Button>
      ) : (
        <Button asChild variant="secondary" className="mt-2"><Link href="/">Back home</Link></Button>
      )}
    </div>
  );
}
