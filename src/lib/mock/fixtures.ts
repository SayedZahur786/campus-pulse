// LEAD (S2/S3 may ADD fixtures in mock/extra-s2.ts / extra-s3.ts). RoomState for every MVP mode × phase.
// Use via /play/TEST?mock=<key> or /screen/TEST?mock=<key>.
import { MODES, PRESETS } from '@/lib/contracts/modes';
import type {
  FinalResults, MeState, ModeId, Phase, PublicPlayer, PublicRound, RevealPayload, RoomState,
} from '@/lib/contracts/types';

const uid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;

export const MOCK_PLAYERS: PublicPlayer[] = [
  { id: uid(1), nickname: 'Aarav', avatar: '😎', score: 650, isHost: true, isBot: false, online: true, hasCow: false },
  { id: uid(2), nickname: 'Priya', avatar: '🦊', score: 800, isHost: false, isBot: false, online: true, hasCow: false },
  { id: uid(3), nickname: 'Rohan', avatar: '🐼', score: 400, isHost: false, isBot: false, online: true, hasCow: true },
  { id: uid(4), nickname: 'Ananya', avatar: '🦄', score: 550, isHost: false, isBot: false, online: true, hasCow: false },
  { id: uid(5), nickname: 'Kabir', avatar: '🚀', score: 300, isHost: false, isBot: false, online: false, hasCow: false },
  { id: uid(6), nickname: 'Chai Bot', avatar: '🤖', score: 200, isHost: false, isBot: true, online: true, hasCow: false },
];
const [AARAV, PRIYA, ROHAN, ANANYA, KABIR, BOT] = MOCK_PLAYERS.map((p) => p.id);
const ME = AARAV;
const ROUND_ID = '11111111-1111-4111-8111-111111111111';
const NOW = '2026-10-30T20:00:00.000Z';

const QUESTIONS: Record<ModeId, { text: string; subjectId?: string }> = {
  hot_seat: { text: 'Priya becomes hostel warden for a day. First rule?', subjectId: PRIYA },
  pitch_battle: { text: 'Uber for ___, but on-chain' },
  herd: { text: 'Best 2am food?' },
  most_likely: { text: 'Most likely to become a unicorn founder?' },
  mind_reader: { text: 'Have you ever pretended to be on a call to avoid someone?' },
  turing: { text: 'Describe your hostel room in 6 words' },
  bluff: { text: 'What was the original name of Bengaluru\'s Cubbon Park?' },
};

const BALLOTS: Partial<Record<ModeId, { id: string; text: string; authorId: string }[]>> = {
  hot_seat: [
    { id: 'b1', text: 'Maggi after 11pm is a fundamental right', authorId: AARAV },
    { id: 'b2', text: 'Mandatory 6am yoga, she will not attend', authorId: ROHAN },
    { id: 'b3', text: 'All wifi passwords are now her name', authorId: ANANYA },
    { id: 'b4', text: 'No guests. Except Swiggy.', authorId: KABIR },
    { id: 'b5', text: 'Curfew at 9, she leaves at 8:59', authorId: BOT },
  ],
  pitch_battle: [
    { id: 'b1', text: 'Uber for chai, every cup is an NFT receipt', authorId: AARAV },
    { id: 'b2', text: 'Uber for proxy attendance, verified on-chain', authorId: PRIYA },
    { id: 'b3', text: 'Uber for auto meters that actually work', authorId: ROHAN },
    { id: 'b4', text: 'Uber for roommates. Rate them. Forever.', authorId: ANANYA },
  ],
  turing: [
    { id: 'b1', text: 'Laundry mountain, one fan, zero regrets', authorId: AARAV },
    { id: 'b2', text: 'smells like maggi and broken dreams', authorId: PRIYA },
    { id: 'b3', text: 'Cozy chaos with a view of deadlines', authorId: 'ai' },
    { id: 'b4', text: 'bed desk bed desk bed again', authorId: ROHAN },
  ],
  bluff: [
    { id: 'b1', text: 'Victoria Gardens', authorId: AARAV },
    { id: 'b2', text: 'Meade\'s Park', authorId: 'truth' },
    { id: 'b3', text: 'Mysore Royal Lawns', authorId: PRIYA },
    { id: 'b4', text: 'Garden City Park', authorId: ROHAN },
  ],
};

