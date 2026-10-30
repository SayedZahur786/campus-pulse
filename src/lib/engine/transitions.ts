// OWNER: S1. Server-authoritative phase machine: startGame, submit, advance, nextRoundOrEnd.
//
// Concurrency model: every transition runs in one transaction that first *claims* the round with
// `select ... where id=$1 and phase=$2 for no key update skip locked` and then does the conditional
// `update rounds set phase=... where id=$1 and phase=$2`. Concurrent /advance calls, the lazy advance in
// /state and the auto-advance after the last submit therefore race safely: exactly one wins, the rest get
// `advanced: false` without blocking. AI calls are always wrapped in withTimeout, so a slow AI can never stall a phase.
import 'server-only';
import { randomBytes } from 'node:crypto';
import { customAlphabet } from 'nanoid';
import * as ai from '@/lib/ai';
import * as chain from '@/lib/chain';
import { AppError } from '@/lib/contracts/api';
import {
  ADVANCE_GRACE_MS, AI_HOSTLINE_TIMEOUT_MS, AI_TIMEOUT_MS, HOSTLINE_MAX, LAST_SEEN_THROTTLE_MS, MIN_PLAYERS, TURING_AI_COUNT,
} from '@/lib/contracts/constants';
import { MODES } from '@/lib/contracts/modes';
import type {
  BallotItem, Family, ModeId, Phase, PublicPlayer, Question, RoundResults, SubmitAction, SubmitBody,
} from '@/lib/contracts/types';
import { tx, db, type Queryable } from '@/lib/server/db';
import { bumpAndBroadcast } from '@/lib/server/broadcast';
import { computeFinal } from './awards';
import { defer } from './defer';
import * as herd from './families/herd';
import * as pickPlayer from './families/pickPlayer';
import * as predict from './families/predict';
import * as writeVote from './families/writeVote';
import { behaviour, kindForPhase, nextPhase, phaseSeconds } from './modes';
import * as repo from './repo';
import type { PlanItem, PlayerRow, RoomRow, RoundRow } from './repo';
import { mergeStats, type ScoreResult } from './types';
import { normalize, seededRng, templateQuestion, withTimeout } from './util';

/** Submissions arriving this long after phase_ends_at are rejected (network latency allowance). */
const SUBMIT_GRACE_MS = 1_500;
const ANCHOR_TIMEOUT_MS = 30_000;
const DEFAULT_CHAIN_ID = 84532; // Base Sepolia

const ballotId = customAlphabet('abcdefghijkmnpqrstuvwxyz23456789', 8);
const BOT_TEXTS = ['Maggi', 'chai', 'sleep', 'debugging', 'biryani', 'vada pav', 'one more episode', 'ship it'];

type Effect = () => void;

// ---------- helpers ----------

/** Players taking part in `round`: joined before it was created (later joiners spectate). */
export function participantsOf(players: PlayerRow[], round: Pick<RoundRow, 'created_at'>): PlayerRow[] {
  const created = new Date(round.created_at).getTime();
  return players.filter((p) => new Date(p.joined_at).getTime() < created);
}

/** §3.1 required submitters for a phase: participating, not kicked, online (bots always count). */
export function requiredSubmitters(players: PlayerRow[], round: Pick<RoundRow, 'created_at' | 'mode' | 'question'>,
  phase: Phase, now: Date): PlayerRow[] {
  return participantsOf(players, round).filter((p) => {
    if (!repo.isOnline(p, now)) return false;
    if (phase === 'answer' && MODES[round.mode].needsSubject && p.user_id === round.question.subjectId) return false;
    return true;
  });
}

/**
 * Everyone required has submitted. Needs at least one online human in the round: if every human is offline
 * the phase runs on its timer instead of racing through on bot submissions alone.
 */
async function allRequiredSubmitted(c: Queryable, round: RoundRow, players: PlayerRow[], now: Date): Promise<boolean> {
  const kind = kindForPhase(round.phase);
  if (!kind) return false;
  if (!participantsOf(players, round).some((p) => !p.is_bot && repo.isOnline(p, now))) return false;
  const required = requiredSubmitters(players, round, round.phase, now);
  const submitted = new Set(await repo.getSubmitterIds(round.id, kind, c));
  return required.every((p) => submitted.has(p.user_id));
}

