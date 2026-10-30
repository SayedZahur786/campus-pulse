// Integration: real engine against the shared Supabase DB. Skipped when SUPABASE_DB_URL is missing.
// Creates its own rooms (random-uuid host + 3 bots) and deletes them afterwards.
import { randomUUID } from 'node:crypto';
import { afterAll, describe, expect, it } from 'vitest';
import type { AppError } from '@/lib/contracts/api';
import { PRESETS } from '@/lib/contracts/modes';
import type { ModeId, Question, RoomSettings, RoomState } from '@/lib/contracts/types';

const HAS_DB = !!process.env.SUPABASE_DB_URL;
// Tests below run concurrently (one room each); keep the pool small: the Supabase session pooler allows only 15 clients across every session.
process.env.DB_POOL_MAX = '4';

// Imported lazily so the suite (and `pg`) never loads without a DB URL.
const engine = () => import('@/lib/engine');
const repo = () => import('@/lib/engine/repo');
const deferMod = () => import('@/lib/engine/defer');

const created: string[] = [];

const settings = (playlist: ModeId[], extra: Partial<RoomSettings> = {}): RoomSettings => ({
  preset: 'party_mix', playlist, rounds: 5, pack: 'party', spice: 1, anchor: false, ...extra,
});

const Q: Record<ModeId, Question> = {
  hot_seat: { id: 'it-hs', mode: 'hot_seat', text: '{subject} becomes hostel warden. First rule?', spice: 0, pack: 'party' },
  pitch_battle: { id: 'it-pb', mode: 'pitch_battle', text: 'Uber for ___, but on-chain', spice: 0, pack: 'party' },
  herd: { id: 'it-he', mode: 'herd', text: 'Best 2am food?', spice: 0, pack: 'party' },
  most_likely: { id: 'it-ml', mode: 'most_likely', text: 'Most likely to ship on a Friday?', spice: 0, pack: 'party' },
  mind_reader: { id: 'it-mr', mode: 'mind_reader', text: 'Ever faked a call to dodge someone?', spice: 0, pack: 'party' },
  turing: { id: 'it-tu', mode: 'turing', text: 'Describe {random} in 5 words', spice: 0, pack: 'party' },
  bluff: { id: 'it-bl', mode: 'bluff', text: 'National aquatic animal of India?', spice: 0, pack: 'party', truth: 'Ganges river dolphin' },
};

async function setupRoom(playlist: ModeId[], s?: Partial<RoomSettings>) {
  const { createRoom, addBot } = await engine();
  const hostId = randomUUID();
  const { code, roomId } = await createRoom(hostId, settings(playlist, s), { nickname: 'ITHost', avatar: '😎' });
  created.push(roomId);
  for (let i = 0; i < 3; i++) await addBot(code, hostId);
  return { hostId, code, roomId };
}

/** The host's move for the current phase (null when it should not / cannot act). */
function hostMove(st: RoomState): Parameters<Awaited<ReturnType<typeof engine>>['submit']>[2] | null {
  const r = st.round!;
  const me = st.me!;
  if (me.submitted || me.isSpectator) return null;
  if (r.phase === 'answer') {
    if (r.family === 'predict') return { roundId: r.id, kind: 'answer', choice: 'yes', guess: 40 };
    if (me.isSubject) return null;
    return { roundId: r.id, kind: 'answer', text: r.mode === 'herd' ? 'Maggi' : 'host says hi' };
  }
  if (r.phase === 'vote') {
    if (r.family === 'pick_player') return { roundId: r.id, kind: 'vote', playerId: st.players.find((p) => p.id !== me.id)!.id };
    const target = r.ballot!.find((b) => b.id !== me.ownBallotId && !b.text.startsWith('🚫'));
    return target ? { roundId: r.id, kind: 'vote', ballotId: target.id } : null;
  }
  return null;
}

/**
 * Drive the room until it ends or `maxRounds` reveals were seen. Intro and reveal are force-skipped;
 * answer and vote phases must advance on their own once the host submits (bots are instant).
 */
async function play(code: string, hostId: string, maxRounds = 99) {
  const { getRoomState, submit, advance } = await engine();
  const reveals: RoomState[] = [];
  for (let step = 0; step < 80; step++) {
    const st = await getRoomState(code, hostId);
    if (st.room.status === 'ended') return { reveals, final: st };
    const r = st.round!;
    expect(r, 'round exists while playing').toBeTruthy();
    // Truth / private data must never leak before reveal.
    expect(JSON.stringify(st)).not.toContain('ballot_private');
    if (r.phase !== 'reveal' && r.phase !== 'done' && r.mode === 'bluff' && r.phase !== 'vote') {
      expect(JSON.stringify(st)).not.toMatch(/dolphin/i);
    }
    if (r.phase === 'intro') {
      expect(await advance(r.id, 'intro', { force: true })).toBe(true);
      continue;
    }
    if (r.phase === 'reveal') {
      expect(r.results?.reveal.kind).toBe(r.family);
      expect(r.commitRoot).toMatch(/^0x/);
      reveals.push(st);
      if (reveals.length >= maxRounds) return { reveals, final: st };
      expect(await advance(r.id, 'reveal', { force: true })).toBe(true);
      continue;
    }
    const move = hostMove(st);
    if (move) await submit(code, hostId, move);
    const after = await getRoomState(code, hostId); // also the host's heartbeat, like a polling phone
    const moved = after.round?.id !== r.id || after.round?.phase !== r.phase || after.room.status !== 'playing';
    // Under heavy test concurrency the host's heartbeat can lapse before the auto-advance check; with a fresh
    // heartbeat and every required submission in, a plain (non-forced) advance must now succeed.
    if (!moved) expect(await advance(r.id, r.phase), `stuck in ${r.mode}:${r.phase}`).toBe(true);
  }
  throw new Error('game did not finish in 80 steps');
}

