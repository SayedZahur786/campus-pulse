// OWNER: S5 (landing)
'use client';
import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { toast } from 'sonner';
import { Logo } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { MODES, PRESETS } from '@/lib/contracts/modes';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LEN } from '@/lib/contracts/constants';
import type { PresetId, RoomSettings } from '@/lib/contracts/types';
import { api } from '@/lib/client/api';
import { track } from '@/lib/analytics';
import { cn } from '@/lib/utils';
import { ProfileForm, type Profile } from './j/_components/ProfileForm';

const PRESET_BLURBS: Record<PresetId, string> = {
  party_mix: 'A bit of everything. Start here.',
  hacker_house: 'Pitches, roasts and one sneaky AI.',
  trip: 'For bus rides, resorts and 2am terraces.',
  campus: 'Clean, quick, perfect for the hostel wing.',
};

function settingsFor(preset: PresetId): RoomSettings {
  const p = PRESETS[preset];
  // anchor=true asks for on-chain anchoring; the server only does it when ANCHOR_ENABLED=true.
  return { preset, playlist: p.playlist, rounds: 8, pack: p.pack, spice: p.spice, anchor: true };
}

function cleanCode(raw: string): string {
  return raw.toUpperCase().split('').filter((c) => ROOM_CODE_ALPHABET.includes(c)).join('').slice(0, ROOM_CODE_LEN);
}

export default function Home() {
  const router = useRouter();
  const [preset, setPreset] = useState<PresetId>('party_mix');
  const [startOpen, setStartOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [code, setCode] = useState('');
  const [screenCode, setScreenCode] = useState('');

  async function create(profile: Profile) {
    setBusy(true);
    try {
      const { code } = await api.createRoom({ settings: settingsFor(preset), host: profile });
      track('room_created', { preset });
      router.push(`/play/${code}`);
    } catch (e) {
      toast.error((e as Error).message || 'Could not create the room');
      setBusy(false);
    }
  }

  function join(e: React.FormEvent) {
    e.preventDefault();
    if (code.length !== ROOM_CODE_LEN) {
      toast.error(`Room codes are ${ROOM_CODE_LEN} characters`);
      return;
    }
    router.push(`/j/${code}`);
  }

  function openScreen(e: React.FormEvent) {
    e.preventDefault();
    if (screenCode.length !== ROOM_CODE_LEN) {
      toast.error('Enter the room code shown on a phone');
      return;
    }
    router.push(`/screen/${screenCode}`);
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-8 safe-px safe-pt safe-pb">
      <header className="pt-4">
        <Logo className="text-2xl" />
      </header>

      <section className="flex flex-col gap-3">
        <h1 className="text-4xl font-bold leading-tight">
          Party games for your group. <span className="text-pink">AI hosts.</span> Phones are controllers.
        </h1>
        <p className="text-muted-foreground">Join with a code in 10 seconds. No app, no signup. 18+ only.</p>
      </section>

      <section className="flex flex-col gap-3">
        <Button size="lg" className="h-14 text-lg font-bold" onClick={() => setStartOpen(true)} data-testid="start-room">
          🎉 Start a game
        </Button>
        <form onSubmit={join} className="flex gap-2">
          <Input
            value={code}
            onChange={(e) => setCode(cleanCode(e.target.value))}
            placeholder="ROOM CODE"
            autoCapitalize="characters"
            autoComplete="off"
            className="h-14 flex-1 text-center font-display text-2xl tracking-[0.3em] uppercase"
            aria-label="Room code"
            data-testid="join-code"
          />
          <Button type="submit" size="lg" variant="secondary" className="h-14 px-6 font-bold" data-testid="join-submit">
            Join
          </Button>
        </form>
      </section>

      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-semibold">Pick a vibe</h2>
        <div className="grid grid-cols-2 gap-3">
          {(Object.keys(PRESETS) as PresetId[]).map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => {
                setPreset(id);
                setStartOpen(true);
              }}
              className={cn('flex min-h-32 flex-col gap-1 rounded-2xl bg-surface p-3 text-left transition active:scale-[0.98]',
                preset === id && 'ring-2 ring-pink')}
              data-testid={`preset-${id}`}
            >
              <span className="text-xl">{PRESETS[id].playlist.slice(0, 4).map((m) => MODES[m].emoji).join('')}</span>
              <span className="font-display font-bold">{PRESETS[id].name}</span>
              <span className="text-xs text-muted-foreground">{PRESET_BLURBS[id]}</span>
            </button>
          ))}
        </div>
      </section>

      <section className="rounded-2xl bg-surface p-4">
        <h2 className="font-semibold">📺 Open the big screen</h2>
        <p className="mb-3 text-sm text-muted-foreground">On a laptop or TV: shows the QR, the question and the reveals.</p>
        <form onSubmit={openScreen} className="flex gap-2">
          <Input
            value={screenCode}
            onChange={(e) => setScreenCode(cleanCode(e.target.value))}
            placeholder="CODE"
            className="h-12 flex-1 text-center font-display text-xl tracking-[0.3em] uppercase"
            aria-label="Room code for big screen"
          />
          <Button type="submit" variant="secondary" className="h-12">Cast</Button>
        </form>
      </section>

      <footer className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pb-2 text-xs text-muted-foreground">
        <Link href="/privacy" className="underline">Privacy</Link>
        <Link href="/terms" className="underline">Terms</Link>
        <Link href="/me" className="underline">My data</Link>
        <span className="ml-auto">No money. No prizes. Just bragging rights.</span>
      </footer>

      <Dialog open={startOpen} onOpenChange={(o) => !busy && setStartOpen(o)}>
        <DialogContent className="max-h-[92dvh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Start a {PRESETS[preset].name} game</DialogTitle>
          </DialogHeader>
          <ProfileForm submitLabel="Create room" busy={busy} withFacts onSubmit={create} />
        </DialogContent>
      </Dialog>
    </main>
  );
}