function publicPlayers(players: PlayerRow[], room: RoomRow, deltas: Record<string, number> = {}): PublicPlayer[] {
  return players.map((p) => ({ ...repo.toPublicPlayer(p, room.host_id, room.db_now), score: p.score + (deltas[p.user_id] ?? 0) }));
}

/** Question text with {subject}/{random} filled in (stable per round). */
export function questionText(round: Pick<RoundRow, 'id' | 'question'>, players: Pick<PlayerRow, 'user_id' | 'nickname'>[]): string {
  const subject = players.find((p) => p.user_id === round.question.subjectId);
  const others = players.filter((p) => p.user_id !== round.question.subjectId);
  const random = others.length ? others[Math.floor(seededRng(round.id)() * others.length)] : undefined;
  return templateQuestion(round.question.text, { subjectName: subject?.nickname, randomName: random?.nickname });
}

function newSalt(): string {
  return randomBytes(16).toString('hex');
}

async function insertWithCommit(c: Queryable, roundId: string, userId: string, kind: 'answer' | 'vote',
  payload: Record<string, unknown>, phase: Phase): Promise<'ok' | 'duplicate' | 'phase'> {
  const salt = newSalt();
  const commitHash = chain.commitHash({ roundId, userId, kind, payload, salt });
  return repo.insertSubmission(c, { roundId, userId, kind, payload, salt, commitHash, phase });
}

function safeQuickModerate(text: string): boolean {
  try {
    return ai.quickModerate(text);
  } catch (e) {
    console.warn('[engine] quickModerate threw, allowing:', (e as Error).message);
    return true;
  }
}

// ---------- validation shared by humans and bots ----------

interface ValidateCtx {
  round: RoundRow;
  userId: string;
  playerIds: string[];
}

/** Validate an action for the round's current phase. Returns the payload to store, or throws AppError. */
export function validateAction(action: SubmitAction, ctx: ValidateCtx): Record<string, unknown> {
  const { round, userId } = ctx;
  const family: Family = MODES[round.mode].family;
  const kind = kindForPhase(round.phase);
  if (!kind || action.kind !== kind) throw new AppError('BAD_PHASE', `Not accepting ${action.kind}s right now`);

  if (action.kind === 'answer') {
    if (family === 'predict') {
      if (!('choice' in action)) throw new AppError('INVALID_INPUT', 'Pick yes or no');
      return predict.validateAnswer(action.choice, action.guess);
    }
    if (!('text' in action)) throw new AppError('INVALID_INPUT', 'Write an answer');
    const text = family === 'herd'
      ? herd.validateAnswer(action.text)
      : writeVote.validateAnswer(round.mode, action.text, { userId, subjectId: round.question.subjectId, truth: round.question.truth });
    return { text };
  }
  if (family === 'pick_player') {
    if (!('playerId' in action)) throw new AppError('INVALID_INPUT', 'Pick a player');
    pickPlayer.validateVote(action.playerId, { userId, playerIds: ctx.playerIds });
    return { playerId: action.playerId };
  }
  if (!('ballotId' in action)) throw new AppError('INVALID_INPUT', 'Pick an answer');
  writeVote.validateVote(action.ballotId, { userId, entries: round.ballot_private ?? [] });
  return { ballotId: action.ballotId };
}

// ---------- bots ----------

function fallbackBotAction(round: RoundRow, botId: string, playerIds: string[], rng: () => number): SubmitAction | null {
  const family = MODES[round.mode].family;
  const pick = <T,>(xs: T[]): T | undefined => xs[Math.floor(rng() * xs.length)];
  if (round.phase === 'vote') {
    if (family === 'pick_player') {
      const id = pick(playerIds.filter((p) => p !== botId));
      return id ? { kind: 'vote', playerId: id } : null;
    }
    const e = pick((round.ballot_private ?? []).filter((x) => x.authorId !== botId && !x.removed));
    return e ? { kind: 'vote', ballotId: e.id } : null;
  }
  if (family === 'predict') return { kind: 'answer', choice: rng() < 0.5 ? 'yes' : 'no', guess: Math.round(rng() * 100) };
  const truth = round.question.truth ? normalize(round.question.truth) : null;
  const max = behaviour(round.mode).maxLen;
  const text = BOT_TEXTS.filter((t) => normalize(t) !== truth && t.length <= max);
  return { kind: 'answer', text: pick(text) ?? 'idk' };
}