describe.skipIf(!HAS_DB).concurrent('game engine against the shared DB', () => {
  afterAll(async () => {
    if (!HAS_DB) return;
    await (await deferMod()).flushDeferred();
    const { db } = await import('@/lib/server/db');
    await db().query('delete from rooms where id = any($1::uuid[])', [created]).catch((e: Error) => console.error('cleanup failed', e.message));
    await db().end().catch(() => {});
  }, 120_000);

  for (const mode of ['hot_seat', 'pitch_battle', 'herd', 'most_likely', 'mind_reader', 'turing', 'bluff'] as ModeId[]) {
    it(`plays one ${mode} round with host + 3 bots, no stuck phases`, async () => {
      const { startGame } = await engine();
      const { hostId, code, roomId } = await setupRoom([mode]);
      await startGame(roomId, { plan: [{ mode, question: Q[mode] }] });
      const { reveals, final } = await play(code, hostId);
      expect(reveals).toHaveLength(1);
      const reveal = reveals[0].round!.results!.reveal;
      if (reveal.kind === 'write_vote') {
        if (mode === 'turing') expect(reveal.entries.filter((e) => e.isAI)).toHaveLength(1);
        if (mode === 'bluff') expect(reveal.entries.filter((e) => e.isTruth)).toHaveLength(1);
        if (mode === 'hot_seat') expect(reveals[0].round!.question.subjectId).toBe(hostId);
      }
      expect(final.room.status).toBe('ended');
      expect(final.final?.standings).toHaveLength(4);
      expect(final.final?.awards[0]?.id).toBe('champion');
    }, 120_000);
  }

  it('full Party Mix game (8 rounds via pickQuestions) completes', async () => {
    const { startGame } = await engine();
    const { hostId, code, roomId } = await setupRoom(PRESETS.party_mix.playlist, { rounds: 8 });
    await startGame(roomId);
    const { reveals, final } = await play(code, hostId);
    expect(reveals).toHaveLength(8);
    expect(final.final?.winnerId).toBeTruthy();
    const total = final.players.reduce((s, p) => s + p.score, 0);
    expect(total).toBeGreaterThan(0);
  }, 600_000);

  it('spectator state has me: null and no private data; host-only guards; idempotent advance', async () => {
    const { getRoomState, startGame, advance, kick, joinRoom, submit } = await engine();
    const { hostId, code, roomId } = await setupRoom(['most_likely']);
    const intruder = randomUUID();
    const err = async (p: Promise<unknown>) => p.then(() => null, (e: AppError) => e.code);
    expect(await err(startGame(randomUUID()))).toBe('ROOM_NOT_FOUND');

    await startGame(roomId, { plan: [{ mode: 'most_likely', question: Q.most_likely }, { mode: 'most_likely', question: Q.most_likely }] });
    expect(await err(startGame(roomId))).toBe('BAD_PHASE');

    const spec = await getRoomState(code, null);
    expect(spec.me).toBeNull();
    expect(spec.round?.phase).toBe('intro');

    // Concurrent advances: exactly one wins.
    const results = await Promise.all([1, 2, 3, 4].map(() => advance(spec.round!.id, 'intro', { force: true })));
    expect(results.filter(Boolean)).toHaveLength(1);
    // Without force, not-yet-expired vote phase does not advance.
    expect(await advance(spec.round!.id, 'vote')).toBe(false);

    // Late joiner spectates this round.
    await joinRoom(code, intruder, { nickname: 'Late', avatar: '👻' });
    const late = await getRoomState(code, intruder);
    expect(late.me?.isSpectator).toBe(true);
    expect(await err(submit(code, intruder, { roundId: late.round!.id, kind: 'vote', playerId: hostId }))).toBe('BAD_PHASE');
    // Self vote is rejected for the host.
    expect(await err(submit(code, hostId, { roundId: late.round!.id, kind: 'vote', playerId: hostId }))).toBe('INVALID_INPUT');

    // Kick: non-host can't, host can; kicked player loses state and can't rejoin.
    expect(await err(kick(code, intruder, hostId))).toBe('NOT_HOST');
    await kick(code, hostId, intruder);
    expect((await getRoomState(code, intruder)).me).toBeNull();
    expect(await err(joinRoom(code, intruder, { nickname: 'Late', avatar: '👻' }))).toBe('NOT_IN_ROOM');
  }, 120_000);

  it('rematch is host-only, idempotent and exposed as room.rematchCode', async () => {
    const { startGame, rematch, getRoomState } = await engine();
    const { hostId, code, roomId } = await setupRoom(['mind_reader']);
    const err = async (p: Promise<unknown>) => p.then(() => null, (e: AppError) => e.code);
    expect(await err(rematch(code, hostId))).toBe('BAD_PHASE');
    await startGame(roomId, { plan: [{ mode: 'mind_reader', question: Q.mind_reader }] });
    await play(code, hostId);
    expect(await err(rematch(code, randomUUID()))).toBe('NOT_HOST');
    const [a, b] = await Promise.all([rematch(code, hostId), rematch(code, hostId)]);
    expect(a.code).toBe(b.code);
    const old = await getRoomState(code, hostId);
    expect(old.room.rematchCode).toBe(a.code);
    expect(old.final && 'rematchCode' in old.final).toBe(false);
    const fresh = await getRoomState(a.code, hostId);
    const { getRoomByCode } = await repo();
    created.push((await getRoomByCode(a.code))!.id);
    expect(fresh.room.status).toBe('lobby');
    expect(fresh.me?.isHost).toBe(true);
    expect(fresh.players.filter((p) => p.isBot)).toHaveLength(3);
  }, 120_000);
});
