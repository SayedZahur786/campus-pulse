import { describe, expect, it } from 'vitest';
import type { AppError } from '@/lib/contracts/api';
import * as herd from '@/lib/engine/families/herd';
import * as pickPlayer from '@/lib/engine/families/pickPlayer';
import * as predict from '@/lib/engine/families/predict';

const codeOf = (fn: () => unknown) => {
  try { fn(); } catch (e) { return (e as AppError).code; }
  return null;
};
const cl = (label: string, ...memberIds: string[]): herd.Cluster => ({ label, memberIds, answers: memberIds.map(() => label) });
const P5 = ['a', 'b', 'c', 'd', 'e'];

describe('herd', () => {
  it('rejects answers over 30 chars', () => {
    expect(codeOf(() => herd.validateAnswer('x'.repeat(31)))).toBe('INVALID_INPUT');
    expect(herd.validateAnswer(' Maggi ')).toBe('Maggi');
  });
  it('+100 to each member of the single largest cluster', () => {
    const r = herd.score([cl('maggi', 'a', 'b', 'c'), cl('chai', 'd', 'e')], P5);
    expect(r.deltas).toEqual({ a: 100, b: 100, c: 100, d: 0, e: 0 });
    expect(r.stats.a?.herdHits).toBe(1);
    expect(r.reveal.kind === 'herd' && r.reveal.majorityLabel).toBe('maggi');
  });
  it('tied largest clusters → no majority, nobody scores', () => {
    const r = herd.score([cl('maggi', 'a', 'b'), cl('chai', 'c', 'd'), cl('dosa', 'e')], P5);
    expect(Object.values(r.deltas).every((d) => d === 0)).toBe(true);
    expect(r.reveal.kind === 'herd' && r.reveal.majorityLabel).toBeNull();
  });
  it('pink cow: exactly one singleton while everyone else is in clusters of 2+', () => {
    const r = herd.score([cl('maggi', 'a', 'b'), cl('chai', 'c', 'd'), cl('dosa', 'e')], P5);
    expect(r.cowTo).toBe('e');
    expect(r.stats.e?.cows).toBe(1);
  });
  it('no cow when there are two singletons', () => {
    const r = herd.score([cl('maggi', 'a', 'b', 'c'), cl('chai', 'd'), cl('dosa', 'e')], P5);
    expect(r.cowTo).toBeNull();
  });
  it('no cow when everyone is alone', () => {
    expect(herd.score([cl('x', 'a'), cl('y', 'b'), cl('z', 'c')], ['a', 'b', 'c']).cowTo).toBeNull();
  });
  it('fallback clustering is case/space/punctuation-insensitive', () => {
    const c = herd.fallbackClusters([{ userId: 'a', text: 'Maggi!' }, { userId: 'b', text: ' maggi' }, { userId: 'c', text: 'Chai' }]);
    expect(c.map((x) => x.memberIds.length).sort()).toEqual([1, 2]);
  });
  it('repairClusters drops unknown/duplicate ids and re-adds forgotten players', () => {
    const answers = [{ userId: 'a', text: 'maggi' }, { userId: 'b', text: 'Maggi noodles' }, { userId: 'c', text: 'chai' }];
    const fixed = herd.repairClusters(answers, [{ label: 'Maggi', memberIds: ['a', 'b', 'zzz', 'a'] }]);
    expect(fixed).toEqual([
      { label: 'Maggi', memberIds: ['a', 'b'], answers: ['maggi', 'Maggi noodles'] },
      { label: 'chai', memberIds: ['c'], answers: ['chai'] },
    ]);
  });
  it('repairClusters with null (AI failed) falls back to normalized grouping', () => {
    const fixed = herd.repairClusters([{ userId: 'a', text: 'x' }, { userId: 'b', text: 'X' }], null);
    expect(fixed).toHaveLength(1);
    expect(fixed[0].memberIds).toEqual(['a', 'b']);
  });
});

describe('most likely (pick_player)', () => {
  it('rejects self-votes and unknown players', () => {
    expect(codeOf(() => pickPlayer.validateVote('a', { userId: 'a', playerIds: P5 }))).toBe('INVALID_INPUT');
    expect(codeOf(() => pickPlayer.validateVote('q', { userId: 'a', playerIds: P5 }))).toBe('INVALID_INPUT');
    expect(codeOf(() => pickPlayer.validateVote('b', { userId: 'a', playerIds: P5 }))).toBeNull();
  });
  it('+50 to each voter who picked the title holder; receiving votes gives nothing', () => {
    const r = pickPlayer.score([
      { userId: 'a', playerId: 'c' }, { userId: 'b', playerId: 'c' }, { userId: 'c', playerId: 'a' }, { userId: 'd', playerId: 'e' },
    ], P5);
    expect(r.deltas).toEqual({ a: 50, b: 50, c: 0, d: 0, e: 0 });
    expect(r.reveal.kind === 'pick_player' && r.reveal.titleTo).toEqual(['c']);
    expect(r.stats.c?.titles).toBe(1);
  });
  it('ties share the title', () => {
    const r = pickPlayer.score([{ userId: 'a', playerId: 'b' }, { userId: 'b', playerId: 'a' }, { userId: 'c', playerId: 'a' }, { userId: 'd', playerId: 'b' }], P5);
    expect(r.reveal.kind === 'pick_player' && [...r.reveal.titleTo].sort()).toEqual(['a', 'b']);
    expect(r.deltas).toEqual({ a: 50, b: 50, c: 50, d: 50, e: 0 });
  });
  it('no votes → no title', () => {
    const r = pickPlayer.score([], P5);
    expect(r.reveal.kind === 'pick_player' && r.reveal.titleTo).toEqual([]);
  });
});

describe('mind reader (predict)', () => {
  it('validates choice and guess range', () => {
    expect(codeOf(() => predict.validateAnswer('maybe', 10))).toBe('INVALID_INPUT');
    expect(codeOf(() => predict.validateAnswer('yes', 101))).toBe('INVALID_INPUT');
    expect(predict.validateAnswer('no', 0)).toEqual({ choice: 'no', guess: 0 });
  });
  it('points = max(0, 100 - 2|guess - yesPct|) rounded to nearest 5', () => {
    expect(predict.guessPoints(50, 50)).toBe(100);
    expect(predict.guessPoints(40, 67)).toBe(45);   // 100 - 54 = 46 → 45
    expect(predict.guessPoints(0, 100)).toBe(0);
    expect(predict.guessPoints(63, 67)).toBe(90);   // 92 → 90
  });
  it('yesPct, avgGuess and per-player reveal', () => {
    const r = predict.score([
      { userId: 'a', choice: 'yes', guess: 70 }, { userId: 'b', choice: 'yes', guess: 60 }, { userId: 'c', choice: 'no', guess: 20 },
    ], ['a', 'b', 'c']);
    if (r.reveal.kind !== 'predict') throw new Error('kind');
    expect(r.reveal.yesPct).toBe(67);
    expect(r.reveal.avgGuess).toBe(50);
    expect(r.deltas).toEqual({ a: 95, b: 85, c: 5 });
    expect(r.stats.c).toEqual({ guessErr: 47, guessN: 1 });
  });
});
