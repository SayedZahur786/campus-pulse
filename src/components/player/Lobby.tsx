// OWNER: S2. Lobby: room code, invite, player grid, host controls / guest waiting view.
'use client';
import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { QRCodeSVG } from 'qrcode.react';
import { toast } from 'sonner';
import { Avatar, Logo, playerColor } from '@/components/shared';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { MAX_PLAYERS, MIN_PLAYERS, ROUND_OPTIONS } from '@/lib/contracts/constants';
import { MODES, PRESETS } from '@/lib/contracts/modes';
import type { PresetId, PublicPlayer, RoomSettings, RoomState, Spice } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';
import { canStart, inviteText, whatsappLink } from './logic';
import { ReactionBar } from './ReactionBar';
import { Shell } from './parts';
import type { PlayerActions } from './useActions';

const SPICE_LABELS: Record<Spice, string> = { 0: 'Clean 😇', 1: 'Roast-y 🌶️', 2: 'Party 🌶️🌶️' };

function useOrigin(): string {
  const [origin, setOrigin] = useState(process.env.NEXT_PUBLIC_APP_URL ?? '');
  useEffect(() => setOrigin(window.location.origin), []);
  return origin;
}

export function Lobby({
  state, actions, onReact,
}: { state: RoomState; actions: PlayerActions; onReact: (emoji: string) => void }) {
  const code = state.room.code;
  const origin = useOrigin();
  const [showQr, setShowQr] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [kickTarget, setKickTarget] = useState<PublicPlayer | null>(null);
  const [busy, setBusy] = useState<'bot' | 'start' | null>(null);
  const isHost = !!state.me?.isHost;
  const host = state.players.find((p) => p.id === state.room.hostId);
  const settings = state.room.settings;
  const enough = canStart(state);
  const joinUrl = `${origin}/j/${code}`;

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(inviteText(code, origin));
      toast.success('Invite link copied');
    } catch {
      toast.error(`Couldn't copy. Share code ${code}`);
    }
  };

  return (
    <Shell testId="lobby">
      <header className="flex items-start justify-between">
        <div>
          <Logo className="text-base" />
          <div className="mt-2 text-xs tracking-widest text-muted-foreground uppercase">Room code</div>
          <div className="font-display text-5xl leading-none font-bold tracking-[0.15em] text-yellow" data-testid="room-code">
            {code}
          </div>
        </div>
        <div className="flex flex-col items-end gap-2 pt-1">
          <a
            href={whatsappLink(code, origin)}
            target="_blank"
            rel="noreferrer"
            className="inline-flex h-10 items-center rounded-full bg-[#25D366] px-4 text-sm font-bold text-black"
          >
            WhatsApp
          </a>
          <div className="flex gap-2">
            <Button variant="secondary" className="h-10 rounded-full px-3" onClick={copyLink}>Copy link</Button>
            <Button
              variant={showQr ? 'default' : 'secondary'}
              className="h-10 rounded-full px-3"
              onClick={() => setShowQr((v) => !v)}
              aria-pressed={showQr}
            >
              QR
            </Button>
          </div>
        </div>
      </header>

      <section className="min-h-0 flex-1 overflow-y-auto rounded-2xl bg-surface/60 p-3 ring-1 ring-border">
        {showQr ? (
          <div className="grid h-full place-items-center gap-2 text-center">
            <div className="rounded-xl bg-white p-3">
              <QRCodeSVG value={joinUrl} size={168} />
            </div>
            <p className="text-sm text-muted-foreground">Scan to join · {code}</p>
          </div>
        ) : (
          <>
            <div className="mb-2 flex items-center justify-between text-sm text-muted-foreground">
              <span>Players</span>
              <span className="tabular-nums">{state.players.length}/{MAX_PLAYERS}</span>
            </div>
            <ul className="grid grid-cols-3 gap-3">
              <AnimatePresence initial={false}>
                {state.players.map((p, i) => (
                  <motion.li
                    key={p.id}
                    layout
                    initial={{ scale: 0.4, opacity: 0, y: 12 }}
                    animate={{ scale: 1, opacity: 1, y: 0 }}
                    exit={{ scale: 0.4, opacity: 0 }}
                    transition={{ type: 'spring', stiffness: 380, damping: 22 }}
                  >
                    <button
                      type="button"
                      disabled={!isHost || p.isHost}
                      onClick={() => setKickTarget(p)}
                      className="flex w-full flex-col items-center gap-1 rounded-xl py-1 disabled:cursor-default"
                      data-testid="lobby-player"
                    >
                      <Avatar emoji={p.avatar} color={playerColor(i)} size="lg" dim={!p.online} />
                      <span className={cn('max-w-full truncate text-sm font-semibold', p.id === state.me?.id && 'text-yellow')}>
                        {p.nickname}
                        {p.isHost && ' 👑'}
                        {p.isBot && ' 🤖'}
                      </span>
                    </button>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          </>
        )}
      </section>

      {isHost ? (
        <div className="flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setSettingsOpen(true)}
            className="flex min-h-12 items-center justify-between rounded-2xl bg-surface px-4 text-left ring-1 ring-border"
            data-testid="open-settings"
          >
            <span className="text-sm">
              <span className="font-bold">{PRESETS[settings.preset].name}</span>
              <span className="text-muted-foreground"> · {settings.rounds} rounds · {SPICE_LABELS[settings.spice]}</span>
            </span>
            <span className="text-muted-foreground">⚙️</span>
          </button>
          <div className="flex gap-2">
            <Button
              variant="secondary"
              className="h-14 flex-1 rounded-2xl text-base font-bold"
              data-testid="add-bot"
              disabled={busy !== null || state.players.length >= MAX_PLAYERS}
              onClick={async () => {
                setBusy('bot');
                await actions.addBot();
                setBusy(null);
              }}
            >
              🤖 Add Chai Bot
            </Button>
            <Button
              className="h-14 flex-[1.4] rounded-2xl text-lg font-bold"
              data-testid="start-game"
              disabled={!enough || busy !== null}
              onClick={async () => {
                setBusy('start');
                await actions.start();
                setBusy(null);
              }}
            >
              {busy === 'start' ? 'Starting…' : 'Start ▶'}
            </Button>
          </div>
          {!enough && (
            <p className="text-center text-xs text-muted-foreground">Need {MIN_PLAYERS}+ players. Add a Chai Bot to fill in.</p>
          )}
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 text-center" data-testid="lobby-waiting">
          <p className="font-display text-lg font-bold">
            Waiting for {host?.nickname ?? 'the host'} to start
            <span className="inline-block animate-pulse">…</span>
          </p>
          <p className="text-xs text-muted-foreground">
            {PRESETS[settings.preset].name} · {settings.rounds} rounds · {SPICE_LABELS[settings.spice]}
          </p>
          {/* TODO(lead): wire sendReaction */}
          <ReactionBar onReact={onReact} />
        </div>
      )}

      {isHost && (
        <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} settings={settings} actions={actions} />
      )}

      <Dialog open={kickTarget !== null} onOpenChange={(o) => !o && setKickTarget(null)}>
        <DialogContent className="font-sans">
          <DialogHeader>
            <DialogTitle>Kick {kickTarget?.nickname}?</DialogTitle>
            <DialogDescription>They&apos;ll be removed from this room.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" className="h-12" onClick={() => setKickTarget(null)}>Cancel</Button>
            <Button
              variant="destructive"
              className="h-12"
              data-testid="confirm-kick"
              onClick={async () => {
                const target = kickTarget;
                setKickTarget(null);
                if (target && (await actions.kick(target.id))) toast.success(`${target.nickname} was kicked`);
              }}
            >
              Kick
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Shell>
  );
}

function SettingsDialog({
  open, onOpenChange, settings, actions,
}: { open: boolean; onOpenChange: (o: boolean) => void; settings: RoomSettings; actions: PlayerActions }) {
  // Optimistic draft: shows the change immediately; cleared once the server echoes it (or on failure).
  const [draft, setDraft] = useState<RoomSettings | null>(null);
  const [vibe, setVibe] = useState(settings.vibe ?? '');
  const [generating, setGenerating] = useState(false);
  const [packCount, setPackCount] = useState<number | null>(null);
  const shown = draft ?? settings;

  useEffect(() => {
    if (!actions.mock) setDraft(null);
  }, [settings, actions.mock]);

  const save = async (next: RoomSettings) => {
    setDraft(next);
    const ok = await actions.settings(next);
    if (!ok) setDraft(null);
  };

  const pickPreset = (id: PresetId) => {
    const p = PRESETS[id];
    void save({ ...shown, preset: id, playlist: p.playlist, pack: p.pack, spice: p.spice });
  };

  const generate = async () => {
    const v = vibe.trim();
    if (v.length < 3) {
      toast.error('Tell the AI a bit more about your group');
      return;
    }
    setGenerating(true);
    const count = await actions.pack(v);
    setGenerating(false);
    if (count !== null) {
      setPackCount(count);
      toast.success(count > 0 ? `✨ ${count} custom questions ready` : 'AI was busy, using the classic pack');
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto font-sans">
        <DialogHeader>
          <DialogTitle>Game settings</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Preset">
          {(Object.keys(PRESETS) as PresetId[]).map((id) => {
            const p = PRESETS[id];
            const active = shown.preset === id;
            return (
              <button
                key={id}
                type="button"
                role="radio"
                aria-checked={active}
                data-testid={`preset-${id}`}
                onClick={() => pickPreset(id)}
                className={cn(
                  'flex min-h-16 flex-col items-start gap-1 rounded-xl bg-secondary p-3 text-left ring-2 ring-transparent transition',
                  active && 'ring-pink',
                )}
              >
                <span className="font-bold">{p.name}</span>
                <span className="text-sm">{p.playlist.map((m) => MODES[m].emoji).join(' ')}</span>
              </button>
            );
          })}
        </div>

        <Segmented
          label="Rounds"
          value={shown.rounds}
          options={ROUND_OPTIONS.map((r) => ({ value: r, label: String(r) }))}
          onChange={(rounds) => void save({ ...shown, rounds })}
          testId="rounds"
        />
        <div className="flex flex-col gap-2">
          <Segmented
            label="Spice"
            value={shown.spice}
            options={([0, 1, 2] as const).map((s) => ({ value: s, label: SPICE_LABELS[s] }))}
            onChange={(spice) => void save({ ...shown, spice })}
            testId="spice"
          />
          {shown.spice === 2 && (
            <p className="rounded-lg bg-pink/10 p-2 text-xs text-pink">Everyone&apos;s 18+, keep it fun not explicit.</p>
          )}
        </div>

        <div className="flex flex-col gap-2">
          <label htmlFor="vibe" className="text-sm font-bold">Describe your group</label>
          <Textarea
            id="vibe"
            value={vibe}
            maxLength={200}
            onChange={(e) => setVibe(e.target.value)}
            placeholder="6 SST juniors on a Goa trip, cricket + hackathons"
            className="min-h-20 text-base"
            data-testid="vibe-input"
          />
          <Button className="h-12 rounded-xl font-bold" onClick={generate} disabled={generating} data-testid="generate-pack">
            {generating ? 'Cooking questions…' : '✨ AI, make our questions'}
          </Button>
          {packCount !== null && packCount > 0 && (
            <p className="text-center text-sm text-mint">✨ {packCount} questions made for your group</p>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Segmented<T extends number>({
  label, value, options, onChange, testId,
}: { label: string; value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; testId: string }) {
  return (
    <div className="flex flex-col gap-2">
      <span className="text-sm font-bold">{label}</span>
      <div className="flex gap-1 rounded-xl bg-secondary p-1" role="radiogroup" aria-label={label}>
        {options.map((o) => (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={o.value === value}
            data-testid={`${testId}-${o.value}`}
            onClick={() => onChange(o.value)}
            className={cn(
              'h-12 flex-1 rounded-lg text-sm font-semibold transition',
              o.value === value ? 'bg-pink text-primary-foreground' : 'text-muted-foreground',
            )}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
