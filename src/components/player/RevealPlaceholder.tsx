// OWNER: S2. Stand-in for S3's `<Reveal state size />` from '@/components/reveal'.
// Same props, so the lead swaps the import in RevealScreen.tsx at merge with a one-line change.
'use client';
import { motion } from 'motion/react';
import { Avatar, playerColor } from '@/components/shared';
import type { PublicPlayer, RevealPayload, RoomState } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';

export interface RevealProps { state: RoomState; size: 'phone' | 'screen' }

type Lookup = (id: string) => { player: PublicPlayer; index: number } | null;

export function RevealPlaceholder({ state, size }: RevealProps) {
  const results = state.round?.results;
  if (!results) return null;
  const byId = new Map(state.players.map((player, index) => [player.id, { player, index }]));
  const find: Lookup = (id) => byId.get(id) ?? null;
  const big = size === 'screen';
  return (
    <div className={cn('flex flex-col gap-3', big && 'gap-6 text-2xl')} data-testid="reveal">
      {results.hostLine && (
        <motion.p
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          className="rounded-2xl bg-pink/15 p-3 text-sm font-semibold text-balance ring-1 ring-pink/30"
          data-testid="host-line"
        >
          🎙️ {results.hostLine}
        </motion.p>
      )}
      <Body reveal={results.reveal} find={find} meId={state.me?.id} subjectId={state.round?.question.subjectId} />
    </div>
  );
}

