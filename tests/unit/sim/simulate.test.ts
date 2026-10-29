// OWNER: S6. Pure parts of scripts/simulate.ts: argument parsing, bot action choice, timers, session cache.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { Session } from '@supabase/supabase-js';
import { describe, expect, it } from 'vitest';
import type { RoomState } from '@/lib/contracts/types';
import { ArgError, msUntilPhaseEnd, parseArgs, planAction, progressKey, roomSettings } from '../../../scripts/sim/lib';
import { isFresh, readCachedSession, sessionCookies, sessionFromCookies, writeCachedSession } from '../../../scripts/sim/session';

const ME = '00000000-0000-4000-8000-000000000001';
const OTHER = '00000000-0000-4000-8000-000000000002';

function state(over: Partial<RoomState['round'] & object> = {}, me: Partial<NonNullable<RoomState['me']>> = {}): RoomState {
  return {
    version: 3,
    serverNow: '2026-10-30T10:00:00.000Z',
    room: { code: 'ABCDE', status: 'playing', hostId: ME, roundIdx: 0, totalRounds: 5,
      settings: roomSettings({ preset: 'party_mix', rounds: 5 }, false) },
    players: [
      { id: ME, nickname: 'Sim 1', avatar: '😎', score: 0, isHost: true, isBot: false, online: true, hasCow: false },
      { id: OTHER, nickname: 'Sim 2', avatar: '🤓', score: 0, isHost: false, isBot: false, online: true, hasCow: false },
    ],
    round: { id: '11111111-1111-4111-8111-111111111111', idx: 0, mode: 'hot_seat', family: 'write_vote', phase: 'answer',
      phaseEndsAt: '2026-10-30T10:00:10.000Z', question: { text: 'q' }, submittedIds: [], ...over },
    me: { id: ME, isHost: true, isSubject: false, isSpectator: false, submitted: false, ...me },
  };
}

describe('parseArgs', () => {
  it('has the documented defaults', () => {
    expect(parseArgs([])).toMatchObject({ base: 'http://localhost:3000', players: 5, preset: 'party_mix', rounds: 5, rooms: 1, stuckMs: 70_000 });
  });

  it('parses every flag', () => {
    const a = parseArgs(['--base', 'http://localhost:3001/', '--players', '8', '--preset', 'trip', '--rooms', '5', '--rounds', '8', '--fast', '--stuck', '90']);
    expect(a).toMatchObject({ base: 'http://localhost:3001', players: 8, preset: 'trip', rooms: 5, rounds: 8, fast: true, stuckMs: 90_000 });
    expect(parseArgs(['--code', 'abcde']).code).toBe('ABCDE');
  });

  it('rejects bad input', () => {
    for (const bad of [['--players', '0'], ['--players', '13'], ['--preset', 'nope'], ['--rounds', '6'], ['--wat'], ['--base'], ['--code', 'AB', '--rooms', '2'], ['--base', 'ftp://x']]) {
      expect(() => parseArgs(bad), bad.join(' ')).toThrow(ArgError);
    }
  });

  it('builds preset settings with the anchor flag', () => {
    expect(roomSettings({ preset: 'campus', rounds: 8 }, true)).toEqual({
      preset: 'campus', playlist: ['herd', 'mind_reader', 'most_likely', 'hot_seat'], rounds: 8, pack: 'campus', spice: 0, anchor: true,
    });
  });
});

