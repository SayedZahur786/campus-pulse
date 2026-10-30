// OWNER: S1. Every DB read/write the engine does. Parameterised SQL only, via `db()` / `tx()` (CLAUDE.md deviation 1).
import 'server-only';
import { db, type Queryable } from '@/lib/server/db';
import { ONLINE_WINDOW_MS } from '@/lib/contracts/constants';
import type { FinalResults, ModeId, Phase, PublicPlayer, Question, RoomSettings, RoundResults, BallotItem } from '@/lib/contracts/types';
import type { PlayerStats, PrivateEntry } from './types';

export interface PlanItem { mode: ModeId; question: Question; subjectId?: string }

/** rooms.final as stored: FinalResults plus the rematch pointer (stripped before it reaches clients). */
export type StoredFinal = FinalResults & { rematchCode?: string };

export interface RoomRow {
  id: string;
  code: string;
  host_id: string;
  status: 'lobby' | 'playing' | 'ended';
  settings: RoomSettings;
  plan: PlanItem[] | null;
  generated: Question[] | null;
  round_idx: number;
  version: number;
  final: StoredFinal | null;
  created_at: Date;
  /** DB clock (clock_timestamp()) when the row was read: the single time source for timers. */
  db_now: Date;
}

export interface PlayerRow {
  room_id: string;
  user_id: string;
  nickname: string;
  avatar: string;
  facts: Record<string, string>;
  is_host: boolean;
  is_bot: boolean;
  score: number;
  has_cow: boolean;
  stats: PlayerStats;
  kicked: boolean;
  last_seen: Date;
  joined_at: Date;
}

export type StoredQuestion = Question & { subjectId?: string };

export interface RoundRow {
  id: string;
  room_id: string;
  idx: number;
  mode: ModeId;
  phase: Phase;
  phase_ends_at: Date | null;
  question: StoredQuestion;
  ballot: BallotItem[] | null;
  ballot_private: PrivateEntry[] | null;
  results: RoundResults | null;
  commit_root: string | null;
  anchor_tx: string | null;
  created_at: Date;
}

export interface SubmissionRow {
  id: string;
  round_id: string;
  user_id: string;
  kind: 'answer' | 'vote';
  payload: Record<string, unknown>;
  salt: string;
  commit_hash: string;
  flagged: boolean;
  created_at: Date;
}

const q = (c?: Queryable): Queryable => c ?? db();
const json = (v: unknown) => JSON.stringify(v);

// ---------- rooms ----------

const ROOM_COLS = 'id, code, host_id, status, settings, plan, generated, round_idx, version, final, created_at, clock_timestamp() as db_now';

export async function getRoomByCode(code: string, c?: Queryable): Promise<RoomRow | null> {
  const { rows } = await q(c).query<RoomRow>(`select ${ROOM_COLS} from rooms where code = $1`, [code.trim().toUpperCase()]);
  return rows[0] ?? null;
}

export async function getRoomById(id: string, c?: Queryable, lock = false): Promise<RoomRow | null> {
  const { rows } = await q(c).query<RoomRow>(`select ${ROOM_COLS} from rooms where id = $1${lock ? ' for update' : ''}`, [id]);
  return rows[0] ?? null;
}

/** Insert a room. Returns null on a code collision so the caller can retry. */
export async function insertRoom(c: Queryable, r: { code: string; hostId: string; settings: RoomSettings }): Promise<RoomRow | null> {
  const { rows } = await c.query<RoomRow>(
    `insert into rooms (code, host_id, settings) values ($1, $2, $3)
     on conflict (code) do nothing returning ${ROOM_COLS}`,
    [r.code, r.hostId, json(r.settings)],
  );
  return rows[0] ?? null;
}

export async function updateSettings(c: Queryable, roomId: string, settings: RoomSettings): Promise<boolean> {
  const r = await c.query(`update rooms set settings = $2 where id = $1 and status = 'lobby'`, [roomId, json(settings)]);
  return (r.rowCount ?? 0) > 0;
}

export async function setGenerated(roomId: string, generated: Question[], settings: RoomSettings, c?: Queryable): Promise<void> {
  await q(c).query(`update rooms set generated = $2, settings = $3 where id = $1`, [roomId, json(generated), json(settings)]);
}

/** lobby → playing. Conditional, so a double-tapped Start creates only one game. */
export async function markPlaying(c: Queryable, roomId: string, plan: PlanItem[]): Promise<boolean> {
  const r = await c.query(
    `update rooms set status = 'playing', plan = $2, round_idx = 0 where id = $1 and status = 'lobby'`,
    [roomId, json(plan)],
  );
  return (r.rowCount ?? 0) > 0;
}

