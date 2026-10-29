import { describe, expect, it } from 'vitest';
import { AppError } from '@/lib/contracts/api';
import { REMOVED_TEXT } from '@/lib/contracts/constants';
import { buildBallot, score, validateAnswer, validateVote } from '@/lib/engine/families/writeVote';
import type { PrivateEntry } from '@/lib/engine/types';
import { seededRng } from '@/lib/engine/util';

const P = ['a', 'b', 'c', 'd'];
const entries = (...authors: string[]): PrivateEntry[] => authors.map((a, i) => ({ id: `e${i}`, authorId: a, text: `t${i}` }));
const codeOf = (fn: () => unknown) => {
  try { fn(); } catch (e) { return (e as AppError).code; }
  return null;
};
const writeVote = (r: ReturnType<typeof score>) => {
  if (r.reveal.kind !== 'write_vote') throw new Error('wrong kind');
  return r.reveal.entries;
};

describe('write_vote validation', () => {
  it('hot seat subject cannot answer', () => {
    expect(codeOf(() => validateAnswer('hot_seat', 'lol', { userId: 'a', subjectId: 'a' }))).toBe('BAD_PHASE');
  });
  it('trims and accepts a normal answer', () => {
    expect(validateAnswer('hot_seat', '  no   maggi  ', { userId: 'b', subjectId: 'a' })).toBe('no maggi');
  });
  it('rejects answers over the mode max length (90, bluff 60)', () => {
    expect(codeOf(() => validateAnswer('pitch_battle', 'x'.repeat(91), { userId: 'a' }))).toBe('INVALID_INPUT');
    expect(validateAnswer('pitch_battle', 'x'.repeat(90), { userId: 'a' })).toHaveLength(90);
    expect(codeOf(() => validateAnswer('bluff', 'x'.repeat(61), { userId: 'a', truth: 'y' }))).toBe('INVALID_INPUT');
  });
  it('bluff rejects a fake matching the truth (case/space/punctuation-insensitive)', () => {
    let msg = '';
    try { validateAnswer('bluff', 'ganges river-dolphin!', { userId: 'a', truth: 'Ganges River Dolphin' }); } catch (e) { msg = (e as Error).message; }
    expect(msg).toBe('too close to the truth, try another');
    expect(validateAnswer('bluff', 'Bengal tiger', { userId: 'a', truth: 'Ganges River Dolphin' })).toBe('Bengal tiger');
  });
  it('rejects voting for your own answer', () => {
    expect(codeOf(() => validateVote('e0', { userId: 'a', entries: entries('a', 'b') }))).toBe('INVALID_INPUT');
    expect(codeOf(() => validateVote('e1', { userId: 'a', entries: entries('a', 'b') }))).toBeNull();
  });
  it('rejects unknown and removed ballot ids', () => {
    expect(codeOf(() => validateVote('zzz', { userId: 'a', entries: entries('b') }))).toBe('INVALID_INPUT');
    const e = [{ id: 'r', authorId: 'b', text: 'bad', removed: true }];
    expect(codeOf(() => validateVote('r', { userId: 'a', entries: e }))).toBe('INVALID_INPUT');
  });
});

describe('buildBallot', () => {
  let n = 0;
  const makeId = () => `id${n++}`;
  it('hides authors, shows removed text, includes AI answers and the truth', () => {
    const { ballot, priv } = buildBallot({
      answers: [{ userId: 'a', text: 'one', flagged: false }, { userId: 'b', text: 'nasty', flagged: true }],
      injected: ['ai says'], truth: 'the truth', rng: seededRng('x'), makeId,
    });
    expect(ballot).toHaveLength(4);
    expect(ballot.every((b) => Object.keys(b).sort().join() === 'id,text')).toBe(true);
    expect(ballot.find((b) => b.text === 'nasty')).toBeUndefined();
    expect(ballot.filter((b) => b.text === REMOVED_TEXT)).toHaveLength(1);
    expect(priv.map((p) => p.authorId).sort()).toEqual(['a', 'ai', 'b', 'truth']);
    expect(ballot.map((b) => b.id)).toEqual(priv.map((p) => p.id));
  });
  it('is deterministic for the same seed', () => {
    const mk = () => buildBallot({
      answers: P.map((u) => ({ userId: u, text: u, flagged: false })), rng: seededRng('s'), makeId: () => 'x',
    }).priv.map((p) => p.authorId);
    expect(mk()).toEqual(mk());
  });
});

