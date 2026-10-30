// AI-off behaviour (AI_MOCK=true / no key): deterministic, instant, offline.
import { describe, expect, it } from 'vitest';
import type { BallotItem, FinalResults, PublicPlayer, Question, RevealPayload } from '@/lib/contracts/types';
import { MODES } from '@/lib/contracts/modes';
import { BLUFF_MAX_LEN, HERD_MAX_LEN, HOSTLINE_MAX } from '@/lib/contracts/constants';
import { botSubmit, clusterAnswers, generatePack, hostLine, injectAnswers, wrapLine } from '@/lib/ai';
import { aiEnabled } from '@/lib/ai/client';
import { normalizeAnswer } from '@/lib/ai/cluster';
import { HOST_TEMPLATES, WRAP_TEMPLATES } from '@/lib/ai/hostlines';


// Force the offline path even if a real key is present in .env.local (setup.ts only defaults AI_MOCK when unset).
process.env.AI_MOCK = 'true';

const P = (id: string, nickname: string, isBot = false): PublicPlayer => ({
  id, nickname, avatar: '😎', score: 0, isHost: false, isBot, online: true, hasCow: false,
});
const PLAYERS = [P('u1', 'Aarav'), P('u2', 'Diya'), P('u3', 'Kabir'), P('u4', 'Meera'), P('b1', 'Chai Bot', true)];

describe('AI switch', () => {
  it('is off in unit tests (AI_MOCK=true or no key)', () => {
    expect(aiEnabled()).toBe(false);
  });

  it('missing key behaves exactly like AI_MOCK=true', () => {
    const saved = { mock: process.env.AI_MOCK, key: process.env.ANTHROPIC_API_KEY, openai: process.env.OPENAI_API_KEY };
    process.env.AI_MOCK = 'false';
    process.env.ANTHROPIC_API_KEY = '';
    process.env.OPENAI_API_KEY = '';
    expect(aiEnabled()).toBe(false);
    process.env.AI_MOCK = saved.mock;
    for (const [k, v] of [['ANTHROPIC_API_KEY', saved.key], ['OPENAI_API_KEY', saved.openai]] as const) {
      if (v === undefined) delete process.env[k];
      else process.env[k] = v;
    }
  });
});

describe('clusterAnswers fallback', () => {
  it('merges case, spacing, punctuation and synonym variants', async () => {
    const res = await clusterAnswers([
      { userId: 'u1', text: 'Maggi' },
      { userId: 'u2', text: 'maggie' },
      { userId: 'u3', text: 'Maggi noodles!' },
      { userId: 'u4', text: 'MAGGI ' },
      { userId: 'u5', text: 'chai' },
      { userId: 'u6', text: 'Tea' },
      { userId: 'u7', text: 'Biryani' },
    ]);
    expect(res[0].memberIds.sort()).toEqual(['u1', 'u2', 'u3', 'u4']);
    expect(res[0].label).toBe('Maggi');
    expect(res[1].memberIds.sort()).toEqual(['u5', 'u6']);
    expect(res[2]).toEqual({ label: 'Biryani', memberIds: ['u7'] });
  });

  it('keeps different answers apart and handles plurals', async () => {
    const res = await clusterAnswers([
      { userId: 'a', text: 'Samosas' }, { userId: 'b', text: 'samosa' }, { userId: 'c', text: 'Pizza' }, { userId: 'd', text: 'Burger' },
    ]);
    expect(res).toHaveLength(3);
    expect(res[0].memberIds).toEqual(['a', 'b']);
  });

  it('returns [] for no answers and every user exactly once', async () => {
    expect(await clusterAnswers([])).toEqual([]);
    const res = await clusterAnswers([{ userId: 'a', text: 'x' }, { userId: 'b', text: 'y' }, { userId: 'c', text: 'X' }]);
    expect(res.flatMap((c) => c.memberIds).sort()).toEqual(['a', 'b', 'c']);
  });

  it('normalizeAnswer canonicalizes common variants', () => {
    expect(normalizeAnswer('Biriyani')).toBe(normalizeAnswer('biryani'));
    expect(normalizeAnswer('The Goa')).toBe(normalizeAnswer('goa'));
    expect(normalizeAnswer('Filter Coffee')).toBe(normalizeAnswer('coffee'));
    expect(normalizeAnswer('Bangalore')).toBe(normalizeAnswer('Bengaluru'));
    expect(normalizeAnswer('Pizza')).not.toBe(normalizeAnswer('Pasta'));
  });
});