/** Every participating bot submits for the round's (new) current phase. Never throws. */
async function runBots(c: Queryable, room: RoomRow, round: RoundRow, players: PlayerRow[]): Promise<void> {
  const participants = participantsOf(players, round);
  const bots = participants.filter((p) => p.is_bot);
  if (!bots.length) return;
  const family = MODES[round.mode].family;
  const playerIds = players.map((p) => p.user_id);
  const pub = publicPlayers(players, room);
  const text = questionText(round, players);
  const rng = seededRng(`${round.id}:${round.phase}`);

  const actions = await Promise.all(bots.map(async (bot) => {
    if (round.phase === 'answer' && MODES[round.mode].needsSubject && bot.user_id === round.question.subjectId) return null;
    const fallback = fallbackBotAction(round, bot.user_id, playerIds, rng);
    const ballot: BallotItem[] | undefined = round.phase === 'vote'
      ? (round.ballot_private ?? []).filter((e) => e.authorId !== bot.user_id && !e.removed).map((e) => ({ id: e.id, text: e.text }))
      : undefined;
    if (round.phase === 'vote' && family !== 'pick_player' && !ballot?.length) return null;
    const proposed = await withTimeout<SubmitAction | null>(
      () => ai.botSubmit({ family, phase: round.phase, question: text, ballot, players: pub, selfId: bot.user_id }),
      AI_TIMEOUT_MS, fallback, 'botSubmit',
    );
    for (const action of [proposed, fallback]) {
      if (!action) continue;
      try {
        const payload = validateAction(action, { round, userId: bot.user_id, playerIds });
        return { bot, kind: action.kind, payload };
      } catch {
        // invalid AI choice → try the deterministic fallback
      }
    }
    return null;
  }));

  for (const a of actions) {
    if (!a) continue;
    await insertWithCommit(c, round.id, a.bot.user_id, a.kind, a.payload, round.phase);
  }
}

// ---------- transitions ----------

export interface AdvanceOpts { force?: boolean }

/**
 * Advance `roundId` out of `fromPhase`. Idempotent and race-safe; returns whether *this* call advanced.
 * Without `force` it requires the timer to be up (500ms grace) or every required player to have submitted.
 * (Host-only checks for `force` live in the route.)
 */
export async function advance(roundId: string, fromPhase: Phase, opts: AdvanceOpts = {}, depth = 0): Promise<boolean> {
  const effects: Effect[] = [];
  const room = await tx(async (c) => {
    const claimed = await repo.claimRound(c, roundId, fromPhase, ADVANCE_GRACE_MS);
    if (!claimed) return null;
    const { time_up: timeUp, ...round } = claimed;
    const room = await repo.getRoomById(round.room_id, c);
    if (!room || room.status !== 'playing' || room.round_idx !== round.idx) return null;
    const players = await repo.getPlayers(room.id, c);
    if (!opts.force && !timeUp && !(await allRequiredSubmitted(c, round, players, room.db_now))) return null;
    await runTransition(c, room, round, players, effects);
    return room;
  });
  if (!room) return false;
  await bumpAndBroadcast(room.id, room.code);
  for (const e of effects) e();
  await autoAdvance(roundId, depth);
  return true;
}

/**
 * After a transition, bots may already have covered every required submission (e.g. the only human is in the
 * Hot Seat). Re-check once per phase so the room doesn't sit on a full timer. Bounded by the phase count.
 */
