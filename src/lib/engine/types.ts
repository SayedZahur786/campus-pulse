// OWNER: S1. Engine-internal types (not part of the frozen client contract).
import type { RevealPayload } from '@/lib/contracts/types';

/** Award counters stored in room_players.stats (all optional, default 0). */
export interface PlayerStats {
  herdHits?: number;     // 🐑 Most in Sync
  guessErr?: number;     // 🔮 Mind Reader: sum of |guess - yesPct|
  guessN?: number;       //    number of Mind Reader guesses
  cows?: number;         // 🩷 Chaos Agent
  wvVotes?: number;      // 😂 Crowd Favourite (hot_seat + pitch_battle votes received)
  turingWrong?: number;  // 🤖 Certified Bot
  titles?: number;       // 👑 Main Character
}

export type StatKey = keyof PlayerStats;
export type StatsUpdates = Record<string, PlayerStats>;

export interface ScoreResult {
  deltas: Record<string, number>;
  reveal: RevealPayload;
  stats: StatsUpdates;
  /** herd only: new pink cow holder (null = holder unchanged). */
  cowTo?: string | null;
}

/** Server-only ballot entry (rounds.ballot_private). authorId is a user id, 'ai' or 'truth'. */
export interface PrivateEntry {
  id: string;
  authorId: string;
  text: string;
  removed?: boolean;
}

export interface Vote { userId: string; ballotId: string }

export function addStat(stats: StatsUpdates, userId: string, key: StatKey, by: number): void {
  if (!by) return;
  const s = (stats[userId] ??= {});
  s[key] = (s[key] ?? 0) + by;
}

export function addDelta(deltas: Record<string, number>, userId: string, by: number): void {
  deltas[userId] = (deltas[userId] ?? 0) + by;
}

export function mergeStats(base: PlayerStats, add: PlayerStats): PlayerStats {
  const out: PlayerStats = { ...base };
  for (const [k, v] of Object.entries(add) as [StatKey, number][]) out[k] = (out[k] ?? 0) + v;
  return out;
}
