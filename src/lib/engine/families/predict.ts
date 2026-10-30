// OWNER: S1. predict family (Mind Reader): pure validation and scoring.
import { AppError } from '@/lib/contracts/api';
import { MIND_READER_MAX, MIND_READER_ROUND_TO, MIND_READER_SLOPE } from '@/lib/contracts/constants';
import type { RevealPayload } from '@/lib/contracts/types';
import { addDelta, addStat, type ScoreResult, type StatsUpdates } from '../types';
import { roundTo } from '../util';

export interface PredictAnswer { userId: string; choice: 'yes' | 'no'; guess: number }

export function validateAnswer(choice: unknown, guess: unknown): { choice: 'yes' | 'no'; guess: number } {
  if (choice !== 'yes' && choice !== 'no') throw new AppError('INVALID_INPUT', 'Pick yes or no');
  if (typeof guess !== 'number' || !Number.isInteger(guess) || guess < 0 || guess > 100) {
    throw new AppError('INVALID_INPUT', 'Guess must be a whole number from 0 to 100');
  }
  return { choice, guess };
}

/** Points for one guess: max(0, 100 - 2*|guess - yesPct|), rounded to the nearest 5. */
export function guessPoints(guess: number, yesPct: number): number {
  return Math.max(0, roundTo(MIND_READER_MAX - MIND_READER_SLOPE * Math.abs(guess - yesPct), MIND_READER_ROUND_TO));
}

/** Score a Mind Reader round per §3.8. */
export function score(answers: PredictAnswer[], playerIds: string[]): ScoreResult {
  const deltas: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, 0]));
  const stats: StatsUpdates = {};
  const n = answers.length;
  const yesCount = answers.filter((a) => a.choice === 'yes').length;
  const yesPct = n ? Math.round((100 * yesCount) / n) : 0;
  const avgGuess = n ? Math.round(answers.reduce((s, a) => s + a.guess, 0) / n) : 0;
  const perPlayer = answers.map((a) => {
    const points = guessPoints(a.guess, yesPct);
    addDelta(deltas, a.userId, points);
    addStat(stats, a.userId, 'guessErr', Math.abs(a.guess - yesPct));
    addStat(stats, a.userId, 'guessN', 1);
    return { playerId: a.userId, choice: a.choice, guess: a.guess, points };
  });
  const reveal: RevealPayload = { kind: 'predict', yesPct, avgGuess, perPlayer };
  return { deltas, reveal, stats };
}