async function autoAdvance(roundId: string, depth: number): Promise<void> {
  if (depth >= 4) return;
  try {
    const round = await repo.getRound(roundId);
    if (!round || !kindForPhase(round.phase)) return;
    const room = await repo.getRoomById(round.room_id);
    if (!room || room.status !== 'playing') return;
    const players = await repo.getPlayers(room.id);
    if (await allRequiredSubmitted(db(), round, players, room.db_now)) await advance(round.id, round.phase, {}, depth + 1);
  } catch (e) {
    console.error('[engine] auto-advance check failed', (e as Error).message);
  }
}

async function runTransition(c: Queryable, room: RoomRow, round: RoundRow, players: PlayerRow[], effects: Effect[]): Promise<void> {
  const from = round.phase;
  const to = nextPhase(round.mode, from);
  if (from === 'reveal' || to === 'done') {
    if (!(await repo.transitionPhase(c, round.id, from, 'done', 0))) throw new Error('lost transition race');
    await nextRoundOrEnd(c, room, round, players, effects);
    return;
  }
  if (from === 'intro') {
    if (!(await repo.transitionPhase(c, round.id, from, to, phaseSeconds(round.mode, to)))) throw new Error('lost transition race');
    await runBots(c, room, { ...round, phase: to }, players);
    return;
  }
  if (from === 'answer' && to === 'vote') {
    await openVote(c, room, round, players, effects);
    return;
  }
  if (to === 'reveal') {
    await reveal(c, room, round, players, effects);
    return;
  }
  throw new Error(`no transition ${round.mode}:${from}->${to}`);
}

/** write_vote answer → vote: moderate, inject (Turing) / add truth (Bluff), build ballot, bots vote. */
async function openVote(c: Queryable, room: RoomRow, round: RoundRow, players: PlayerRow[], effects: Effect[]): Promise<void> {
  const b = behaviour(round.mode);
  const answers = await repo.getSubmissions(round.id, 'answer', c);
  const texts = answers.map((a) => String(a.payload.text ?? ''));

  const fallbackMod = texts.map(safeQuickModerate);
  const mod = texts.length
    ? await withTimeout(() => ai.moderateBatch(texts), AI_TIMEOUT_MS, fallbackMod, 'moderateBatch')
    : [];
  const allowed = texts.map((_, i) => (Array.isArray(mod) && typeof mod[i] === 'boolean' ? mod[i] : fallbackMod[i]));
  await repo.flagSubmissions(c, answers.filter((_, i) => !allowed[i]).map((a) => a.id));

  let injected: string[] = [];
  if (b.injectAI && texts.length) {
    const count = TURING_AI_COUNT(participantsOf(players, round).filter((p) => !p.is_bot).length);
    const fallback = Array.from({ length: count }, (_, n) => (n === 0 ? 'idk honestly' : `honestly idk ${n + 1}`));
    const got = await withTimeout(
      () => ai.injectAnswers({ question: { ...round.question, text: questionText(round, players) }, humanAnswers: texts, count }),
      AI_TIMEOUT_MS, fallback, 'injectAnswers',
    );
    injected = (Array.isArray(got) ? got : [])
      .filter((t): t is string => typeof t === 'string' && t.trim().length > 0)
      .map((t) => [...t.trim()].slice(0, b.maxLen).join(''))
      .slice(0, count);
    while (injected.length < count) injected.push(fallback[injected.length]);
  }
  const truth = b.addTruth && texts.length ? round.question.truth?.trim() || undefined : undefined;

  const { ballot, priv } = writeVote.buildBallot({
    answers: answers.map((a, i) => ({ userId: a.user_id, text: texts[i], flagged: !allowed[i] })),
    injected, truth, rng: seededRng(round.id), makeId: () => ballotId(),
  });

  const ok = await repo.transitionPhase(c, round.id, 'answer', 'vote', phaseSeconds(round.mode, 'vote'), { ballot, ballotPrivate: priv });
  if (!ok) throw new Error('lost transition race');
  const voting: RoundRow = { ...round, phase: 'vote', ballot, ballot_private: priv };
  if (!priv.some((e) => !e.removed)) {
    // Nothing to vote on (nobody answered / everything removed): straight to reveal.
    await reveal(c, room, voting, players, effects);
    return;
  }
  await runBots(c, room, voting, players);
}

