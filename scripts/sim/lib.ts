// Pure helpers for scripts/simulate.ts (unit-tested in tests/unit/sim).
import { AVATARS, BLUFF_MAX_LEN, FACT_PROMPTS, HERD_MAX_LEN, ANSWER_MAX_LEN } from '../../src/lib/contracts/constants';
import { MODES, PRESETS } from '../../src/lib/contracts/modes';
import type { PresetId, RoomSettings, RoomState, SubmitBody } from '../../src/lib/contracts/types';

export const USAGE = `Usage: pnpm simulate [options]

Bots sign in anonymously and play real games through the HTTP API.

Options:
  --base <url>       App base URL (default http://localhost:3000)
  --players <n>      Simulated players per room, 1-12 (default 5)
  --preset <id>      party_mix | hacker_house | trip | campus (default party_mix)
  --rounds <n>       5 | 8 | 12 (default 5)
  --rooms <n>        Rooms to run in parallel, 1-10 (default 1). Players are reused across rooms.
  --code <CODE>      Join an existing room instead of creating one (a human hosts and starts it)
  --fast             Host force-skips reveals after 3s instead of waiting the full timer
  --stuck <sec>      Fail if a room makes no progress for this long (default 70)
  --help             Show this help

Sessions are cached in .sessions/sim-<n>.json and refreshed between runs (anonymous sign-up is
rate limited to ~30/hour/IP). Rooms created here set settings.anchor = true when ANCHOR_ENABLED=true.

Exit codes: 0 every room ended, 1 stuck phase / API 5xx / fatal error, 2 bad arguments.`;

export interface SimArgs {
  base: string;
  players: number;
  preset: PresetId;
  rounds: 5 | 8 | 12;
  rooms: number;
  code?: string;
  fast: boolean;
  stuckMs: number;
  help: boolean;
}

export class ArgError extends Error {}

const PRESET_IDS = Object.keys(PRESETS) as PresetId[];
const ROUND_CHOICES = [5, 8, 12] as const;

export function parseArgs(argv: string[]): SimArgs {
  const out: SimArgs = {
    base: 'http://localhost:3000',
    players: 5,
    preset: 'party_mix',
    rounds: 5,
    rooms: 1,
    fast: false,
    stuckMs: 70_000,
    help: false,
  };
  const intArg = (flag: string, v: string | undefined, min: number, max: number): number => {
    const n = Number(v);
    if (!Number.isInteger(n) || n < min || n > max) throw new ArgError(`${flag} must be an integer ${min}-${max}`);
    return n;
  };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const next = () => {
      const v = argv[++i];
      if (v === undefined || v.startsWith('--')) throw new ArgError(`${flag} needs a value`);
      return v;
    };
    switch (flag) {
      case '--':
        break;
      case '--help':
      case '-h':
        out.help = true;
        break;
      case '--base': {
        const v = next().replace(/\/+$/, '');
        if (!/^https?:\/\/[^/]+/.test(v)) throw new ArgError('--base must be an http(s) URL');
        out.base = v;
        break;
      }
      case '--players':
        out.players = intArg(flag, next(), 1, 12);
        break;
      case '--rooms':
        out.rooms = intArg(flag, next(), 1, 10);
        break;
      case '--rounds': {
        const n = Number(next());
        if (!ROUND_CHOICES.includes(n as 5)) throw new ArgError('--rounds must be 5, 8 or 12');
        out.rounds = n as 5 | 8 | 12;
        break;
      }
      case '--preset': {
        const v = next();
        if (!PRESET_IDS.includes(v as PresetId)) throw new ArgError(`--preset must be one of ${PRESET_IDS.join(', ')}`);
        out.preset = v as PresetId;
        break;
      }
      case '--code': {
        const v = next().trim().toUpperCase();
        if (!/^[A-Z0-9]{4,8}$/.test(v)) throw new ArgError('--code must be a room code like ABCDE');
        out.code = v;
        break;
      }
      case '--fast':
        out.fast = true;
        break;
      case '--stuck':
        out.stuckMs = intArg(flag, next(), 10, 600) * 1000;
        break;
      default:
        throw new ArgError(`unknown option ${flag}`);
    }
  }
  if (out.code && out.rooms !== 1) throw new ArgError('--code joins one room; do not combine it with --rooms');
  if (!out.code && out.players < 1) throw new ArgError('--players must be at least 1');
  return out;
}

