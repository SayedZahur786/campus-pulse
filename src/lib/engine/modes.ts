// OWNER: S1. Maps each ModeId to its engine behaviour on top of the frozen MODES metadata.
import { MODES } from '@/lib/contracts/modes';
import type { Family, ModeId, Phase } from '@/lib/contracts/types';
import { ANSWER_MAX_LEN, BLUFF_MAX_LEN, HERD_MAX_LEN } from '@/lib/contracts/constants';

export type WriteVoteRule = 'hot_seat' | 'pitch_battle' | 'turing' | 'bluff';

export interface ModeBehaviour {
  id: ModeId;
  family: Family;
  phases: Phase[];
  maxLen: number;
  needsSubject: boolean;
  /** write_vote scoring rule. */
  rule?: WriteVoteRule;
  /** +150 to the author the subject voted for, +50 to the subject for voting. */
  seatBonus: boolean;
  /** +200 split between the most-voted pitches. */
  winnerBonus: boolean;
  /** Turing: the server adds AI-written answers to the ballot. */
  injectAI: boolean;
  /** Bluff: the hidden truth is added to the ballot. */
  addTruth: boolean;
}

const defaultMax = (m: ModeId): number =>
  MODES[m].maxLen ?? (m === 'herd' ? HERD_MAX_LEN : m === 'bluff' ? BLUFF_MAX_LEN : ANSWER_MAX_LEN);

export function behaviour(mode: ModeId): ModeBehaviour {
  const def = MODES[mode];
  const rule: WriteVoteRule | undefined = def.family === 'write_vote' ? (mode as WriteVoteRule) : undefined;
  return {
    id: mode,
    family: def.family,
    phases: def.phases,
    maxLen: defaultMax(mode),
    needsSubject: def.needsSubject,
    rule,
    seatBonus: mode === 'hot_seat',
    winnerBonus: mode === 'pitch_battle',
    injectAI: mode === 'turing',
    addTruth: mode === 'bluff',
  };
}

/** The phase after `phase` for this mode, or 'done' when the round is over. */
export function nextPhase(mode: ModeId, phase: Phase): Phase {
  const phases = MODES[mode].phases;
  const i = phases.indexOf(phase);
  return i >= 0 && i + 1 < phases.length ? phases[i + 1] : 'done';
}

/** Timer for a phase in seconds (0 = no timer). */
export function phaseSeconds(mode: ModeId, phase: Phase): number {
  return MODES[mode].timers[phase] ?? 0;
}

/** Which submission kind a phase collects, if any. */
export function kindForPhase(phase: Phase): 'answer' | 'vote' | null {
  return phase === 'answer' ? 'answer' : phase === 'vote' ? 'vote' : null;
}