/** Any family → reveal: score, apply deltas/stats/cow, commit root, then host line + anchor after the response. */
async function reveal(c: Queryable, room: RoomRow, round: RoundRow, players: PlayerRow[], effects: Effect[]): Promise<void> {
  const family = MODES[round.mode].family;
  const participantIds = participantsOf(players, round).map((p) => p.user_id);
  let result: ScoreResult;

  if (family === 'write_vote') {
    const votes = (await repo.getSubmissions(round.id, 'vote', c)).map((s) => ({ userId: s.user_id, ballotId: String(s.payload.ballotId) }));
    result = writeVote.score({
      mode: round.mode, entries: round.ballot_private ?? [], votes, subjectId: round.question.subjectId, playerIds: participantIds,
    });
  } else if (family === 'herd') {
    const subs = await repo.getSubmissions(round.id, 'answer', c);
    const all = subs.map((s) => ({ userId: s.user_id, text: String(s.payload.text ?? '') }));
    const fallbackMod = all.map((a) => safeQuickModerate(a.text));
    const mod = all.length ? await withTimeout(() => ai.moderateBatch(all.map((a) => a.text)), AI_TIMEOUT_MS, fallbackMod, 'moderateBatch(herd)') : [];
    const allowed = all.map((_, i) => (Array.isArray(mod) && typeof mod[i] === 'boolean' ? mod[i] : fallbackMod[i]));
    await repo.flagSubmissions(c, subs.filter((_, i) => !allowed[i]).map((s) => s.id));
    const answers = all.filter((_, i) => allowed[i]);
    const raw = answers.length
      ? await withTimeout(() => ai.clusterAnswers(answers), AI_TIMEOUT_MS, herd.fallbackClusters(answers), 'clusterAnswers')
      : [];
    result = herd.score(herd.repairClusters(answers, Array.isArray(raw) ? raw : null), participantIds);
  } else if (family === 'pick_player') {
    const votes = (await repo.getSubmissions(round.id, 'vote', c)).map((s) => ({ userId: s.user_id, playerId: String(s.payload.playerId) }));
    result = pickPlayer.score(votes, players.map((p) => p.user_id));
    for (const id of players.map((p) => p.user_id)) if (!participantIds.includes(id) && !result.deltas[id]) delete result.deltas[id];
  } else {
    const answers = (await repo.getSubmissions(round.id, 'answer', c)).map((s) => ({
      userId: s.user_id, choice: s.payload.choice === 'yes' ? 'yes' as const : 'no' as const, guess: Number(s.payload.guess) || 0,
    }));
    result = predict.score(answers, participantIds);
  }

  const touched = new Set([...Object.keys(result.deltas), ...Object.keys(result.stats)]);
  await repo.applyDeltas(c, room.id, players.filter((p) => touched.has(p.user_id)).map((p) => ({
    userId: p.user_id, delta: result.deltas[p.user_id] ?? 0, stats: mergeStats(p.stats ?? {}, result.stats[p.user_id] ?? {}),
  })));
  if (result.cowTo) await repo.setCow(c, room.id, result.cowTo);

  const leaves = (await repo.getSubmissions(round.id, undefined, c)).map((s) => s.commit_hash);
  let root: string | undefined;
  try {
    root = leaves.length ? chain.computeRoot(leaves).root : undefined;
  } catch (e) {
    console.error('[engine] computeRoot failed', (e as Error).message);
  }

  const results: RoundResults = { deltas: result.deltas, reveal: result.reveal };
  const ok = await repo.transitionPhase(c, round.id, round.phase, 'reveal', phaseSeconds(round.mode, 'reveal'), { results, commitRoot: root });
  if (!ok) throw new Error('lost transition race');

  const after = publicPlayers(players, room, result.deltas).map((p) => (result.cowTo ? { ...p, hasCow: p.id === result.cowTo } : p));
  const text = questionText(round, players);
  effects.push(() => defer('hostLine', async () => {
    const line = await withTimeout(() => ai.hostLine({ mode: round.mode, question: text, reveal: result.reveal, players: after }),
      AI_HOSTLINE_TIMEOUT_MS, '', 'hostLine');
    const clean = typeof line === 'string' ? [...line.trim()].slice(0, HOSTLINE_MAX).join('') : '';
    if (!clean) return;
    await repo.setHostLine(round.id, clean);
    await bumpAndBroadcast(room.id, room.code);
  }));

  if (root && room.settings.anchor && process.env.ANCHOR_ENABLED === 'true') {
    const anchoredRoot = root;
    effects.push(() => defer('anchor', async () => {
      const { txHash } = await withTimeout(
        () => chain.anchorRoot({ roundId: round.id, roomId: room.id, roundIdx: round.idx, root: anchoredRoot, leaves }),
        ANCHOR_TIMEOUT_MS, {} as { txHash?: string }, 'anchorRoot',
      );
      if (!txHash) return;
      await repo.setAnchor({ roundId: round.id, root: anchoredRoot, leaves, txHash,
        chainId: Number(process.env.ANCHOR_CHAIN_ID ?? DEFAULT_CHAIN_ID) || DEFAULT_CHAIN_ID });
      await bumpAndBroadcast(room.id, room.code);
    }));
  }
}

