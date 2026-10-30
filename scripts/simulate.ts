// Bots play real games through the HTTP API (docs/MASTER_PLAN.md §9 S6 P0.1). Run `pnpm simulate --help`.
import { config } from 'dotenv';
import type { z } from 'zod';
import type { createRoomBody, joinBody } from '../src/lib/contracts/api';
import type { ApiError, Phase, RoomState, SubmitBody } from '../src/lib/contracts/types';
import { ArgError, USAGE, msUntilPhaseEnd, parseArgs, planAction, profile, progressKey, roomSettings, type SimArgs } from './sim/lib';
import { SessionHandle, loadSession, supabaseEnv, type SessionSource } from './sim/session';

config({ path: '.env.local', quiet: true });

const REQUEST_TIMEOUT_MS = 15_000;
const MAX_NETWORK_FAILURES = 5;
const POLL_MIN_MS = 700;
const POLL_JITTER_MS = 600;
const FAST_REVEAL_MS = 3_000;
const MIN_PLAYERS_FOR_GAME = 3;
const ROOM_STAGGER_MS = 3_000;

const t0 = Date.now();
const stamp = () => `[+${((Date.now() - t0) / 1000).toFixed(1).padStart(6)}s]`;
const log = (msg: string) => console.log(`${stamp()} ${msg}`);
const warn = (msg: string) => console.warn(`${stamp()} WARN ${msg}`);
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Non-2xx response from the API. */
class ApiFailure extends Error {
  constructor(public readonly status: number, public readonly code: string, message: string, public readonly path: string) {
    super(`${status} ${code} on ${path}: ${message}`);
  }
}

/** Ends a room run (stuck phase, 5xx, repeated network failures). */
class RoomFailure extends Error {}

const stats = { requests: 0, errors4xx: 0, errors5xx: 0, network: 0, totalMs: 0, maxMs: 0 };

class Api {
  constructor(private readonly base: string, private readonly session: SessionHandle) {}

  async call<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<T> {
    const started = Date.now();
    stats.requests++;
    let res: Response;
    try {
      res = await fetch(`${this.base}${path}`, {
        method,
        headers: {
          authorization: `Bearer ${await this.session.accessToken()}`,
          ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        },
        body: body !== undefined ? JSON.stringify(body) : undefined,
        signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
      });
    } catch (e) {
      stats.network++;
      throw new ApiFailure(0, 'NETWORK', (e as Error).message, path);
    } finally {
      const ms = Date.now() - started;
      stats.totalMs += ms;
      stats.maxMs = Math.max(stats.maxMs, ms);
    }
    const json = (await res.json().catch(() => null)) as (T & Partial<ApiError>) | null;
    if (!res.ok || !json || json.error) {
      if (res.status >= 500) stats.errors5xx++;
      else stats.errors4xx++;
      throw new ApiFailure(res.status, json?.error?.code ?? 'HTTP', json?.error?.message ?? res.statusText, path);
    }
    return json;
  }
}

const roomPath = (code: string) => `/api/rooms/${encodeURIComponent(code)}`;

interface RoundInfo {
  idx: number;
  id: string;
  mode: string;
  commitRoot?: string;
  anchorTx?: string;
}

/** Shared view of one room: logs phase transitions and detects stalls. */
class RoomMonitor {
  code = '?';
  lastKey = '';
  lastProgressAt = Date.now();
  lastVersion = -1;
  ended: RoomState | null = null;
  failure: Error | null = null;
  readonly rounds = new Map<string, RoundInfo>();
  private lastPhase: { phase: Phase | 'lobby'; at: number } = { phase: 'lobby', at: Date.now() };

  constructor(private readonly label: string) {}

  get done(): boolean {
    return this.ended !== null || this.failure !== null;
  }

  fail(e: Error): void {
    if (this.failure || this.ended) return;
    this.failure = e;
    console.error(`${stamp()} FAIL [${this.label} ${this.code}] ${e.message}`);
  }