describe('hostLine / wrapLine templates', () => {
  it('has at least 20 host templates and 5 wrap templates, all short', () => {
    const all = Object.values(HOST_TEMPLATES).flat();
    expect(all.length).toBeGreaterThanOrEqual(20);
    expect(WRAP_TEMPLATES.length).toBeGreaterThanOrEqual(5);
    for (const t of [...all, ...WRAP_TEMPLATES]) expect(t.length).toBeLessThanOrEqual(HOSTLINE_MAX);
  });

  const reveals: [string, Parameters<typeof hostLine>[0]['mode'], RevealPayload][] = [
    ['write_vote winner', 'hot_seat', { kind: 'write_vote', entries: [
      { id: 'e1', text: 'Bans Maggi after 10pm', authorId: 'u2', voterIds: ['u1', 'u3', 'u4'] },
      { id: 'e2', text: 'Mandatory chai breaks', authorId: 'u3', voterIds: ['u2'] },
    ] }],
    ['pitch winner', 'pitch_battle', { kind: 'write_vote', entries: [
      { id: 'e1', text: 'Uber for chai, on-chain', authorId: 'u4', voterIds: ['u1', 'u2'] },
      { id: 'e2', text: 'Zomato for exams', authorId: 'u1', voterIds: [] },
    ] }],
    ['tie', 'hot_seat', { kind: 'write_vote', entries: [
      { id: 'e1', text: 'a', authorId: 'u1', voterIds: ['u2'] }, { id: 'e2', text: 'b', authorId: 'u2', voterIds: ['u1'] },
    ] }],
    ['turing', 'turing', { kind: 'write_vote', entries: [
      { id: 'e1', text: 'my room is a crime scene', authorId: 'ai', isAI: true, voterIds: ['u1'] },
      { id: 'e2', text: 'clothes chair mountain', authorId: 'u2', voterIds: ['u3'] },
    ] }],
    ['bluff', 'bluff', { kind: 'write_vote', entries: [
      { id: 'e1', text: 'Ganges river dolphin', authorId: 'truth', isTruth: true, voterIds: ['u1'] },
      { id: 'e2', text: 'Blue whale', authorId: 'u2', voterIds: ['u3', 'u4'] },
    ] }],
    ['herd cow', 'herd', { kind: 'herd', clusters: [], majorityLabel: 'Maggi', cowTo: 'u3' }],
    ['herd majority', 'herd', { kind: 'herd', clusters: [], majorityLabel: 'Maggi', cowTo: null }],
    ['herd none', 'herd', { kind: 'herd', clusters: [], majorityLabel: null, cowTo: null }],
    ['pick', 'most_likely', { kind: 'pick_player', tally: [{ playerId: 'u1', voterIds: ['u2', 'u3'] }], titleTo: ['u1'] }],
    ['pick tie', 'most_likely', { kind: 'pick_player', tally: [], titleTo: ['u1', 'u4'] }],
    ['predict', 'mind_reader', { kind: 'predict', yesPct: 70, avgGuess: 31.4, perPlayer: [] }],
  ];

  it.each(reveals)('%s: non-empty, ≤140 chars, deterministic, no leftover placeholders', async (_n, mode, reveal) => {
    const a = await hostLine({ mode, question: 'Q?', reveal, players: PLAYERS });
    const b = await hostLine({ mode, question: 'Q?', reveal, players: PLAYERS });
    expect(a).toBe(b);
    expect(a.length).toBeGreaterThan(0);
    expect(Array.from(a).length).toBeLessThanOrEqual(HOSTLINE_MAX);
    expect(a).not.toMatch(/\{\w+\}/);
  });

  it('interpolates nicknames from the reveal', async () => {
    const cow = await hostLine({ mode: 'herd', question: 'Best 2am food?', reveal: reveals[5][2], players: PLAYERS });
    expect(cow).toContain('Kabir');
    const pick = await hostLine({ mode: 'most_likely', question: 'x', reveal: reveals[9][2], players: PLAYERS });
    expect(pick).toContain('Aarav & Meera');
  });

  it('wrapLine names the winner', async () => {
    const final: FinalResults = {
      standings: [{ playerId: 'u2', score: 900, rank: 1 }, { playerId: 'u1', score: 500, rank: 2 }],
      winnerId: 'u2',
      awards: [{ id: 'cow', title: 'Chaos Agent', emoji: '🩷', playerId: 'u1', reason: '2 cows' }],
    };
    const line = await wrapLine({ final, players: PLAYERS });
    expect(line).toContain('Diya');
    expect(Array.from(line).length).toBeLessThanOrEqual(HOSTLINE_MAX);
    const noAwards = await wrapLine({ final: { ...final, awards: [] }, players: PLAYERS });
    expect(noAwards).toContain('Diya');
  });
});