export function roomSettings(args: Pick<SimArgs, 'preset' | 'rounds'>, anchorEnabled: boolean): RoomSettings {
  const p = PRESETS[args.preset];
  return { preset: args.preset, playlist: [...p.playlist], rounds: args.rounds, pack: p.pack, spice: p.spice, anchor: anchorEnabled };
}

export function profile(n: number, rng: () => number = Math.random) {
  const facts: Record<string, string> = {};
  facts[FACT_PROMPTS[0]] = pick(['Maggi', 'Momos', 'Cold coffee', 'Bun maska'], rng);
  return {
    nickname: `Sim ${n + 1}`,
    avatar: AVATARS[n % AVATARS.length],
    facts,
    isAdult: true as const,
  };
}

export function pick<T>(items: readonly T[], rng: () => number = Math.random): T {
  return items[Math.floor(rng() * items.length) % items.length];
}

const WRITE_ANSWERS = [
  'Chai first, bugs later',
  'Ships to prod on Friday night',
  'Sleeps through every alarm',
  'Uber for chai, but for dogs',
  'Still owes me 200 rupees',
  'Brings Maggi to every trip',
  'Refactors the group chat',
  'AI that books your train tatkal',
  'Debugs by staring harder',
  'Swiggy bill bigger than rent',
];
const HERD_ANSWERS = ['Pizza', 'Biryani', 'Maggi', 'Chai', 'pizza'];

/** Fresh answer text for a write family, skipping texts already rejected (moderation / bluff truth). */
export function answerText(mode: keyof typeof MODES, family: 'write_vote' | 'herd', rejected: ReadonlySet<string>, rng: () => number = Math.random): string {
  const pool = (family === 'herd' ? HERD_ANSWERS : WRITE_ANSWERS).filter((t) => !rejected.has(t));
  const max = family === 'herd' ? HERD_MAX_LEN : mode === 'bluff' ? BLUFF_MAX_LEN : (MODES[mode].maxLen ?? ANSWER_MAX_LEN);
  const text = pool.length ? pick(pool, rng) : `answer ${Math.floor(rng() * 1e6)}`;
  return text.slice(0, max);
}

/** The action a simulated player should take right now, or null if it has nothing to do. */
export function planAction(state: RoomState, rejected: ReadonlySet<string> = new Set(), rng: () => number = Math.random): SubmitBody | null {
  const round = state.round;
  const me = state.me;
  if (state.room.status !== 'playing' || !round || !me || me.isSpectator || me.submitted) return null;
  const roundId = round.id;
  if (round.phase === 'answer') {
    if (round.family === 'predict') {
      return { roundId, kind: 'answer', choice: rng() < 0.5 ? 'yes' : 'no', guess: Math.floor(rng() * 101) };
    }
    if (round.family === 'write_vote' || round.family === 'herd') {
      if (round.family === 'write_vote' && me.isSubject && MODES[round.mode].needsSubject) return null; // the seat doesn't write
      return { roundId, kind: 'answer', text: answerText(round.mode, round.family, rejected, rng) };
    }
    return null;
  }
  if (round.phase === 'vote') {
    if (round.family === 'write_vote') {
      const options = (round.ballot ?? []).filter((b) => b.id !== me.ownBallotId);
      return options.length ? { roundId, kind: 'vote', ballotId: pick(options, rng).id } : null;
    }
    if (round.family === 'pick_player') {
      const others = state.players.filter((p) => p.id !== me.id);
      return others.length ? { roundId, kind: 'vote', playerId: pick(others, rng).id } : null;
    }
  }
  return null;
}

/** Milliseconds until the phase timer passes, corrected for clock skew between this machine and the server. */
export function msUntilPhaseEnd(state: RoomState, localNow = Date.now(), fetchedAt = localNow): number | null {
  const ends = state.round?.phaseEndsAt;
  if (!ends) return null;
  const skew = Date.parse(state.serverNow) - fetchedAt; // server clock minus local clock
  return Date.parse(ends) - (localNow + skew);
}

/** Identifies a step of the game; a room makes progress when this changes. */
export function progressKey(state: RoomState): string {
  const r = state.round;
  return `${state.room.status}|${r ? `${r.id}:${r.phase}` : '-'}`;
}