/** Subject for a needsSubject round: the planned one if still here, else the active player who sat least. */
function resolveSubject(item: PlanItem, players: PlayerRow[], plan: PlanItem[], idx: number): string | undefined {
  if (!MODES[item.mode].needsSubject) return undefined;
  if (item.subjectId && players.some((p) => p.user_id === item.subjectId)) return item.subjectId;
  const humans = players.filter((p) => !p.is_bot);
  const pool = humans.length ? humans : players;
  if (!pool.length) return undefined;
  const sat = (id: string) => plan.slice(0, idx).filter((x) => x.subjectId === id).length;
  return [...pool].sort((a, z) => sat(a.user_id) - sat(z.user_id))[0].user_id;
}

async function createRound(c: Queryable, room: RoomRow, idx: number, plan: PlanItem[], players: PlayerRow[]): Promise<RoundRow> {
  const item = plan[idx];
  const subjectId = resolveSubject(item, players, plan, idx);
  return repo.insertRound(c, {
    roomId: room.id, idx, mode: item.mode, phase: 'intro', seconds: phaseSeconds(item.mode, 'intro'),
    question: { ...item.question, mode: item.mode, ...(subjectId ? { subjectId } : {}) },
  });
}

/** After a round is done: create the next round from rooms.plan, or end the game with FinalResults. */
export async function nextRoundOrEnd(c: Queryable, room: RoomRow, round: RoundRow, players: PlayerRow[], effects: Effect[]): Promise<void> {
  const plan = room.plan ?? [];
  const next = round.idx + 1;
  if (next < plan.length) {
    await createRound(c, room, next, plan, players);
    await repo.setRoundIdx(c, room.id, next);
    return;
  }
  const final = computeFinal(players.map((p) => ({
    id: p.user_id, nickname: p.nickname, score: p.score, hasCow: p.has_cow,
    joinedAt: new Date(p.joined_at).getTime(), stats: p.stats ?? {},
  })));
  await repo.markEnded(c, room.id, final);
  const pub = publicPlayers(players, room);
  effects.push(() => defer('wrapLine', async () => {
    const line = await withTimeout(() => ai.wrapLine({ final, players: pub }), AI_HOSTLINE_TIMEOUT_MS, '', 'wrapLine');
    const clean = typeof line === 'string' ? line.trim().slice(0, 280) : '';
    if (!clean) return;
    await repo.patchFinal(room.id, { wrapLine: clean });
    await bumpAndBroadcast(room.id, room.code);
  }));
}

// ---------- start ----------

function sanitizePlan(raw: unknown, players: PlayerRow[]): PlanItem[] {
  if (!Array.isArray(raw)) return [];
  const ids = new Set(players.map((p) => p.user_id));
  return raw.flatMap((x): PlanItem[] => {
    const item = x as Partial<PlanItem> | null;
    const mode = item?.mode as ModeId | undefined;
    const question = item?.question as Question | undefined;
    if (!mode || !(mode in MODES) || !question || typeof question.text !== 'string' || !question.text.trim()) return [];
    return [{ mode, question: { ...question, mode }, ...(item?.subjectId && ids.has(item.subjectId) ? { subjectId: item.subjectId } : {}) }];
  });
}