describe('generatePack (AI off)', () => {
  it('returns [] so the room plays on seed packs', async () => {
    expect(await generatePack({ vibe: 'Goa trip', pack: 'trip', spice: 1, modes: ['herd'], players: [] })).toEqual([]);
  });
});

describe('injectAnswers fallback', () => {
  const q: Question = { id: 'q', mode: 'turing', text: 'Describe your hostel room in 6 words', spice: 0, pack: 'party' };

  it('returns exactly count unique answers, never copying a human', async () => {
    const humans = ['clothes chair is a wardrobe now', 'maggi pot doubles as a bowl', 'pass, next question'];
    const res = await injectAnswers({ question: q, humanAnswers: humans, count: 2 });
    expect(res).toHaveLength(2);
    expect(new Set(res).size).toBe(2);
    for (const r of res) {
      expect(humans).not.toContain(r);
      expect(r.length).toBeLessThanOrEqual(MODES.turing.maxLen!);
    }
    expect(await injectAnswers({ question: q, humanAnswers: humans, count: 2 })).toEqual(res);
  });

  it('copies the group casing style', async () => {
    const lower = await injectAnswers({ question: q, humanAnswers: ['tiny and smelly', 'one fan zero hope'], count: 1 });
    expect(lower[0]).toBe(lower[0].toLowerCase());
    const proper = await injectAnswers({ question: q, humanAnswers: ['Tiny And Smelly.', 'One fan, zero hope.'], count: 1 });
    expect(proper[0][0]).toBe(proper[0][0].toUpperCase());
    expect(proper[0].endsWith('.')).toBe(true);
    expect(await injectAnswers({ question: q, humanAnswers: [], count: 0 })).toEqual([]);
  });
});

describe('botSubmit', () => {
  const ballot: BallotItem[] = [{ id: 'b1', text: 'x' }, { id: 'b2', text: 'y' }];

  it('pick_player never votes for itself and prefers humans', async () => {
    for (const q of ['q1', 'q2', 'q3', 'q4', 'q5', 'q6']) {
      const res = await botSubmit({ family: 'pick_player', phase: 'vote', question: q, players: PLAYERS, selfId: 'b1' });
      expect(res.kind).toBe('vote');
      expect('playerId' in res && res.playerId).not.toBe('b1');
      expect(['u1', 'u2', 'u3', 'u4']).toContain('playerId' in res ? res.playerId : '');
    }
  });

  it('write_vote vote picks a ballot id', async () => {
    const res = await botSubmit({ family: 'write_vote', phase: 'vote', question: 'q', ballot, players: PLAYERS, selfId: 'b1' });
    expect(['b1', 'b2']).toContain('ballotId' in res ? res.ballotId : '');
  });

  it('answers stay within length limits and are deterministic', async () => {
    for (const q of ['Best 2am food?', 'Most overrated hill station?', 'Snack for Goa?']) {
      const herd = await botSubmit({ family: 'herd', phase: 'answer', question: q, players: PLAYERS, selfId: 'b1' });
      expect('text' in herd && herd.text.length).toBeLessThanOrEqual(HERD_MAX_LEN);
      const wv = await botSubmit({ family: 'write_vote', phase: 'answer', question: q, players: PLAYERS, selfId: 'b1' });
      expect('text' in wv && wv.text.length).toBeLessThanOrEqual(BLUFF_MAX_LEN);
      expect(await botSubmit({ family: 'write_vote', phase: 'answer', question: q, players: PLAYERS, selfId: 'b1' })).toEqual(wv);
    }
  });

  it('predict gives a valid choice and guess', async () => {
    const res = await botSubmit({ family: 'predict', phase: 'answer', question: 'q', players: PLAYERS, selfId: 'b1' });
    expect(res.kind).toBe('answer');
    if ('choice' in res) {
      expect(['yes', 'no']).toContain(res.choice);
      expect(res.guess).toBeGreaterThanOrEqual(0);
      expect(res.guess).toBeLessThanOrEqual(100);
    } else {
      throw new Error('expected predict answer');
    }
  });
});