export async function setRoundIdx(c: Queryable, roomId: string, idx: number): Promise<void> {
  await c.query(`update rooms set round_idx = $2 where id = $1`, [roomId, idx]);
}

export async function markEnded(c: Queryable, roomId: string, final: StoredFinal): Promise<void> {
  await c.query(`update rooms set status = 'ended', final = $2, ended_at = now() where id = $1`, [roomId, json(final)]);
}

/** Merge keys into rooms.final (used for wrapLine and rematchCode). */
export async function patchFinal(roomId: string, patch: Partial<StoredFinal>, c?: Queryable): Promise<void> {
  await q(c).query(`update rooms set final = coalesce(final, '{}'::jsonb) || $2::jsonb where id = $1`, [roomId, json(patch)]);
}

// ---------- players ----------

const PLAYER_COLS = 'room_id, user_id, nickname, avatar, facts, is_host, is_bot, score, has_cow, stats, kicked, last_seen, joined_at';

/** Players in join order. Kicked players are excluded unless `includeKicked`. */
export async function getPlayers(roomId: string, c?: Queryable, includeKicked = false): Promise<PlayerRow[]> {
  const { rows } = await q(c).query<PlayerRow>(
    `select ${PLAYER_COLS} from room_players where room_id = $1 ${includeKicked ? '' : 'and not kicked'}
     order by joined_at, user_id`,
    [roomId],
  );
  return rows;
}

export async function getPlayer(roomId: string, userId: string, c?: Queryable): Promise<PlayerRow | null> {
  const { rows } = await q(c).query<PlayerRow>(
    `select ${PLAYER_COLS} from room_players where room_id = $1 and user_id = $2`,
    [roomId, userId],
  );
  return rows[0] ?? null;
}

export async function insertPlayer(c: Queryable, p: {
  roomId: string; userId: string; nickname: string; avatar: string; facts?: Record<string, string>;
  isHost?: boolean; isBot?: boolean;
}): Promise<void> {
  await c.query(
    `insert into room_players (room_id, user_id, nickname, avatar, facts, is_host, is_bot)
     values ($1, $2, $3, $4, $5, $6, $7)`,
    [p.roomId, p.userId, p.nickname, p.avatar, json(p.facts ?? {}), p.isHost ?? false, p.isBot ?? false],
  );
}

export async function updateProfile(c: Queryable, roomId: string, userId: string,
  p: { nickname: string; avatar: string; facts?: Record<string, string> }): Promise<void> {
  await c.query(
    `update room_players set nickname = $3, avatar = $4, facts = coalesce($5, facts), last_seen = now()
     where room_id = $1 and user_id = $2`,
    [roomId, userId, p.nickname, p.avatar, p.facts ? json(p.facts) : null],
  );
}

export async function countActivePlayers(c: Queryable, roomId: string): Promise<number> {
  const { rows } = await c.query<{ n: number }>(`select count(*)::int as n from room_players where room_id = $1 and not kicked`, [roomId]);
  return rows[0]?.n ?? 0;
}

export async function kickPlayer(roomId: string, userId: string, c?: Queryable): Promise<boolean> {
  const r = await q(c).query(
    `update room_players set kicked = true, has_cow = false where room_id = $1 and user_id = $2 and not is_host`,
    [roomId, userId],
  );
  return (r.rowCount ?? 0) > 0;
}

/** Throttled heartbeat: only writes when last_seen is older than `throttleMs`. */
export async function touchLastSeen(roomId: string, userId: string, throttleMs: number): Promise<void> {
  await db().query(
    `update room_players set last_seen = now()
     where room_id = $1 and user_id = $2 and last_seen < now() - make_interval(secs => $3::float8 / 1000)`,
    [roomId, userId, throttleMs],
  );
}

/** Add score deltas and merged stats in one statement per player. */
export async function applyDeltas(c: Queryable, roomId: string, rows: { userId: string; delta: number; stats: PlayerStats }[]): Promise<void> {
  if (!rows.length) return;
  await c.query(
    `update room_players p set score = p.score + x.delta, stats = x.stats
       from jsonb_to_recordset($2::jsonb) as x(user_id uuid, delta int, stats jsonb)
      where p.room_id = $1 and p.user_id = x.user_id`,
    [roomId, json(rows.map((r) => ({ user_id: r.userId, delta: r.delta, stats: r.stats })))],
  );
}

/** Give the pink cow to `userId`; everyone else in the room loses it (one holder at a time). */
export async function setCow(c: Queryable, roomId: string, userId: string): Promise<void> {
  await c.query(`update room_players set has_cow = (user_id = $2) where room_id = $1`, [roomId, userId]);
}