const REVEALS: Record<string, RevealPayload> = {
  hot_seat: {
    kind: 'write_vote',
    entries: [
      { id: 'b1', text: BALLOTS.hot_seat![0].text, authorId: AARAV, voterIds: [ROHAN, ANANYA, PRIYA], seatPick: true },
      { id: 'b2', text: BALLOTS.hot_seat![1].text, authorId: ROHAN, voterIds: [AARAV] },
      { id: 'b3', text: BALLOTS.hot_seat![2].text, authorId: ANANYA, voterIds: [KABIR] },
      { id: 'b4', text: BALLOTS.hot_seat![3].text, authorId: KABIR, voterIds: [BOT] },
      { id: 'b5', text: '🚫 cooked too hard, removed', authorId: BOT, voterIds: [], removed: true },
    ],
  },
  pitch_battle: {
    kind: 'write_vote',
    entries: [
      { id: 'b2', text: BALLOTS.pitch_battle![1].text, authorId: PRIYA, voterIds: [AARAV, ROHAN, KABIR] },
      { id: 'b1', text: BALLOTS.pitch_battle![0].text, authorId: AARAV, voterIds: [PRIYA, BOT] },
      { id: 'b4', text: BALLOTS.pitch_battle![3].text, authorId: ANANYA, voterIds: [] },
      { id: 'b3', text: BALLOTS.pitch_battle![2].text, authorId: ROHAN, voterIds: [ANANYA] },
    ],
  },
  turing: {
    kind: 'write_vote',
    entries: [
      { id: 'b3', text: BALLOTS.turing![2].text, authorId: 'ai', voterIds: [AARAV, ANANYA], isAI: true },
      { id: 'b2', text: BALLOTS.turing![1].text, authorId: PRIYA, voterIds: [ROHAN] },
      { id: 'b1', text: BALLOTS.turing![0].text, authorId: AARAV, voterIds: [PRIYA] },
      { id: 'b4', text: BALLOTS.turing![3].text, authorId: ROHAN, voterIds: [] },
    ],
  },
  bluff: {
    kind: 'write_vote',
    entries: [
      { id: 'b2', text: BALLOTS.bluff![1].text, authorId: 'truth', voterIds: [ANANYA], isTruth: true },
      { id: 'b1', text: BALLOTS.bluff![0].text, authorId: AARAV, voterIds: [PRIYA, ROHAN] },
      { id: 'b3', text: BALLOTS.bluff![2].text, authorId: PRIYA, voterIds: [AARAV] },
      { id: 'b4', text: BALLOTS.bluff![3].text, authorId: ROHAN, voterIds: [] },
    ],
  },
  herd: {
    kind: 'herd',
    clusters: [
      { label: 'Maggi', memberIds: [AARAV, PRIYA, ANANYA], answers: ['maggi', 'Maggi noodles', 'maggie'] },
      { label: 'Biryani', memberIds: [KABIR, BOT], answers: ['biryani', 'Biriyani'] },
      { label: 'Bread omelette', memberIds: [ROHAN], answers: ['bread omelette'] },
    ],
    majorityLabel: 'Maggi',
    cowTo: ROHAN,
  },
  herd_tie: {
    kind: 'herd',
    clusters: [
      { label: 'Maggi', memberIds: [AARAV, PRIYA], answers: ['maggi', 'Maggi'] },
      { label: 'Biryani', memberIds: [KABIR, ROHAN], answers: ['biryani', 'Biryani'] },
      { label: 'Momos', memberIds: [ANANYA, BOT], answers: ['momos', 'momo'] },
    ],
    majorityLabel: null,
    cowTo: null,
  },
  most_likely: {
    kind: 'pick_player',
    tally: [
      { playerId: PRIYA, voterIds: [AARAV, ROHAN, KABIR] },
      { playerId: ANANYA, voterIds: [PRIYA, BOT] },
      { playerId: AARAV, voterIds: [ANANYA] },
    ],
    titleTo: [PRIYA],
  },
  mind_reader: {
    kind: 'predict',
    yesPct: 67,
    avgGuess: 38,
    perPlayer: [
      { playerId: AARAV, choice: 'yes', guess: 60, points: 85 },
      { playerId: PRIYA, choice: 'yes', guess: 30, points: 25 },
      { playerId: ROHAN, choice: 'no', guess: 20, points: 5 },
      { playerId: ANANYA, choice: 'yes', guess: 70, points: 95 },
      { playerId: KABIR, choice: 'no', guess: 25, points: 15 },
      { playerId: BOT, choice: 'yes', guess: 25, points: 15 },
    ],
  },
};

const DELTAS: Record<string, Record<string, number>> = {
  hot_seat: { [AARAV]: 450, [ROHAN]: 100, [ANANYA]: 100, [KABIR]: 100, [PRIYA]: 50, [BOT]: 0 },
  pitch_battle: { [PRIYA]: 500, [AARAV]: 200, [ROHAN]: 100, [ANANYA]: 0 },
  turing: { [AARAV]: 100, [ANANYA]: 100, [PRIYA]: 50, [ROHAN]: 0 },
  bluff: { [ANANYA]: 100, [AARAV]: 100, [PRIYA]: 50, [ROHAN]: 0 },
  herd: { [AARAV]: 100, [PRIYA]: 100, [ANANYA]: 100, [KABIR]: 0, [BOT]: 0, [ROHAN]: 0 },
  herd_tie: {},
  most_likely: { [AARAV]: 50, [ROHAN]: 50, [KABIR]: 50 },
  mind_reader: { [AARAV]: 85, [PRIYA]: 25, [ROHAN]: 5, [ANANYA]: 95, [KABIR]: 15, [BOT]: 15 },
};

