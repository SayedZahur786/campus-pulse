// OWNER: S2. Pure helpers for the phone player app (unit tested in tests/unit/player).
import { ApiCallError } from '@/lib/client/api';
import { MIN_PLAYERS, ANSWER_MAX_LEN } from '@/lib/contracts/constants';
import { MODES } from '@/lib/contracts/modes';
import type { ModeId, Phase, PublicPlayer, RoomState } from '@/lib/contracts/types';

export type Screen =
  | 'lobby' | 'not_in_room' | 'starting' | 'intro'
  | 'write' | 'subject' | 'predict' | 'ballot' | 'pick'
  | 'waiting' | 'spectator' | 'reveal' | 'ended';

/** Friendly toast text for a failed API call. */
export function errorMessage(e: unknown): string {
  if (e instanceof ApiCallError) {
    if (e.code === 'MODERATED') return 'Too spicy, try again';
    return e.message || 'Something went wrong, try again';
  }
  return 'Something went wrong, try again';
}

export function inviteText(code: string, origin: string): string {
  return `Join my Campus Pulse game 🎉 Code ${code}: ${origin}/j/${code}`;
}

export function whatsappLink(code: string, origin: string): string {
  return `https://wa.me/?text=${encodeURIComponent(inviteText(code, origin))}`;
}

/** Key for "I already submitted in this phase" (local optimistic state). */
export function phaseKey(roundId: string, phase: Phase): string {
  return `${roundId}:${phase}`;
}

export function answerMaxLen(mode: ModeId): number {
  return MODES[mode].maxLen ?? ANSWER_MAX_LEN;
}

export function canStart(state: RoomState): boolean {
  return state.players.length >= MIN_PLAYERS;
}

/** My points for the current reveal, or null outside a reveal. */
export function myDelta(state: RoomState): number | null {
  const results = state.round?.results;
  if (!results || !state.me) return null;
  return results.deltas[state.me.id] ?? 0;
}

export interface StandingRow { player: PublicPlayer; index: number; rank: number; score: number }

/** Final standings (cow rule already applied by the server) or live score order between rounds. */
export function standings(state: RoomState): StandingRow[] {
  const indexOf = new Map(state.players.map((p, i) => [p.id, i]));
  if (state.final) {
    return state.final.standings.flatMap((s) => {
      const i = indexOf.get(s.playerId);
      return i === undefined ? [] : [{ player: state.players[i], index: i, rank: s.rank, score: s.score }];
    });
  }
  const sorted = state.players.map((player, index) => ({ player, index })).sort((a, b) => b.player.score - a.player.score || a.index - b.index);
  let rank = 0;
  let prev: number | null = null;
  return sorted.map((r, i) => {
    if (r.player.score !== prev) rank = i + 1;
    prev = r.player.score;
    return { ...r, rank, score: r.player.score };
  });
}

export function rankOf(state: RoomState): number | null {
  if (!state.me) return null;
  return standings(state).find((r) => r.player.id === state.me!.id)?.rank ?? null;
}

/** Which screen the phone shows. `localSubmitted` holds phaseKeys submitted on this device. */
export function pickScreen(state: RoomState, localSubmitted: ReadonlySet<string>): Screen {
  const { room, round, me } = state;
  if (room.status === 'ended') return 'ended';
  if (!me) return 'not_in_room';
  if (room.status === 'lobby') return 'lobby';
  if (!round) return 'starting';
  const phase = round.phase;
  if (phase === 'intro') return 'intro';
  if (phase === 'reveal') return 'reveal';
  if (phase === 'done') return 'starting';
  if (me.isSpectator) return 'spectator';
  const submitted = me.submitted || localSubmitted.has(phaseKey(round.id, phase));
  if (phase === 'answer') {
    if (MODES[round.mode].needsSubject && me.isSubject) return 'subject';
    if (submitted) return 'waiting';
    return round.family === 'predict' ? 'predict' : 'write';
  }
  // vote
  if (submitted) return 'waiting';
  return round.family === 'pick_player' ? 'pick' : 'ballot';
}

/** Countdown value safe to render: null for missing or invalid (NaN) timers. */
export function safeSeconds(s: number | null): number | null {
  return s !== null && Number.isFinite(s) ? Math.max(0, s) : null;
}

export const ADVANCE_RETRY_MS = 4000;

/** Fire /advance once when the timer hits zero; retry only if the phase is still stuck after a cooldown. */
export function shouldAutoAdvance(i: {
  secondsLeft: number | null; key: string; attempts: ReadonlyMap<string, number>; now: number; inRoom: boolean;
}): boolean {
  if (!i.inRoom || i.secondsLeft === null || i.secondsLeft > 0) return false;
  const last = i.attempts.get(i.key);
  return last === undefined || i.now - last >= ADVANCE_RETRY_MS;
}

/** Instruction line for a vote phase. */
export function voteHint(mode: ModeId, isSubject: boolean): string {
  switch (mode) {
    case 'turing': return 'Which one did the AI write? 🤖';
    case 'bluff': return 'Which one is the real answer?';
    case 'hot_seat': return isSubject ? "Pick your favourite. It's your Seat's Pick ⭐" : 'Vote the best one';
    default: return 'Vote the best one';
  }
}

/** Phase length in seconds for the countdown ring. */
export function phaseTotal(mode: ModeId, phase: Phase): number {
  return MODES[mode].timers[phase] ?? 20;
}

export function vibrate(ms: number | number[]): void {
  try {
    if (typeof navigator === 'undefined' || !('vibrate' in navigator)) return;
    // Chrome logs an error for vibrate() before the first tap; skip until the user has interacted.
    if (navigator.userActivation && !navigator.userActivation.hasBeenActive) return;
    navigator.vibrate(ms);
  } catch {
    // Haptics are best-effort.
  }
}