export function isOnline(p: Pick<PlayerRow, 'is_bot' | 'last_seen'>, now: Date): boolean {
  return p.is_bot || now.getTime() - new Date(p.last_seen).getTime() <= ONLINE_WINDOW_MS;
}

export function toPublicPlayer(p: PlayerRow, hostId: string, now: Date): PublicPlayer {
  return {
    id: p.user_id, nickname: p.nickname, avatar: p.avatar, score: p.score,
    isHost: p.user_id === hostId || p.is_host, isBot: p.is_bot, online: isOnline(p, now), hasCow: p.has_cow,
  };
}

// ---------- rounds ----------

const ROUND_COLS = 'id, room_id, idx, mode, phase, phase_ends_at, question, ballot, ballot_private, results, commit_root, anchor_tx, created_at';

export async function getRoundByIdx(roomId: string, idx: number, c?: Queryable): Promise<RoundRow | null> {
  const { rows } = await q(c).query<RoundRow>(`select ${ROUND_COLS} from rounds where room_id = $1 and idx = $2`, [roomId, idx]);
  return rows[0] ?? null;
}

export async function getRound(roundId: string, c?: Queryable): Promise<RoundRow | null> {
  const { rows } = await q(c).query<RoundRow>(`select ${ROUND_COLS} from rounds where id = $1`, [roundId]);
  return rows[0] ?? null;
}

/**
 * Claim a round for a transition. `for no key update skip locked` means:
 *  - a concurrent advancer on the same round gets null immediately (it lost the race, no blocking);
 *  - submission inserts (which take FOR KEY SHARE via the FK) are never blocked.
 * Returns null when the round is not in `fromPhase` (already advanced) or another caller holds it.
 * Also returns `time_up` computed on the DB clock with the 500ms grace.
 */
export async function claimRound(c: Queryable, roundId: string, fromPhase: Phase, graceMs: number):
  Promise<(RoundRow & { time_up: boolean }) | null> {
  const { rows } = await c.query<RoundRow & { time_up: boolean }>(
    `select ${ROUND_COLS},
            (phase_ends_at is not null and clock_timestamp() >= phase_ends_at - make_interval(secs => $3::float8 / 1000)) as time_up
       from rounds where id = $1 and phase = $2
       for no key update skip locked`,
    [roundId, fromPhase, graceMs],
  );
  return rows[0] ?? null;
}

export async function insertRound(c: Queryable, r: {
  roomId: string; idx: number; mode: ModeId; phase: Phase; seconds: number; question: StoredQuestion;
}): Promise<RoundRow> {
  const { rows } = await c.query<RoundRow>(
    `insert into rounds (room_id, idx, mode, phase, phase_ends_at, question, created_at)
     values ($1, $2, $3, $4, clock_timestamp() + make_interval(secs => $5), $6, clock_timestamp())
     returning ${ROUND_COLS}`,
    [r.roomId, r.idx, r.mode, r.phase, r.seconds, json(r.question)],
  );
  return rows[0];
}

/** The conditional phase update: the single source of truth for "who advanced". */
export async function transitionPhase(c: Queryable, roundId: string, from: Phase, to: Phase, seconds: number,
  extra: { ballot?: BallotItem[]; ballotPrivate?: PrivateEntry[]; results?: RoundResults; commitRoot?: string } = {}): Promise<boolean> {
  const r = await c.query(
    `update rounds set phase = $3,
        phase_ends_at = case when $4::int > 0 then clock_timestamp() + make_interval(secs => $4::int) else null end,
        ballot = coalesce($5::jsonb, ballot),
        ballot_private = coalesce($6::jsonb, ballot_private),
        results = coalesce($7::jsonb, results),
        commit_root = coalesce($8, commit_root)
      where id = $1 and phase = $2`,
    [roundId, from, to, seconds,
      extra.ballot ? json(extra.ballot) : null,
      extra.ballotPrivate ? json(extra.ballotPrivate) : null,
      extra.results ? json(extra.results) : null,
      extra.commitRoot ?? null],
  );
  return (r.rowCount ?? 0) > 0;
}

export async function setHostLine(roundId: string, line: string): Promise<void> {
  await db().query(
    `update rounds set results = jsonb_set(results, '{hostLine}', to_jsonb($2::text)) where id = $1 and results is not null`,
    [roundId, line],
  );
}

export async function setAnchor(i: { roundId: string; root: string; leaves: string[]; txHash: string; chainId: number }): Promise<void> {
  await db().query(`update rounds set anchor_tx = $2 where id = $1`, [i.roundId, i.txHash]);
  await db().query(
    `insert into anchors (round_id, root, leaves, tx_hash, chain_id) values ($1, $2, $3, $4, $5)`,
    [i.roundId, i.root, json(i.leaves), i.txHash, i.chainId],
  );
}