  /** Feed every fetched state; out-of-order (older) states are ignored. */
  observe(s: RoomState): void {
    if (s.version < this.lastVersion) return;
    this.lastVersion = s.version;
    const r = s.round;
    if (r) {
      const info = this.rounds.get(r.id) ?? { idx: r.idx, id: r.id, mode: r.mode };
      info.commitRoot = r.commitRoot ?? info.commitRoot;
      info.anchorTx = r.anchorTx ?? info.anchorTx;
      this.rounds.set(r.id, info);
    }
    const key = progressKey(s);
    if (key === this.lastKey) return;
    const now = Date.now();
    const took = ((now - this.lastPhase.at) / 1000).toFixed(1);
    const where = r ? `round ${r.idx + 1}/${s.room.totalRounds} ${r.mode}` : 'lobby';
    const to = s.room.status === 'ended' ? 'ended' : r ? r.phase : s.room.status;
    if (this.lastKey) log(`[${this.code}] ${where}: ${this.lastPhase.phase} -> ${to} (${took}s)${r && r.phase === 'intro' ? ` roundId=${r.id}` : ''}`);
    this.lastKey = key;
    this.lastProgressAt = now;
    this.lastPhase = { phase: s.room.status === 'ended' ? 'done' : (r?.phase ?? 'lobby'), at: now };
    if (s.room.status === 'ended') this.ended = s;
  }

  get phaseAgeMs(): number {
    return Date.now() - this.lastPhase.at;
  }
}

class Bot {
  readonly api: Api;
  private rejected = new Set<string>();
  private networkFailures = 0;
  private lastAdvance = { key: '', at: 0 };
  private startRequested = false;

  constructor(
    readonly n: number,
    readonly session: SessionHandle,
    private readonly args: SimArgs,
    private readonly room: RoomMonitor,
  ) {
    this.api = new Api(args.base, session);
  }

  get name(): string {
    return `Sim ${this.n + 1}`;
  }

  /** Run one API call; benign 4xx (race conditions) return null, 5xx and repeated network errors end the room. */
  private async guarded<T>(fn: () => Promise<T>, benign: string[] = []): Promise<T | null> {
    try {
      const out = await fn();
      this.networkFailures = 0;
      return out;
    } catch (e) {
      if (!(e instanceof ApiFailure)) throw e;
      if (e.status >= 500) throw new RoomFailure(`API 5xx from ${this.name}: ${e.message}`);
      if (e.status === 0) {
        if (++this.networkFailures >= MAX_NETWORK_FAILURES) throw new RoomFailure(`${this.name}: ${this.networkFailures} network failures in a row (${e.message})`);
        warn(`[${this.room.code}] ${this.name}: ${e.message}`);
        return null;
      }
      this.networkFailures = 0;
      if (benign.includes(e.code)) return null;
      throw e;
    }
  }

  async loop(expectedPlayers: number, isCreator: boolean): Promise<void> {
    const code = this.room.code;
    while (!this.room.done) {
      const fetchedAt = Date.now();
      const s = await this.guarded(() => this.api.call<RoomState>('GET', `${roomPath(code)}/state`));
      if (s) {
        this.room.observe(s);
        if (s.room.status === 'ended') return;
        if (!s.me) throw new RoomFailure(`${this.name} is not in room ${code} (kicked or join failed)`);
        await this.act(s, fetchedAt, expectedPlayers, isCreator);
      }
      await sleep(POLL_MIN_MS + Math.random() * POLL_JITTER_MS);
    }
  }