describe('hot seat scoring', () => {
  const base = { mode: 'hot_seat' as const, subjectId: 'a', playerIds: P };
  it('+100 per vote received', () => {
    const r = score({ ...base, entries: entries('b', 'c', 'd'), votes: [{ userId: 'c', ballotId: 'e0' }, { userId: 'd', ballotId: 'e0' }, { userId: 'b', ballotId: 'e1' }] });
    expect(r.deltas).toEqual({ a: 0, b: 200, c: 100, d: 0 });
  });
  it("seat's pick: +150 to the author, +50 to the subject, seatPick flag", () => {
    const r = score({ ...base, entries: entries('b', 'c', 'd'), votes: [{ userId: 'a', ballotId: 'e2' }] });
    expect(r.deltas).toEqual({ a: 50, b: 0, c: 0, d: 250 });
    const e = writeVote(r).find((x) => x.id === 'e2')!;
    expect(e.seatPick).toBe(true);
    expect(e.voterIds).toEqual(['a']);
  });
  it('ignores self-votes and duplicate votes', () => {
    const r = score({ ...base, entries: entries('b', 'c', 'd'), votes: [{ userId: 'b', ballotId: 'e0' }, { userId: 'c', ballotId: 'e0' }, { userId: 'c', ballotId: 'e2' }] });
    expect(r.deltas.b).toBe(100);
    expect(r.deltas.d).toBe(0);
  });
  it('flagged author gets 0 for the round and the entry is marked removed', () => {
    const ents = entries('b', 'c', 'd');
    ents[0].removed = true;
    const r = score({ ...base, entries: ents, votes: [{ userId: 'c', ballotId: 'e0' }, { userId: 'b', ballotId: 'e1' }] });
    expect(r.deltas.b).toBe(0);
    expect(r.deltas.c).toBe(100);
    const e = writeVote(r).find((x) => x.id === 'e0')!;
    expect(e.removed).toBe(true);
    expect(e.text).toBe(REMOVED_TEXT);
  });
  it('counts Crowd Favourite votes in stats', () => {
    const r = score({ ...base, entries: entries('b', 'c'), votes: [{ userId: 'a', ballotId: 'e0' }, { userId: 'd', ballotId: 'e0' }] });
    expect(r.stats.b?.wvVotes).toBe(2);
  });
});

describe('pitch battle scoring', () => {
  const base = { mode: 'pitch_battle' as const, playerIds: P };
  it('+100 per vote plus +200 to the outright winner', () => {
    const r = score({ ...base, entries: entries('a', 'b', 'c', 'd'), votes: [{ userId: 'a', ballotId: 'e1' }, { userId: 'c', ballotId: 'e1' }, { userId: 'b', ballotId: 'e3' }] });
    expect(r.deltas).toEqual({ a: 0, b: 400, c: 0, d: 100 });
  });
  it('splits the winner bonus on a tie, rounded down to 10', () => {
    const r = score({ ...base, entries: entries('a', 'b', 'c', 'd'), votes: [{ userId: 'a', ballotId: 'e1' }, { userId: 'b', ballotId: 'e2' }, { userId: 'c', ballotId: 'e3' }] });
    // 3-way tie: 200/3 = 66.6 → 60 each
    expect(r.deltas).toEqual({ a: 0, b: 160, c: 160, d: 160 });
  });
  it('two-way tie splits 100/100', () => {
    const r = score({ ...base, entries: entries('a', 'b', 'c', 'd'), votes: [{ userId: 'a', ballotId: 'e1' }, { userId: 'b', ballotId: 'e2' }] });
    expect(r.deltas.b).toBe(200);
    expect(r.deltas.c).toBe(200);
  });
  it('no votes → no winner bonus', () => {
    const r = score({ ...base, entries: entries('a', 'b'), votes: [] });
    expect(Object.values(r.deltas).every((d) => d === 0)).toBe(true);
  });
});

describe('turing scoring (P1)', () => {
  const base = { mode: 'turing' as const, playerIds: P };
  it('+100 for spotting the AI, +50 per wrong vote to the human author', () => {
    const ents = entries('a', 'b', 'ai', 'c');
    const r = score({ ...base, entries: ents, votes: [
      { userId: 'a', ballotId: 'e2' }, { userId: 'b', ballotId: 'e0' }, { userId: 'c', ballotId: 'e0' }, { userId: 'd', ballotId: 'e2' },
    ] });
    expect(r.deltas).toEqual({ a: 200, b: 0, c: 0, d: 100 });
    expect(r.stats.a?.turingWrong).toBe(2);
    const ai = writeVote(r).find((x) => x.authorId === 'ai')!;
    expect(ai.isAI).toBe(true);
    expect(ai.voterIds.sort()).toEqual(['a', 'd']);
  });
  it('voting for your own answer does not count', () => {
    const r = score({ ...base, entries: entries('a', 'ai'), votes: [{ userId: 'a', ballotId: 'e0' }] });
    expect(r.deltas.a).toBe(0);
  });
});

describe('bluff scoring (P1)', () => {
  const base = { mode: 'bluff' as const, playerIds: P };
  it('+100 for picking the truth, +50 per player fooled', () => {
    const ents = entries('a', 'b', 'truth');
    const r = score({ ...base, entries: ents, votes: [
      { userId: 'a', ballotId: 'e2' }, { userId: 'b', ballotId: 'e0' }, { userId: 'c', ballotId: 'e0' }, { userId: 'd', ballotId: 'e1' },
    ] });
    expect(r.deltas).toEqual({ a: 200, b: 50, c: 0, d: 0 });
    expect(writeVote(r).find((x) => x.authorId === 'truth')!.isTruth).toBe(true);
  });
});