const HOST_LINES: Record<string, string> = {
  hot_seat: 'Priya just found out the hostel has been running a Maggi cartel. Respect.',
  pitch_battle: 'Shark verdict: proxy attendance on-chain? Illegal, unstoppable, Series A by Friday.',
  herd: 'Rohan out here eating bread omelette at 2am like a main character. Moo.',
  herd_tie: 'Three-way tie. This group agrees on nothing, which is honestly the most Bangalore thing ever.',
  most_likely: 'Priya, the pitch deck is already in your Notes app. We know.',
  mind_reader: 'You all thought 38%. It\'s 67%. Everyone is lying to everyone. Beautiful.',
  turing: 'The AI said "view of deadlines". Too wholesome. Dead giveaway.',
  bluff: 'Aarav fooled two people with "Victoria Gardens". Colonial history buff, apparently.',
};

function settingsFor() {
  const p = PRESETS.party_mix;
  return { preset: 'party_mix' as const, playlist: p.playlist, rounds: 8 as const, pack: p.pack, spice: p.spice, anchor: false };
}

function base(status: RoomState['room']['status'], me: MeState | null, roundIdx = -1): RoomState {
  return {
    version: 42,
    serverNow: NOW,
    room: { code: 'TEST1', status, hostId: AARAV, settings: settingsFor(), roundIdx, totalRounds: 8 },
    players: MOCK_PLAYERS.map((p) => ({ ...p })),
    round: null,
    me,
  };
}

interface RoundOpts {
  mode: ModeId;
  phase: Phase;
  revealKey?: string;
  submitted?: string[];
  me?: Partial<MeState>;
  meId?: string | null;
}

function roundState({ mode, phase, revealKey, submitted = [], me, meId = ME }: RoundOpts): RoomState {
  const def = MODES[mode];
  const ballot = BALLOTS[mode]?.map(({ id, text }) => ({ id, text }));
  const ownBallotId = BALLOTS[mode]?.find((b) => b.authorId === meId)?.id;
  const meState: MeState | null =
    meId === null
      ? null
      : { id: meId, isHost: meId === AARAV, isSubject: QUESTIONS[mode].subjectId === meId, isSpectator: false,
          submitted: submitted.includes(meId), ownBallotId, ...me };
  const key = revealKey ?? mode;
  const round: PublicRound = {
    id: ROUND_ID,
    idx: 2,
    mode,
    family: def.family,
    phase,
    phaseEndsAt: phase === 'reveal' ? '2026-10-30T20:00:12.000Z' : `2026-10-30T20:00:${String(def.timers[phase] ?? 20).padStart(2, '0')}.000Z`,
    question: QUESTIONS[mode],
    submittedIds: submitted,
    ballot: phase === 'vote' ? ballot : undefined,
    results: phase === 'reveal' ? { deltas: DELTAS[key] ?? {}, reveal: REVEALS[key], hostLine: HOST_LINES[key] } : undefined,
    commitRoot: phase === 'reveal' ? '0x7d1a3c5e9f0b2d4a6c8e1f3b5d7a9c0e2f4b6d8a1c3e5f7b9d0a2c4e6f8b1d3a' : undefined,
  };
  return { ...base('playing', meState, 2), round };
}

const FINAL: FinalResults = {
  standings: [
    // Rohan has the top score but holds the pink cow, so he drops to #2 (§3.7).
    { playerId: PRIYA, score: 1850, rank: 1 },
    { playerId: ROHAN, score: 1900, rank: 2 },
    { playerId: AARAV, score: 1600, rank: 3 },
    { playerId: ANANYA, score: 1200, rank: 4 },
    { playerId: KABIR, score: 700, rank: 5 },
    { playerId: BOT, score: 400, rank: 6 },
  ],
  winnerId: PRIYA,
  awards: [
    { id: 'champion', title: 'Champion', emoji: '🏆', playerId: PRIYA, reason: '1850 points (Rohan had the cow 🐄)' },
    { id: 'in_sync', title: 'Most in Sync', emoji: '🐑', playerId: ANANYA, reason: 'Matched the herd 3 times' },
    { id: 'mind_reader', title: 'Mind Reader', emoji: '🔮', playerId: AARAV, reason: 'Off by just 6% on average' },
    { id: 'chaos_agent', title: 'Chaos Agent', emoji: '🩷', playerId: ROHAN, reason: 'Got the pink cow twice' },
    { id: 'crowd_favourite', title: 'Crowd Favourite', emoji: '😂', playerId: AARAV, reason: '9 votes for your answers' },
    { id: 'main_character', title: 'Main Character', emoji: '👑', playerId: PRIYA, reason: 'Won 2 Most Likely titles' },
  ],
  wrapLine: 'Priya won, Rohan got mooed twice, and Chai Bot still thinks it\'s 2019. Same time next week?',
};