  private async act(s: RoomState, fetchedAt: number, expectedPlayers: number, isCreator: boolean): Promise<void> {
    const code = this.room.code;
    if (s.room.status === 'lobby') {
      if (isCreator && s.me?.isHost && !this.startRequested && s.players.length >= expectedPlayers) {
        this.startRequested = true;
        log(`[${code}] ${this.name} starts the game with ${s.players.length} players`);
        await this.guarded(() => this.api.call('POST', `${roomPath(code)}/start`, {}), ['BAD_PHASE']);
      }
      return;
    }

    const action = planAction(s, this.rejected);
    if (action) await this.submit(action);

    const round = s.round;
    if (!round || round.phase === 'done') return;
    const key = `${round.id}:${round.phase}`;
    const ms = msUntilPhaseEnd(s, Date.now(), fetchedAt);
    const fastReveal = this.args.fast && s.me?.isHost && round.phase === 'reveal' && this.room.phaseAgeMs >= FAST_REVEAL_MS;
    const due = fastReveal || (ms !== null && ms <= 0);
    const retryOk = this.lastAdvance.key !== key || Date.now() - this.lastAdvance.at > 2_000;
    if (due && retryOk) {
      this.lastAdvance = { key, at: Date.now() };
      await this.guarded(
        () => this.api.call('POST', `${roomPath(code)}/advance`, { roundId: round.id, fromPhase: round.phase, ...(fastReveal ? { force: true } : {}) }),
        ['BAD_PHASE', 'NOT_HOST'],
      );
    }
  }

  private async submit(action: SubmitBody): Promise<void> {
    try {
      await this.guarded(() => this.api.call('POST', `${roomPath(this.room.code)}/submit`, action), ['ALREADY_SUBMITTED', 'BAD_PHASE']);
    } catch (e) {
      // Moderation or "too close to the truth" (bluff): remember the text and try another next poll.
      if (e instanceof ApiFailure && (e.code === 'MODERATED' || e.code === 'INVALID_INPUT') && 'text' in action) {
        this.rejected.add(action.text);
        warn(`[${this.room.code}] ${this.name}: answer rejected (${e.code}), retrying with another`);
        return;
      }
      if (e instanceof ApiFailure) {
        warn(`[${this.room.code}] ${this.name}: submit failed ${e.message}`);
        return;
      }
      throw e;
    }
  }
}

async function runRoom(r: number, args: SimArgs, sessions: SessionHandle[], anchor: boolean): Promise<RoomMonitor> {
  const room = new RoomMonitor(`room#${r + 1}`);
  const bots = sessions.map((s, i) => new Bot(i, s, args, room));
  const watchdog = setInterval(() => {
    const waitingForHuman = args.code && room.lastKey.startsWith('lobby');
    if (!waitingForHuman && Date.now() - room.lastProgressAt > args.stuckMs) {
      room.fail(new RoomFailure(`stuck: no progress for ${args.stuckMs / 1000}s at ${room.lastKey || 'setup'}`));
    }
  }, 1_000);

  try {
    await sleep(r * ROOM_STAGGER_MS); // rooms start a few seconds apart
    room.lastProgressAt = Date.now();
    let joiners = bots;
    let expected = bots.length;
    if (args.code) {
      room.code = args.code;
    } else {
      const host = bots[0];
      const body: z.input<typeof createRoomBody> = { settings: roomSettings(args, anchor), host: profile(0) };
      const res = await host.api.call<{ code: string }>('POST', '/api/rooms', body);
      room.code = res.code;
      log(`[${room.code}] created by ${host.name} (${args.preset}, ${args.rounds} rounds, anchor ${anchor ? 'on' : 'off'})`);
      joiners = bots.slice(1);
    }

    // Sequential joins, like people scanning a QR one after another (a burst of joins is not the real load).
    for (const b of joiners) {
      const body: z.input<typeof joinBody> = profile(b.n);
      await b.api.call('POST', `${roomPath(room.code)}/join`, body);
      log(`[${room.code}] ${b.name} joined`);
    }

    if (!args.code && bots.length < MIN_PLAYERS_FOR_GAME) {
      for (let i = bots.length; i < MIN_PLAYERS_FOR_GAME; i++) {
        await bots[0].api.call('POST', `${roomPath(room.code)}/bot`, {});
        expected++;
      }
      log(`[${room.code}] added ${expected - bots.length} Chai Bot(s) to reach ${MIN_PLAYERS_FOR_GAME} players`);
    }
    if (args.code) log(`[${room.code}] ${bots.length} bots waiting for the host to start`);
    room.lastProgressAt = Date.now();

    await Promise.all(
      bots.map((b, i) =>
        b.loop(expected, !args.code && i === 0).catch((e: unknown) => room.fail(e instanceof Error ? e : new Error(String(e)))),
      ),
    );
  } catch (e) {
    const err = e instanceof ApiFailure && e.status < 500 && e.status > 0 ? new RoomFailure(`setup failed: ${e.message}`) : (e as Error);
    room.fail(err);
  } finally {
    clearInterval(watchdog);
  }
  return room;
}

