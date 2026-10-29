// LEAD (frozen after Phase 0). Minimal shared building blocks used by player, screen and reveal UIs.
'use client';
import { cn } from '@/lib/utils';
import type { PublicPlayer } from '@/lib/contracts/types';

const PLAYER_COLORS = ['var(--p1)', 'var(--p2)', 'var(--p3)', 'var(--p4)', 'var(--p5)', 'var(--p6)'];

/** Stable colour for a player: pass their index in `state.players` (join order). */
export function playerColor(index: number): string {
  return PLAYER_COLORS[((index % 6) + 6) % 6];
}

const SIZES = { sm: 'size-8 text-lg', md: 'size-12 text-2xl', lg: 'size-16 text-4xl', xl: 'size-28 text-7xl' } as const;

export function Avatar({
  emoji, color, size = 'md', dim, className,
}: { emoji: string; color?: string; size?: keyof typeof SIZES; dim?: boolean; className?: string }) {
  return (
    <span
      className={cn('inline-grid shrink-0 place-items-center rounded-full bg-surface ring-2', SIZES[size], dim && 'opacity-40', className)}
      style={{ ['--tw-ring-color' as string]: color ?? 'var(--border)' }}
      aria-hidden
    >
      <span className="leading-none">{emoji}</span>
    </span>
  );
}

export function PlayerChip({
  player, index, size = 'md', showScore, highlight, className,
}: {
  player: PublicPlayer; index: number; size?: keyof typeof SIZES; showScore?: boolean; highlight?: boolean; className?: string;
}) {
  return (
    <div className={cn('flex min-w-0 items-center gap-2', className)} data-testid="player-chip">
      <Avatar emoji={player.avatar} color={playerColor(index)} size={size} dim={!player.online} />
      <div className="min-w-0">
        <div className={cn('truncate font-semibold', highlight && 'text-yellow')}>
          {player.nickname}
          {player.isHost && <span className="ml-1" title="Host">👑</span>}
          {player.isBot && <span className="ml-1" title="Bot">🤖</span>}
          {player.hasCow && <span className="ml-1" title="Pink cow">🐄</span>}
        </div>
        {showScore && <div className="text-sm tabular-nums text-muted-foreground">{player.score} pts</div>}
      </div>
    </div>
  );
}

/** Countdown ring. `total` is the phase length in seconds; `seconds` the remaining (null hides it). */
export function Countdown({
  seconds, total, size = 56, className,
}: { seconds: number | null; total: number; size?: number; className?: string }) {
  if (seconds === null) return null;
  const r = size / 2 - 4;
  const c = 2 * Math.PI * r;
  const frac = total > 0 ? Math.max(0, Math.min(1, seconds / total)) : 0;
  const urgent = seconds <= 5;
  return (
    <div className={cn('relative inline-grid place-items-center', className)} style={{ width: size, height: size }} role="timer" aria-label={`${seconds} seconds left`}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--secondary)" strokeWidth={4} />
        <circle
          cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={4} strokeLinecap="round"
          stroke={urgent ? 'var(--pink)' : 'var(--yellow)'}
          strokeDasharray={c} strokeDashoffset={c * (1 - frac)}
          style={{ transition: 'stroke-dashoffset 250ms linear' }}
        />
      </svg>
      <span className={cn('absolute font-display font-bold tabular-nums', urgent && 'text-pink')} style={{ fontSize: size * 0.36 }}>
        {seconds}
      </span>
    </div>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn('font-display font-bold tracking-tight', className)}>
      Campus<span className="text-pink">Pulse</span>
      <span className="ml-1 inline-block animate-pulse text-pink">●</span>
    </span>
  );
}