const endedPlayers = MOCK_PLAYERS.map((p) => ({ ...p, score: FINAL.standings.find((s) => s.playerId === p.id)!.score }));
const allHumans = [AARAV, PRIYA, ROHAN, ANANYA, BOT];

export const FIXTURES = {
  lobby_host: { ...base('lobby', { id: AARAV, isHost: true, isSubject: false, isSpectator: false, submitted: false }), players: MOCK_PLAYERS.map((p) => ({ ...p, score: 0, hasCow: false })) },
  lobby_guest: { ...base('lobby', { id: PRIYA, isHost: false, isSubject: false, isSpectator: false, submitted: false }), players: MOCK_PLAYERS.map((p) => ({ ...p, score: 0, hasCow: false })) },
  lobby_screen: { ...base('lobby', null), players: MOCK_PLAYERS.map((p) => ({ ...p, score: 0, hasCow: false })) },

  hot_seat_intro: roundState({ mode: 'hot_seat', phase: 'intro' }),
  hot_seat_answer_writer: roundState({ mode: 'hot_seat', phase: 'answer', submitted: [ROHAN, BOT] }),
  hot_seat_answer_subject: roundState({ mode: 'hot_seat', phase: 'answer', submitted: [ROHAN, BOT], meId: PRIYA }),
  hot_seat_answer_submitted: roundState({ mode: 'hot_seat', phase: 'answer', submitted: [AARAV, ROHAN, BOT] }),
  hot_seat_vote: roundState({ mode: 'hot_seat', phase: 'vote', submitted: [BOT] }),
  hot_seat_reveal: roundState({ mode: 'hot_seat', phase: 'reveal', submitted: allHumans }),

  pitch_battle_intro: roundState({ mode: 'pitch_battle', phase: 'intro' }),
  pitch_battle_answer: roundState({ mode: 'pitch_battle', phase: 'answer', submitted: [PRIYA] }),
  pitch_battle_vote: roundState({ mode: 'pitch_battle', phase: 'vote', submitted: [ROHAN] }),
  pitch_battle_reveal: roundState({ mode: 'pitch_battle', phase: 'reveal' }),

  herd_intro: roundState({ mode: 'herd', phase: 'intro' }),
  herd_answer: roundState({ mode: 'herd', phase: 'answer', submitted: [PRIYA, BOT] }),
  herd_reveal_cow: roundState({ mode: 'herd', phase: 'reveal' }),
  herd_reveal_tie: roundState({ mode: 'herd', phase: 'reveal', revealKey: 'herd_tie' }),

  most_likely_intro: roundState({ mode: 'most_likely', phase: 'intro' }),
  most_likely_vote: roundState({ mode: 'most_likely', phase: 'vote', submitted: [PRIYA, ANANYA] }),
  most_likely_reveal: roundState({ mode: 'most_likely', phase: 'reveal' }),

  mind_reader_intro: roundState({ mode: 'mind_reader', phase: 'intro' }),
  mind_reader_answer: roundState({ mode: 'mind_reader', phase: 'answer', submitted: [BOT] }),
  mind_reader_reveal: roundState({ mode: 'mind_reader', phase: 'reveal' }),

  turing_vote: roundState({ mode: 'turing', phase: 'vote' }),
  turing_reveal: roundState({ mode: 'turing', phase: 'reveal' }),
  bluff_vote: roundState({ mode: 'bluff', phase: 'vote' }),
  bluff_reveal: roundState({ mode: 'bluff', phase: 'reveal' }),

  hot_seat_reveal_screen: roundState({ mode: 'hot_seat', phase: 'reveal', meId: null }),
  late_joiner_spectator: roundState({ mode: 'pitch_battle', phase: 'answer', me: { isSpectator: true } }),

  ended: { ...base('ended', { id: AARAV, isHost: true, isSubject: false, isSpectator: false, submitted: false }, 7), players: endedPlayers, final: FINAL },
  ended_rematch: {
    ...base('ended', { id: PRIYA, isHost: false, isSubject: false, isSpectator: false, submitted: false }, 7),
    room: { ...base('ended', null).room, rematchCode: 'NEXT2' },
    players: endedPlayers,
    final: FINAL,
  },
} satisfies Record<string, RoomState>;

export type FixtureKey = keyof typeof FIXTURES;

export function getFixture(key: string): RoomState | null {
  return (FIXTURES as Record<string, RoomState>)[key] ?? null;
}
