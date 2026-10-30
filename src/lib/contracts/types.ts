// FROZEN CONTRACT (contracts-v1). Builders import, never edit. Source: docs/MASTER_PLAN.md §6.1
export type ModeId = 'hot_seat' | 'pitch_battle' | 'herd' | 'most_likely' | 'mind_reader' | 'turing' | 'bluff';
export type Family = 'write_vote' | 'herd' | 'pick_player' | 'predict';
export type Phase = 'intro' | 'answer' | 'vote' | 'reveal' | 'done';
export type Spice = 0 | 1 | 2;
export type PackId = 'party' | 'hacker_house' | 'trip' | 'campus';
export type PresetId = 'party_mix' | 'hacker_house' | 'trip' | 'campus';

export interface RoomSettings {
  preset: PresetId;
  playlist: ModeId[];
  rounds: 5 | 8 | 12 | 20;
  pack: PackId;
  spice: Spice;
  vibe?: string;                 // "6 SST juniors on a Goa trip, cricket + hackathons"
  anchor: boolean;               // P1
}

export interface Question {
  id: string;
  mode: ModeId;
  text: string;                  // may contain {subject} / {random}
  spice: Spice;
  pack: PackId | 'ai';
  truth?: string;                // bluff only, server-only
}

export interface PublicPlayer {
  id: string; nickname: string; avatar: string; score: number;
  isHost: boolean; isBot: boolean; online: boolean; hasCow: boolean;
}

export interface BallotItem { id: string; text: string; }

export type RevealPayload =
  | { kind: 'write_vote'; entries: { id: string; text: string; authorId: string | 'ai' | 'truth';
      voterIds: string[]; isAI?: boolean; isTruth?: boolean; seatPick?: boolean; removed?: boolean }[] }
  | { kind: 'herd'; clusters: { label: string; memberIds: string[]; answers: string[] }[];
      majorityLabel: string | null; cowTo: string | null }
  | { kind: 'pick_player'; tally: { playerId: string; voterIds: string[] }[]; titleTo: string[] }
  | { kind: 'predict'; yesPct: number; avgGuess: number;
      perPlayer: { playerId: string; choice: 'yes' | 'no'; guess: number; points: number }[] };

export interface RoundResults {
  deltas: Record<string, number>;
  reveal: RevealPayload;
  hostLine?: string;
}

export interface PublicRound {
  id: string; idx: number; mode: ModeId; family: Family; phase: Phase;
  phaseEndsAt: string | null;
  question: { text: string; subjectId?: string };   // already templated with names
  submittedIds: string[];                           // who has submitted in current phase
  ballot?: BallotItem[];
  results?: RoundResults;
  commitRoot?: string; anchorTx?: string;
}

export interface MeState {
  id: string; isHost: boolean; isSubject: boolean; isSpectator: boolean;
  submitted: boolean;            // submitted in current phase
  ownBallotId?: string;          // to disable voting own entry
}

export interface Award { id: string; title: string; emoji: string; playerId: string; reason: string; }

export interface FinalResults {
  standings: { playerId: string; score: number; rank: number }[];
  winnerId: string; awards: Award[]; wrapLine?: string;
}

export interface RoomState {
  version: number;
  serverNow: string;
  room: { code: string; status: 'lobby' | 'playing' | 'ended'; hostId: string;
          settings: RoomSettings; roundIdx: number; totalRounds: number;
          rematchCode?: string };
  players: PublicPlayer[];
  round: PublicRound | null;
  me: MeState | null;            // null if requester not in room
  final?: FinalResults;
}

export type SubmitBody =
  | { roundId: string; kind: 'answer'; text: string }                           // write_vote, herd
  | { roundId: string; kind: 'answer'; choice: 'yes' | 'no'; guess: number }    // predict
  | { roundId: string; kind: 'vote'; ballotId: string }                         // write_vote
  | { roundId: string; kind: 'vote'; playerId: string };                        // pick_player

export interface ApiError { error: { code: ErrorCode; message: string } }
export type ErrorCode =
  | 'UNAUTHENTICATED' | 'ROOM_NOT_FOUND' | 'NOT_IN_ROOM' | 'NOT_HOST' | 'BAD_PHASE'
  | 'ALREADY_SUBMITTED' | 'INVALID_INPUT' | 'MODERATED' | 'ROOM_FULL' | 'NOT_ADULT' | 'INTERNAL';

/** A SubmitBody without its roundId (what a bot or the UI decides before it knows the round). */
export type SubmitAction = SubmitBody extends infer T ? (T extends { roundId: string } ? Omit<T, 'roundId'> : never) : never;