function Body({ reveal, find, meId, subjectId }: { reveal: RevealPayload; find: Lookup; meId?: string; subjectId?: string }) {
  switch (reveal.kind) {
    case 'write_vote': {
      const entries = [...reveal.entries].sort((a, b) => b.voterIds.length - a.voterIds.length);
      const top = entries[0]?.voterIds.length ?? 0;
      return (
        <ul className="flex flex-col gap-2">
          {entries.map((e, i) => {
            const author = find(e.authorId);
            const winner = top > 0 && e.voterIds.length === top && !e.removed;
            return (
              <motion.li
                key={e.id}
                initial={{ opacity: 0, x: -16 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.15 * i }}
                className={cn(
                  'rounded-2xl bg-surface p-3 ring-1 ring-border',
                  winner && 'ring-2 ring-yellow',
                  e.removed && 'opacity-50',
                  author?.player.id === meId && 'bg-pink/10',
                )}
                data-testid="reveal-entry"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className={cn('font-semibold text-balance', e.removed && 'italic')}>{e.text}</p>
                  <span className="shrink-0 font-display text-lg font-bold text-yellow tabular-nums">{e.voterIds.length}</span>
                </div>
                <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                  {e.isAI ? <span className="font-bold text-mint">🤖 The AI wrote this</span>
                    : e.isTruth ? <span className="font-bold text-mint">✅ The truth</span>
                      : author ? <span>by <b className="text-foreground">{author.player.avatar} {author.player.nickname}</b></span>
                        : null}
                  {e.seatPick && (
                    <span className="rounded-full bg-yellow px-2 py-0.5 font-bold text-black">
                      ⭐ {find(subjectId ?? '')?.player.nickname ?? "Seat"}&apos;s pick
                    </span>
                  )}
                  <VoterRow ids={e.voterIds} find={find} />
                </div>
              </motion.li>
            );
          })}
        </ul>
      );
    }
    case 'herd': {
      const clusters = [...reveal.clusters].sort((a, b) => b.memberIds.length - a.memberIds.length);
      const cow = reveal.cowTo ? find(reveal.cowTo) : null;
      return (
        <div className="flex flex-col gap-2">
          <p className="text-center font-display text-lg font-bold">
            {reveal.majorityLabel ? <>The herd says <span className="text-yellow">{reveal.majorityLabel}</span></> : 'No majority. Nobody scores 🤷'}
          </p>
          <ul className="flex flex-col gap-2">
            {clusters.map((c, i) => (
              <motion.li
                key={c.label}
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                transition={{ delay: 0.15 * i }}
                className={cn('rounded-2xl bg-surface p-3 ring-1 ring-border', c.label === reveal.majorityLabel && 'ring-2 ring-mint')}
                data-testid="reveal-entry"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold">{c.label}</span>
                  <span className="font-display text-lg font-bold tabular-nums">{c.memberIds.length}</span>
                </div>
                <div className="mt-1 flex items-center gap-2">
                  <VoterRow ids={c.memberIds} find={find} />
                  <span className="truncate text-xs text-muted-foreground">{c.answers.join(', ')}</span>
                </div>
              </motion.li>
            ))}
          </ul>
          {cow && (
            <motion.p
              initial={{ y: -40, opacity: 0 }}
              animate={{ y: 0, opacity: 1 }}
              transition={{ type: 'spring', delay: 0.6 }}
              className="rounded-2xl bg-pink/20 p-3 text-center font-bold text-pink"
              data-testid="cow"
            >
              🐄 Pink cow goes to {cow.player.nickname}!
            </motion.p>
          )}
        </div>
      );
    }
    case 'pick_player': {
      const tally = [...reveal.tally].sort((a, b) => b.voterIds.length - a.voterIds.length);
      const titles = reveal.titleTo.map((id) => find(id)?.player.nickname).filter(Boolean);
      return (
        <div className="flex flex-col gap-2">
          {titles.length > 0 && (
            <p className="text-center font-display text-xl font-bold text-yellow">👑 {titles.join(' & ')}</p>
          )}
          <ul className="flex flex-col gap-2">
            {tally.map((t, i) => {
              const p = find(t.playerId);
              if (!p) return null;
              return (
                <motion.li
                  key={t.playerId}
                  initial={{ opacity: 0, x: -16 }}
                  animate={{ opacity: 1, x: 0 }}
                  transition={{ delay: 0.15 * i }}
                  className={cn('flex items-center gap-3 rounded-2xl bg-surface p-3 ring-1 ring-border', reveal.titleTo.includes(t.playerId) && 'ring-2 ring-yellow')}
                  data-testid="reveal-entry"
                >
                  <Avatar emoji={p.player.avatar} color={playerColor(p.index)} size="md" />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">{p.player.nickname}</div>
                    <VoterRow ids={t.voterIds} find={find} />
                  </div>
                  <span className="font-display text-2xl font-bold tabular-nums">{t.voterIds.length}</span>
                </motion.li>
              );
            })}
          </ul>
        </div>
      );
    }
    case 'predict': {
      const gap = reveal.yesPct - reveal.avgGuess;
      return (
        <div className="flex flex-col gap-3">
          <div className="grid grid-cols-2 gap-2 text-center">
            <Stat label="Actually said YES" value={`${reveal.yesPct}%`} className="text-mint" />
            <Stat label="You all guessed" value={`${reveal.avgGuess}%`} className="text-yellow" />
          </div>
          <p className="text-center text-sm font-semibold" data-testid="perception-gap">
            {Math.abs(gap) <= 5 ? 'Perception gap: basically zero. Hive mind 🧠'
              : `Perception gap: ${Math.abs(gap)} points. You ${gap > 0 ? 'underestimated' : 'overestimated'} the group.`}
          </p>
          <ul className="flex flex-col gap-1">
            {[...reveal.perPlayer].sort((a, b) => b.points - a.points).map((r) => {
              const p = find(r.playerId);
              if (!p) return null;
              return (
                <li key={r.playerId} className={cn('flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-sm', r.playerId === meId && 'ring-1 ring-pink')} data-testid="reveal-entry">
                  <span>{p.player.avatar}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{p.player.nickname}</span>
                  <span className={cn('font-bold', r.choice === 'yes' ? 'text-mint' : 'text-pink')}>{r.choice.toUpperCase()}</span>
                  <span className="w-12 text-right text-muted-foreground tabular-nums">{r.guess}%</span>
                  <span className="w-12 text-right font-bold tabular-nums">+{r.points}</span>
                </li>
              );
            })}
          </ul>
        </div>
      );
    }
  }
}

function Stat({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className="rounded-2xl bg-surface p-3 ring-1 ring-border">
      <div className={cn('font-display text-4xl font-bold tabular-nums', className)}>{value}</div>
      <div className="text-xs text-muted-foreground">{label}</div>
    </div>
  );
}

function VoterRow({ ids, find }: { ids: string[]; find: Lookup }) {
  if (ids.length === 0) return null;
  return (
    <span className="flex -space-x-1">
      {ids.map((id) => {
        const v = find(id);
        return v ? <Avatar key={id} emoji={v.player.avatar} color={playerColor(v.index)} size="sm" className="size-6 text-sm" /> : null;
      })}
    </span>
  );
}