describe('planAction', () => {
  it('writes an answer within the mode limit, except the Hot Seat subject', () => {
    const a = planAction(state());
    expect(a).toMatchObject({ kind: 'answer' });
    expect(a && 'text' in a && a.text.length).toBeLessThanOrEqual(90);
    expect(planAction(state({}, { isSubject: true }))).toBeNull();
  });

  it('keeps herd answers within 30 chars and avoids rejected texts', () => {
    const rejected = new Set(['Pizza', 'Biryani', 'Maggi', 'Chai']);
    const a = planAction(state({ mode: 'herd', family: 'herd' }), rejected);
    expect(a && 'text' in a && a.text).toBe('pizza');
  });

  it('predicts yes/no with a 0-100 guess', () => {
    const a = planAction(state({ mode: 'mind_reader', family: 'predict' }));
    expect(a).toMatchObject({ kind: 'answer' });
    if (a && 'guess' in a) {
      expect(['yes', 'no']).toContain(a.choice);
      expect(a.guess).toBeGreaterThanOrEqual(0);
      expect(a.guess).toBeLessThanOrEqual(100);
    }
  });

  it('never votes for its own ballot entry or itself', () => {
    const ballot = [{ id: 'mine', text: 'a' }, { id: 'theirs', text: 'b' }];
    for (let i = 0; i < 20; i++) {
      expect(planAction(state({ phase: 'vote', ballot }, { ownBallotId: 'mine' }))).toMatchObject({ ballotId: 'theirs' });
      expect(planAction(state({ mode: 'most_likely', family: 'pick_player', phase: 'vote' }))).toMatchObject({ playerId: OTHER });
    }
    expect(planAction(state({ phase: 'vote', ballot: [{ id: 'mine', text: 'a' }] }, { ownBallotId: 'mine' }))).toBeNull();
  });

  it('does nothing when submitted, spectating, in intro/reveal or not playing', () => {
    expect(planAction(state({}, { submitted: true }))).toBeNull();
    expect(planAction(state({}, { isSpectator: true }))).toBeNull();
    expect(planAction(state({ phase: 'intro' }))).toBeNull();
    expect(planAction(state({ phase: 'reveal' }))).toBeNull();
    expect(planAction({ ...state(), room: { ...state().room, status: 'lobby' } })).toBeNull();
  });
});

describe('timers and progress', () => {
  it('corrects for clock skew', () => {
    const s = state(); // server says 10:00:00, phase ends 10:00:10
    const localNow = Date.parse('2026-10-30T09:59:00.000Z'); // local clock 60s behind
    expect(msUntilPhaseEnd(s, localNow, localNow)).toBe(10_000);
    expect(msUntilPhaseEnd(s, localNow + 11_000, localNow)).toBe(-1_000);
    expect(msUntilPhaseEnd(state({ phaseEndsAt: null }))).toBeNull();
  });

  it('progress key changes with phase, not with submissions', () => {
    expect(progressKey(state())).toBe(progressKey(state({ submittedIds: [ME] })));
    expect(progressKey(state())).not.toBe(progressKey(state({ phase: 'vote' })));
  });
});

describe('session cache', () => {
  const fake = (expiresAt: number) =>
    ({ access_token: 'at', refresh_token: 'rt', expires_at: expiresAt, expires_in: 3600, token_type: 'bearer', user: { id: ME } }) as unknown as Session;

  it('writes 0600 files and reads them back', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sess-'));
    writeCachedSession('sim-0', fake(123), dir);
    expect(readCachedSession('sim-0', dir)?.user.id).toBe(ME);
    expect(fs.statSync(path.join(dir, 'sim-0.json')).mode & 0o777).toBe(0o600);
    expect(readCachedSession('sim-9', dir)).toBeNull();
    expect(() => writeCachedSession('../evil', fake(1), dir)).toThrow();
  });

  it('treats tokens expiring within 5 minutes as stale', () => {
    expect(isFresh(fake(1000), 0)).toBe(true);
    expect(isFresh(fake(1000), 800)).toBe(false);
  });

  it('encodes cookies the way @supabase/ssr reads them, chunking long values', () => {
    const url = 'https://abcdefgh.supabase.co';
    const s = fake(99);
    const cookies = sessionCookies(url, s);
    expect(cookies[0].name).toBe('sb-abcdefgh-auth-token');
    expect(cookies[0].value.startsWith('base64-')).toBe(true);
    expect(sessionFromCookies(url, cookies)?.access_token).toBe('at');

    const big = { ...s, access_token: 'x'.repeat(5000) } as Session;
    const chunked = sessionCookies(url, big);
    expect(chunked.map((c) => c.name)).toEqual(['sb-abcdefgh-auth-token.0', 'sb-abcdefgh-auth-token.1', 'sb-abcdefgh-auth-token.2']);
    expect(sessionFromCookies(url, [...chunked].reverse())?.access_token).toBe(big.access_token);
  });
});
