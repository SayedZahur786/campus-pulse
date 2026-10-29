// OWNER: S2. Extra phone fixtures on top of src/lib/mock/fixtures.ts (which stays lead-owned).
// useRoom only knows the lead fixtures, so PlayerApp falls back to these when `?mock=<key>` matches one.
import type { RoomState } from '@/lib/contracts/types';
import { FIXTURES, MOCK_PLAYERS } from './fixtures';

const PRIYA = MOCK_PLAYERS[1].id;

function withMe(s: RoomState, me: Partial<NonNullable<RoomState['me']>> | null): RoomState {
  return { ...s, me: me === null ? null : { ...s.me!, ...me } };
}

export const EXTRA_FIXTURES = {
  /** Only 2 players: Start must be disabled. */
  lobby_host_small: { ...FIXTURES.lobby_host, players: FIXTURES.lobby_host.players.slice(0, 2) },
  /** Signed in but not a member of this room. */
  not_in_room: withMe(FIXTURES.hot_seat_answer_writer, null),
  lobby_not_in_room: withMe(FIXTURES.lobby_guest, null),
  /** The seat votes too (Seat's Pick). No own ballot entry. */
  hot_seat_vote_subject: withMe(FIXTURES.hot_seat_vote, { id: PRIYA, isHost: false, isSubject: true, ownBallotId: undefined }),
  hot_seat_vote_submitted: withMe(FIXTURES.hot_seat_vote, { submitted: true }),
  mind_reader_answer_submitted: withMe(FIXTURES.mind_reader_answer, { submitted: true }),
  most_likely_vote_submitted: withMe(FIXTURES.most_likely_vote, { submitted: true }),
  /** Bluff answer phase (60 char fakes). */
  bluff_answer: {
    ...FIXTURES.bluff_vote,
    round: { ...FIXTURES.bluff_vote.round!, phase: 'answer', ballot: undefined, submittedIds: [] },
  },
  /** Guest (non-host) on the reveal: no Next button. */
  herd_reveal_guest: withMe(FIXTURES.herd_reveal_cow, { id: PRIYA, isHost: false }),
  /** Game started, first round not created yet. */
  playing_no_round: { ...FIXTURES.hot_seat_intro, round: null },
  /** Guest on the end screen, no rematch yet. */
  ended_guest: withMe(FIXTURES.ended, { id: PRIYA, isHost: false }),
} satisfies Record<string, RoomState>;

export function getExtraFixture(key: string): RoomState | null {
  return (EXTRA_FIXTURES as Record<string, RoomState>)[key] ?? null;
}
