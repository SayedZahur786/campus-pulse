// S5. Nickname + avatar + 18+ gate (+ optional fun facts). Shared by landing "Start a game" and /j/[code].
'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { AVATARS, FACT_PROMPTS, NICKNAME_MAX } from '@/lib/contracts/constants';
import { playerProfileSchema } from '@/lib/contracts/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

export interface Profile {
  nickname: string;
  avatar: string;
  facts?: Record<string, string>;
  isAdult: true;
}

const STORAGE_KEY = 'pulse:profile';

function loadSaved(): { nickname?: string; avatar?: string } {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY) ?? '{}') as { nickname?: string; avatar?: string };
  } catch {
    return {};
  }
}

function save(nickname: string, avatar: string) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ nickname, avatar }));
  } catch {
    /* private mode: fine */
  }
}

export function ProfileForm({
  submitLabel, busy, withFacts, onSubmit,
}: { submitLabel: string; busy?: boolean; withFacts?: boolean; onSubmit: (p: Profile) => void }) {
  const [nickname, setNickname] = useState('');
  const [avatar, setAvatar] = useState<string>(AVATARS[0]);
  const [adult, setAdult] = useState(false);
  const [showFacts, setShowFacts] = useState(false);
  const [facts, setFacts] = useState<Record<string, string>>({});
  const [error, setError] = useState<string>();

  useEffect(() => {
    const saved = loadSaved();
    if (saved.nickname) setNickname(saved.nickname);
    if (saved.avatar && (AVATARS as readonly string[]).includes(saved.avatar)) setAvatar(saved.avatar);
  }, []);

  function submit(e: React.FormEvent) {
    e.preventDefault();
    const cleanFacts = Object.fromEntries(Object.entries(facts).filter(([, v]) => v.trim()));
    const parsed = playerProfileSchema.safeParse({
      nickname, avatar, isAdult: adult, facts: Object.keys(cleanFacts).length ? cleanFacts : undefined,
    });
    if (!parsed.success) {
      const issue = parsed.error.issues[0];
      setError(issue.path[0] === 'isAdult' ? 'You need to be 18+ to play' : issue.path[0] === 'nickname' ? 'Pick a nickname (max 16)' : issue.message);
      return;
    }
    setError(undefined);
    save(parsed.data.nickname, parsed.data.avatar);
    onSubmit(parsed.data as Profile);
  }

  return (
    <form onSubmit={submit} className="flex flex-col gap-4" data-testid="profile-form">
      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-muted-foreground">Nickname</span>
        <Input
          value={nickname}
          onChange={(e) => setNickname(e.target.value.slice(0, NICKNAME_MAX))}
          placeholder="What do your friends call you?"
          autoComplete="nickname"
          maxLength={NICKNAME_MAX}
          className="h-12 text-lg"
          data-testid="nickname-input"
          autoFocus
        />
      </label>

      <div>
        <span className="text-sm text-muted-foreground">Avatar</span>
        <div className="mt-1.5 grid grid-cols-8 gap-1.5" role="radiogroup" aria-label="Avatar">
          {AVATARS.map((a) => (
            <button
              key={a}
              type="button"
              role="radio"
              aria-checked={avatar === a}
              onClick={() => setAvatar(a)}
              className={cn(
                'grid aspect-square place-items-center rounded-xl bg-surface text-2xl transition',
                avatar === a ? 'ring-2 ring-pink scale-105' : 'opacity-70 hover:opacity-100',
              )}
            >
              {a}
            </button>
          ))}
        </div>
      </div>

      {withFacts && (
        <div className="rounded-xl bg-surface p-3">
          <button type="button" className="text-sm font-medium text-yellow" onClick={() => setShowFacts((s) => !s)}>
            ✨ Make the AI funnier: answer 1-2 quick facts {showFacts ? '▴' : '▾'}
          </button>
          {showFacts && (
            <div className="mt-3 flex flex-col gap-2">
              {FACT_PROMPTS.map((q) => (
                <label key={q} className="flex flex-col gap-1">
                  <span className="text-xs text-muted-foreground">{q}</span>
                  <Input value={facts[q] ?? ''} maxLength={80} onChange={(e) => setFacts((f) => ({ ...f, [q]: e.target.value }))} />
                </label>
              ))}
              <p className="text-xs text-muted-foreground">Used only for jokes inside this room. Never shared.</p>
            </div>
          )}
        </div>
      )}

      <label className="flex min-h-12 items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={adult}
          onChange={(e) => setAdult(e.target.checked)}
          className="size-5 accent-[var(--pink)]"
          data-testid="adult-checkbox"
        />
        <span>
          I&apos;m 18 or older and agree to the{' '}
          <Link href="/privacy" className="underline" target="_blank">privacy policy</Link>.
        </span>
      </label>

      {error && <p className="text-sm text-destructive" role="alert">{error}</p>}

      <Button type="submit" size="lg" className="h-14 text-lg font-bold" disabled={busy} data-testid="profile-submit">
        {busy ? 'One sec…' : submitLabel}
      </Button>
    </form>
  );
}
