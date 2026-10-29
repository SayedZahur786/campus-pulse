// OWNER: S1. pick_player family (Most Likely): pure validation and scoring.
import { AppError } from '@/lib/contracts/api';
import { PTS_MOST_LIKELY_HIT } from '@/lib/contracts/constants';
import type { RevealPayload } from '@/lib/contracts/types';
import { addDelta, addStat, type ScoreResult, type StatsUpdates } from '../types';

export interface PlayerVote { userId: string; playerId: string }

export function validateVote(playerId: string, ctx: { userId: string; playerIds: string[] }): void {
  if (playerId === ctx.userId) throw new AppError('INVALID_INPUT', "You can't vote for yourself");
  if (!ctx.playerIds.includes(playerId)) throw new AppError('INVALID_INPUT', 'That player is not in the room');
}

/** Score a Most Likely round per §3.8. `playerIds` is in join order (used for stable tally order). */
export function score(votes: PlayerVote[], playerIds: string[]): ScoreResult {
  const deltas: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, 0]));
  const stats: StatsUpdates = {};
  const seen = new Set<string>();
  const valid = votes.filter((v) => {
    if (v.userId === v.playerId || !playerIds.includes(v.playerId) || seen.has(v.userId)) return false;
    seen.add(v.userId);
    return true;
  });
  const tallyMap = new Map<string, string[]>();
  for (const v of valid) tallyMap.set(v.playerId, [...(tallyMap.get(v.playerId) ?? []), v.userId]);
  const order = (id: string) => playerIds.indexOf(id);
  const tally = [...tallyMap.entries()]
    .map(([playerId, voterIds]) => ({ playerId, voterIds }))
    .sort((a, z) => z.voterIds.length - a.voterIds.length || order(a.playerId) - order(z.playerId));
  const top = tally[0]?.voterIds.length ?? 0;
  const titleTo = top > 0 ? tally.filter((t) => t.voterIds.length === top).map((t) => t.playerId) : [];
  for (const v of valid) if (titleTo.includes(v.playerId)) addDelta(deltas, v.userId, PTS_MOST_LIKELY_HIT);
  for (const id of titleTo) addStat(stats, id, 'titles', 1);
  const reveal: RevealPayload = { kind: 'pick_player', tally, titleTo };
  return { deltas, reveal, stats };
}