// ---------- submissions ----------

const SUB_COLS = 'id, round_id, user_id, kind, payload, salt, commit_hash, flagged, created_at';

export async function getSubmissions(roundId: string, kind?: 'answer' | 'vote', c?: Queryable): Promise<SubmissionRow[]> {
  const { rows } = await q(c).query<SubmissionRow>(
    `select ${SUB_COLS} from submissions where round_id = $1 ${kind ? 'and kind = $2' : ''} order by created_at, user_id`,
    kind ? [roundId, kind] : [roundId],
  );
  return rows;
}

export async function getSubmitterIds(roundId: string, kind: 'answer' | 'vote', c?: Queryable): Promise<string[]> {
  const { rows } = await q(c).query<{ user_id: string }>(
    `select user_id from submissions where round_id = $1 and kind = $2 order by created_at, user_id`,
    [roundId, kind],
  );
  return rows.map((r) => r.user_id);
}

/**
 * Insert a submission only while the round is still in `phase`. Returns 'ok', 'duplicate' or 'phase'
 * (the phase moved on between validation and insert).
 */
export async function insertSubmission(c: Queryable, s: {
  roundId: string; userId: string; kind: 'answer' | 'vote'; payload: unknown; salt: string; commitHash: string;
  phase: Phase; flagged?: boolean;
}): Promise<'ok' | 'duplicate' | 'phase'> {
  const r = await c.query(
    `insert into submissions (round_id, user_id, kind, payload, salt, commit_hash, flagged)
     select $1, $2, $3, $4, $5, $6, $7
      where exists (select 1 from rounds where id = $1 and phase = $8)
     on conflict (round_id, user_id, kind) do nothing`,
    [s.roundId, s.userId, s.kind, json(s.payload), s.salt, s.commitHash, s.flagged ?? false, s.phase],
  );
  if ((r.rowCount ?? 0) > 0) return 'ok';
  const { rows } = await c.query(`select 1 from submissions where round_id = $1 and user_id = $2 and kind = $3`, [s.roundId, s.userId, s.kind]);
  return rows.length ? 'duplicate' : 'phase';
}

export async function flagSubmissions(c: Queryable, ids: string[]): Promise<void> {
  if (!ids.length) return;
  await c.query(`update submissions set flagged = true where id = any($1::uuid[])`, [ids]);
}

// ---------- state snapshot (the /state hot path: one round trip) ----------

export interface Snapshot {
  room: RoomRow;
  round: RoundRow | null;
  players: PlayerRow[];
  submittedIds: string[];
}

const toDate = (v: unknown): Date => (v instanceof Date ? v : new Date(String(v)));

/** Room + current round + active players + current-phase submitter ids in a single query. */
export async function getSnapshot(code: string, c?: Queryable): Promise<Snapshot | null> {
  const { rows } = await q(c).query<{ room: Record<string, unknown> | null; round: Record<string, unknown> | null;
    players: Record<string, unknown>[]; submitted: string[] }>(
    `with r as (select ${ROOM_COLS} from rooms where code = $1),
          rd as (select ${ROUND_COLS} from rounds where room_id = (select id from r) and idx = (select round_idx from r))
     select (select to_jsonb(r) from r) as room,
            (select to_jsonb(rd) from rd) as round,
            (select coalesce(jsonb_agg(to_jsonb(p) order by p.joined_at, p.user_id), '[]'::jsonb)
               from (select ${PLAYER_COLS} from room_players where room_id = (select id from r) and not kicked) p) as players,
            (select coalesce(jsonb_agg(s.user_id order by s.created_at, s.user_id), '[]'::jsonb)
               from submissions s join rd on s.round_id = rd.id
              where s.kind = case rd.phase when 'answer' then 'answer' when 'vote' then 'vote' end) as submitted`,
    [code.trim().toUpperCase()],
  );
  const row = rows[0];
  if (!row?.room) return null;
  const room = { ...row.room, created_at: toDate(row.room.created_at), db_now: toDate(row.room.db_now) } as unknown as RoomRow;
  const round = row.round
    ? ({ ...row.round, created_at: toDate(row.round.created_at),
        phase_ends_at: row.round.phase_ends_at ? toDate(row.round.phase_ends_at) : null } as unknown as RoundRow)
    : null;
  const players = row.players.map((p) => ({ ...p, last_seen: toDate(p.last_seen), joined_at: toDate(p.joined_at) }) as unknown as PlayerRow);
  return { room, round, players, submittedIds: row.submitted };
}

// ---------- cleanup (tests only) ----------

export async function deleteRoom(roomId: string): Promise<void> {
  await db().query(`delete from rooms where id = $1`, [roomId]);
}
