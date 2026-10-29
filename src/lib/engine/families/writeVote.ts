// OWNER: S1. write_vote family (Hot Seat, Pitch Battle, Turing, Bluff): pure validation, ballot and scoring.
import { AppError } from '@/lib/contracts/api';
import {
  PTS_BLUFF_FOOLED, PTS_BLUFF_TRUTH, PTS_PER_VOTE, PTS_PITCH_WINNER, PTS_SEAT_PICK, PTS_SUBJECT_VOTED,
  PTS_TURING_FOOLED, PTS_TURING_SPOT, REMOVED_TEXT,
} from '@/lib/contracts/constants';
import type { BallotItem, ModeId, RevealPayload } from '@/lib/contracts/types';
import { behaviour } from '../modes';
import { addDelta, addStat, type PrivateEntry, type ScoreResult, type StatsUpdates, type Vote } from '../types';
import { normalize, shuffle } from '../util';

export interface AnswerCtx { userId: string; subjectId?: string; truth?: string }

/** Validate a write_vote answer. Returns the trimmed text or throws AppError. */
export function validateAnswer(mode: ModeId, rawText: string, ctx: AnswerCtx): string {
  const b = behaviour(mode);
  const text = rawText.trim().replace(/\s+/g, ' ');
  if (b.needsSubject && ctx.subjectId === ctx.userId) {
    throw new AppError('BAD_PHASE', "You're in the seat, sit back and watch");
  }
  if (text.length < 1) throw new AppError('INVALID_INPUT', 'Write something first');
  if ([...text].length > b.maxLen) throw new AppError('INVALID_INPUT', `Keep it under ${b.maxLen} characters`);
  if (b.addTruth && ctx.truth && normalize(text) === normalize(ctx.truth)) {
    throw new AppError('INVALID_INPUT', 'too close to the truth, try another');
  }
  return text;
}

/** Validate a write_vote vote against the private ballot. Throws AppError. */
export function validateVote(ballotId: string, ctx: { userId: string; entries: PrivateEntry[] }): void {
  const entry = ctx.entries.find((e) => e.id === ballotId);
  if (!entry) throw new AppError('INVALID_INPUT', 'That answer is not on the ballot');
  if (entry.authorId === ctx.userId) throw new AppError('INVALID_INPUT', "You can't vote for your own answer");
  if (entry.removed) throw new AppError('INVALID_INPUT', 'That answer was removed');
}

export interface BallotInput {
  answers: { userId: string; text: string; flagged: boolean }[];
  injected?: string[];   // Turing AI answers
  truth?: string;        // Bluff truth
  rng?: () => number;
  makeId: () => string;
}

/** Shuffled public ballot plus the server-only author map. Flagged answers show REMOVED_TEXT. */
export function buildBallot(i: BallotInput): { ballot: BallotItem[]; priv: PrivateEntry[] } {
  const entries: PrivateEntry[] = [
    ...i.answers.map((a) => ({ id: i.makeId(), authorId: a.userId, text: a.text, ...(a.flagged ? { removed: true } : {}) })),
    ...(i.injected ?? []).map((text) => ({ id: i.makeId(), authorId: 'ai', text })),
    ...(i.truth ? [{ id: i.makeId(), authorId: 'truth', text: i.truth }] : []),
  ];
  const priv = shuffle(entries, i.rng);
  const ballot = priv.map((e) => ({ id: e.id, text: e.removed ? REMOVED_TEXT : e.text }));
  return { ballot, priv };
}

export interface ScoreInput {
  mode: ModeId;
  entries: PrivateEntry[];
  votes: Vote[];
  subjectId?: string;
  /** Every player taking part this round (zero deltas are filled in for them). */
  playerIds: string[];
}

/** Score a write_vote round per docs/MASTER_PLAN.md §3.3-3.6. */
export function score(i: ScoreInput): ScoreResult {
  const b = behaviour(i.mode);
  const deltas: Record<string, number> = Object.fromEntries(i.playerIds.map((id) => [id, 0]));
  const stats: StatsUpdates = {};
  const byId = new Map(i.entries.map((e) => [e.id, e]));
  const voters = new Map<string, string[]>(i.entries.map((e) => [e.id, []]));
  const isPlayer = (id: string) => id !== 'ai' && id !== 'truth';

  // Only count valid votes (on the ballot, not own, not removed, one per voter).
  const seen = new Set<string>();
  const validVotes = i.votes.filter((v) => {
    const e = byId.get(v.ballotId);
    if (!e || e.removed || e.authorId === v.userId || seen.has(v.userId)) return false;
    seen.add(v.userId);
    return true;
  });
  for (const v of validVotes) voters.get(v.ballotId)!.push(v.userId);

  let seatPickId: string | undefined;
  for (const v of validVotes) {
    const e = byId.get(v.ballotId)!;
    switch (b.rule) {
      case 'hot_seat':
      case 'pitch_battle':
        if (isPlayer(e.authorId)) {
          addDelta(deltas, e.authorId, PTS_PER_VOTE);
          addStat(stats, e.authorId, 'wvVotes', 1);
        }
        break;
      case 'turing':
        if (e.authorId === 'ai') addDelta(deltas, v.userId, PTS_TURING_SPOT);
        else if (isPlayer(e.authorId)) {
          addDelta(deltas, e.authorId, PTS_TURING_FOOLED);
          addStat(stats, e.authorId, 'turingWrong', 1);
        }
        break;
      case 'bluff':
        if (e.authorId === 'truth') addDelta(deltas, v.userId, PTS_BLUFF_TRUTH);
        else if (isPlayer(e.authorId)) addDelta(deltas, e.authorId, PTS_BLUFF_FOOLED);
        break;
    }
  }

  if (b.seatBonus && i.subjectId) {
    const seatVote = validVotes.find((v) => v.userId === i.subjectId);
    if (seatVote) {
      addDelta(deltas, i.subjectId, PTS_SUBJECT_VOTED);
      const e = byId.get(seatVote.ballotId)!;
      if (isPlayer(e.authorId)) {
        addDelta(deltas, e.authorId, PTS_SEAT_PICK);
        seatPickId = e.id;
      }
    }
  }

  if (b.winnerBonus) {
    const eligible = i.entries.filter((e) => isPlayer(e.authorId) && !e.removed);
    const top = Math.max(0, ...eligible.map((e) => voters.get(e.id)!.length));
    if (top > 0) {
      const winners = eligible.filter((e) => voters.get(e.id)!.length === top);
      const share = Math.floor(PTS_PITCH_WINNER / winners.length / 10) * 10;
      for (const w of winners) addDelta(deltas, w.authorId, share);
    }
  }

  // A removed (flagged) answer's author gets 0 points for the round.
  for (const e of i.entries) if (e.removed && isPlayer(e.authorId)) deltas[e.authorId] = 0;

  const reveal: RevealPayload = {
    kind: 'write_vote',
    entries: [...i.entries]
      .sort((a, z) => voters.get(z.id)!.length - voters.get(a.id)!.length)
      .map((e) => ({
        id: e.id,
        text: e.removed ? REMOVED_TEXT : e.text,
        authorId: e.authorId,
        voterIds: voters.get(e.id)!,
        ...(e.authorId === 'ai' ? { isAI: true } : {}),
        ...(e.authorId === 'truth' ? { isTruth: true } : {}),
        ...(e.id === seatPickId ? { seatPick: true } : {}),
        ...(e.removed ? { removed: true } : {}),
      })),
  };
  return { deltas, reveal, stats };
}