/**
 * lobby → playing: build the plan with ai.pickQuestions and create round 0 in intro.
 * `opts.plan` overrides the picked plan (tests / scripted games).
 */
export async function startGame(roomId: string, opts: { plan?: PlanItem[] } = {}): Promise<void> {
  const room = await tx(async (c) => {
    const room = await repo.getRoomById(roomId, c, true);
    if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found');
    if (room.status !== 'lobby') throw new AppError('BAD_PHASE', 'Game already started');
    const players = await repo.getPlayers(room.id, c);
    if (players.length < MIN_PLAYERS) throw new AppError('INVALID_INPUT', `Need at least ${MIN_PLAYERS} players (add a Chai Bot)`);

    let raw: unknown = opts.plan;
    if (!raw) {
      try {
        raw = ai.pickQuestions({
          settings: room.settings, players: publicPlayers(players, room),
          generated: room.generated ?? undefined, count: room.settings.rounds,
          rng: ai.seededRng(room.id),
        });
      } catch (e) {
        console.error('[engine] pickQuestions failed', (e as Error).message);
        throw new AppError('INTERNAL', "Couldn't pick questions, try again");
      }
    }
    const plan = sanitizePlan(raw, players);
    if (!plan.length) throw new AppError('INTERNAL', 'No questions available for this playlist');
    // Fill missing subjects up front so the plan reflects the real seat rotation.
    plan.forEach((item, i) => {
      const s = resolveSubject(item, players, plan, i);
      if (s) item.subjectId = s;
    });
    if (!(await repo.markPlaying(c, room.id, plan))) throw new AppError('BAD_PHASE', 'Game already started');
    await createRound(c, { ...room, plan }, 0, plan, players);
    return room;
  });
  await bumpAndBroadcast(room.id, room.code);
}

// ---------- submit ----------

/** Validate and store a player's submission; auto-advances when every required player is in. */
export async function submit(code: string, userId: string, body: SubmitBody): Promise<void> {
  const room = await repo.getRoomByCode(code);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found');
  const players = await repo.getPlayers(room.id);
  const me = players.find((p) => p.user_id === userId);
  if (!me) throw new AppError('NOT_IN_ROOM', 'Join the room first');
  if (room.status !== 'playing') throw new AppError('BAD_PHASE', 'The game is not running');
  const round = await repo.getRoundByIdx(room.id, room.round_idx);
  if (!round || round.id !== body.roundId) throw new AppError('BAD_PHASE', 'That round is over');
  if (new Date(me.joined_at) >= new Date(round.created_at)) {
    throw new AppError('BAD_PHASE', "You're spectating this round, you're in from the next one");
  }
  if (round.phase_ends_at && room.db_now.getTime() > new Date(round.phase_ends_at).getTime() + SUBMIT_GRACE_MS) {
    throw new AppError('BAD_PHASE', "Time's up");
  }

  const { roundId: _roundId, ...action } = body;
  const payload = validateAction(action as SubmitAction, { round, userId, playerIds: players.map((p) => p.user_id) });
  if (typeof payload.text === 'string' && !safeQuickModerate(payload.text)) {
    throw new AppError('MODERATED', 'Too spicy, try again');
  }

  const res = await insertWithCommit(db(), round.id, userId, body.kind, payload, round.phase);
  if (res === 'duplicate') throw new AppError('ALREADY_SUBMITTED', 'Already locked in');
  if (res === 'phase') throw new AppError('BAD_PHASE', 'Too late, the phase moved on');
  await bumpAndBroadcast(room.id, room.code);

  try {
    // A submission proves the player is here: refresh their heartbeat so they count as online.
    await repo.touchLastSeen(room.id, userId, LAST_SEEN_THROTTLE_MS);
    me.last_seen = room.db_now;
    if (await allRequiredSubmitted(db(), round, players, room.db_now)) await advance(round.id, round.phase);
  } catch (e) {
    // The submission is stored; the timer / next poll will advance the phase.
    console.error('[engine] auto-advance failed', (e as Error).message);
  }
}
