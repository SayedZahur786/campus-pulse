// OWNER: S1. Personalised RoomState. Never leaks question.truth, ballot_private, or others' submissions pre-reveal.
// S3 imports `getRoomState` for OG images.
import 'server-only';
import { AppError } from '@/lib/contracts/api';
import { LAST_SEEN_THROTTLE_MS } from '@/lib/contracts/constants';
import { MODES } from '@/lib/contracts/modes';
import type { FinalResults, MeState, PublicRound, RoomState } from '@/lib/contracts/types';
import * as repo from './repo';
import { kindForPhase } from './modes';
import { advance, questionText } from './transitions';

/**
 * Build the RoomState for `userId` (null = anonymous spectator, e.g. the big screen → `me: null`).
 * Lazily advances an expired phase first (guarded exactly like /advance), so a room never sticks even if
 * every phone is locked while the big screen keeps polling.
 */
export async function getRoomState(code: string, userId: string | null): Promise<RoomState> {
  let room = await repo.getRoomByCode(code);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found');

  let round = room.status === 'lobby' ? null : await repo.getRoundByIdx(room.id, room.round_idx);
  if (room.status === 'playing' && round && round.phase !== 'done' && round.phase_ends_at
      && room.db_now.getTime() >= new Date(round.phase_ends_at).getTime()) {
    const moved = await advance(round.id, round.phase).catch((e: Error) => {
      console.error('[state] lazy advance failed', e.message);
      return false;
    });
    if (moved) {
      room = (await repo.getRoomByCode(code)) ?? room;
      round = await repo.getRoundByIdx(room.id, room.round_idx);
    }
  }

  const players = await repo.getPlayers(room.id);
  const mePlayer = userId ? players.find((p) => p.user_id === userId) : undefined;
  if (mePlayer) {
    await repo.touchLastSeen(room.id, mePlayer.user_id, LAST_SEEN_THROTTLE_MS).catch((e: Error) =>
      console.error('[state] last_seen update failed', e.message));
  }

  let publicRound: PublicRound | null = null;
  let submittedIds: string[] = [];
  if (round) {
    const kind = kindForPhase(round.phase);
    submittedIds = kind ? await repo.getSubmitterIds(round.id, kind) : [];
    const showBallot = round.phase === 'vote' || round.phase === 'reveal' || round.phase === 'done';
    const showResults = round.phase === 'reveal' || round.phase === 'done';
    publicRound = {
      id: round.id,
      idx: round.idx,
      mode: round.mode,
      family: MODES[round.mode].family,
      phase: round.phase,
      phaseEndsAt: round.phase_ends_at ? new Date(round.phase_ends_at).toISOString() : null,
      question: {
        text: questionText(round, players),
        ...(round.question.subjectId ? { subjectId: round.question.subjectId } : {}),
      },
      submittedIds,
      ...(showBallot && round.ballot ? { ballot: round.ballot } : {}),
      ...(showResults && round.results ? { results: round.results } : {}),
      ...(round.commit_root ? { commitRoot: round.commit_root } : {}),
      ...(round.anchor_tx ? { anchorTx: round.anchor_tx } : {}),
    };
  }

  let me: MeState | null = null;
  if (mePlayer) {
    const own = round && (round.phase === 'vote' || round.phase === 'reveal' || round.phase === 'done')
      ? round.ballot_private?.find((e) => e.authorId === mePlayer.user_id)?.id
      : undefined;
    me = {
      id: mePlayer.user_id,
      isHost: mePlayer.user_id === room.host_id,
      isSubject: !!round && round.question.subjectId === mePlayer.user_id,
      isSpectator: !!round && new Date(mePlayer.joined_at) >= new Date(round.created_at),
      submitted: submittedIds.includes(mePlayer.user_id),
      ...(own ? { ownBallotId: own } : {}),
    };
  }

  let final: FinalResults | undefined;
  let rematchCode: string | undefined;
  if (room.final) {
    const { rematchCode: rc, ...rest } = room.final;
    rematchCode = rc;
    if (rest.standings) final = rest;
  }

  return {
    version: room.version,
    serverNow: room.db_now.toISOString(),
    room: {
      code: room.code,
      status: room.status,
      hostId: room.host_id,
      settings: room.settings,
      roundIdx: room.round_idx,
      totalRounds: room.plan?.length ?? room.settings.rounds,
      ...(rematchCode ? { rematchCode } : {}),
    },
    players: players.map((p) => repo.toPublicPlayer(p, room.host_id, room.db_now)),
    round: publicRound,
    me,
    ...(final ? { final } : {}),
  };
}