function summarize(room: RoomMonitor): void {
  const s = room.ended;
  if (!s) return;
  const names = new Map(s.players.map((p) => [p.id, p.nickname]));
  const winner = s.final ? names.get(s.final.winnerId) ?? s.final.winnerId : 'n/a';
  log(`[${room.code}] ENDED: ${room.rounds.size} rounds, winner ${winner}, ${s.final?.awards.length ?? 0} awards`);
  for (const info of [...room.rounds.values()].sort((a, b) => a.idx - b.idx)) {
    const chain = info.anchorTx ? ` anchorTx=${info.anchorTx}` : info.commitRoot ? ` commitRoot=${info.commitRoot}` : '';
    log(`[${room.code}]   round ${info.idx + 1} ${info.mode} roundId=${info.id}${chain}`);
  }
}

async function main(): Promise<number> {
  let args: SimArgs;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (e) {
    if (e instanceof ArgError) {
      console.error(`error: ${e.message}\n\n${USAGE}`);
      return 2;
    }
    throw e;
  }
  if (args.help) {
    console.log(USAGE);
    return 0;
  }

  const env = supabaseEnv();
  const anchor = process.env.ANCHOR_ENABLED === 'true';
  log(`simulate ${args.rooms} room(s) x ${args.players} player(s) on ${args.base} (${args.code ? `joining ${args.code}` : args.preset})`);

  // Sequential on purpose: keeps sign-ups (rate limited) to the minimum and reuses cached sessions.
  const sessions: SessionHandle[] = [];
  const sources: Record<SessionSource, number> = { cache: 0, refreshed: 0, 'signed-up': 0 };
  for (let n = 0; n < args.players; n++) {
    const name = `sim-${n}`;
    const { session, source } = await loadSession(name, { env, log: warn });
    sources[source]++;
    sessions.push(new SessionHandle(name, session, env));
  }
  log(`sessions: ${sources.cache} cached, ${sources.refreshed} refreshed, ${sources['signed-up']} new sign-ups`);

  const rooms = await Promise.all(Array.from({ length: args.rooms }, (_, r) => runRoom(r, args, sessions, anchor)));
  rooms.forEach(summarize);

  const failed = rooms.filter((r) => !r.ended);
  const avg = stats.requests ? Math.round(stats.totalMs / stats.requests) : 0;
  log(`requests ${stats.requests}, avg ${avg}ms, max ${stats.maxMs}ms, 4xx ${stats.errors4xx}, 5xx ${stats.errors5xx}, network ${stats.network}`);
  if (failed.length || stats.errors5xx) {
    console.error(`${stamp()} FAILED: ${failed.length}/${rooms.length} room(s) did not finish${stats.errors5xx ? `, ${stats.errors5xx} API 5xx` : ''}`);
    return 1;
  }
  log(`PASS: ${rooms.length}/${rooms.length} room(s) ended`);
  return 0;
}

main().then(
  (code) => process.exit(code),
  (e: unknown) => {
    console.error(`${stamp()} FATAL ${(e as Error)?.message ?? e}`);
    process.exit(1);
  },
);
