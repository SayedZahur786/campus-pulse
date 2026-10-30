// OWNER: S1. End-of-game standings (with the Pink Cow rule) and awards per §3.10. Pure.
import type { Award, FinalResults } from '@/lib/contracts/types';
import type { PlayerStats } from './types';

export interface FinalPlayer {
  id: string;
  nickname: string;
  score: number;
  hasCow: boolean;
  joinedAt: number; // ms epoch, ties go to the earlier joiner
  stats: PlayerStats;
}

/** Standings sorted by score (ties → earlier joiner). The cow holder can't be #1: they swap with #2. */
export function standings(players: FinalPlayer[]): FinalResults['standings'] {
  const sorted = [...players].sort((a, z) => z.score - a.score || a.joinedAt - z.joinedAt);
  if (sorted.length >= 2 && sorted[0].hasCow) [sorted[0], sorted[1]] = [sorted[1], sorted[0]];
  return sorted.map((p, i) => ({ playerId: p.id, score: p.score, rank: i + 1 }));
}

interface AwardDef {
  id: string; title: string; emoji: string;
  /** Higher is better; return null when the player has no eligible data. */
  value: (s: PlayerStats) => number | null;
  reason: (s: PlayerStats) => string;
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

const AWARDS: AwardDef[] = [
  { id: 'most_in_sync', title: 'Most in Sync', emoji: '🐑', value: (s) => (s.herdHits ? s.herdHits : null),
    reason: (s) => `Matched the herd ${plural(s.herdHits ?? 0, 'time')}` },
  { id: 'mind_reader', title: 'Mind Reader', emoji: '🔮', value: (s) => (s.guessN ? -((s.guessErr ?? 0) / s.guessN) : null),
    reason: (s) => `Off by ${Math.round((s.guessErr ?? 0) / (s.guessN || 1))}% on average` },
  { id: 'chaos_agent', title: 'Chaos Agent', emoji: '🩷', value: (s) => (s.cows ? s.cows : null),
    reason: (s) => `Got the pink cow ${plural(s.cows ?? 0, 'time')}` },
  { id: 'crowd_favourite', title: 'Crowd Favourite', emoji: '😂', value: (s) => (s.wvVotes ? s.wvVotes : null),
    reason: (s) => `${plural(s.wvVotes ?? 0, 'vote')} for their answers` },
  { id: 'certified_bot', title: 'Certified Bot', emoji: '🤖', value: (s) => (s.turingWrong ? s.turingWrong : null),
    reason: (s) => `Mistaken for the AI ${plural(s.turingWrong ?? 0, 'time')}` },
  { id: 'main_character', title: 'Main Character', emoji: '👑', value: (s) => (s.titles ? s.titles : null),
    reason: (s) => `Won ${plural(s.titles ?? 0, 'Most Likely title')}` },
];

export function computeFinal(players: FinalPlayer[]): FinalResults {
  const st = standings(players);
  const byJoin = [...players].sort((a, z) => a.joinedAt - z.joinedAt);
  const awards: Award[] = [];
  const winnerId = st[0]?.playerId ?? '';
  const winner = players.find((p) => p.id === winnerId);
  if (winner) {
    awards.push({ id: 'champion', title: 'Champion', emoji: '🏆', playerId: winner.id, reason: `${winner.score} points` });
  }
  for (const def of AWARDS) {
    let best: FinalPlayer | null = null;
    let bestVal = -Infinity;
    for (const p of byJoin) {
      const v = def.value(p.stats ?? {});
      if (v !== null && v > bestVal) { best = p; bestVal = v; }
    }
    if (best) awards.push({ id: def.id, title: def.title, emoji: def.emoji, playerId: best.id, reason: def.reason(best.stats) });
  }
  return { standings: st, winnerId, awards };
}
