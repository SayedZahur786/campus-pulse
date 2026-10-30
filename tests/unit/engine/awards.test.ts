import { describe, expect, it } from 'vitest';
import { computeFinal, standings, type FinalPlayer } from '@/lib/engine/awards';
import { behaviour, kindForPhase, nextPhase } from '@/lib/engine/modes';
import { normalize, templateQuestion, withTimeout } from '@/lib/engine/util';

const p = (id: string, score: number, joinedAt: number, extra: Partial<FinalPlayer> = {}): FinalPlayer =>
  ({ id, nickname: id, score, hasCow: false, joinedAt, stats: {}, ...extra });

describe('standings + pink cow rule', () => {
  it('sorts by score, ties go to the earlier joiner', () => {
    expect(standings([p('a', 100, 2), p('b', 300, 3), p('c', 100, 1)]).map((s) => s.playerId)).toEqual(['b', 'c', 'a']);
  });
  it('cow holder on top drops to #2 and #2 becomes the winner', () => {
    const f = computeFinal([p('a', 900, 1, { hasCow: true }), p('b', 500, 2), p('c', 100, 3)]);
    expect(f.standings.map((s) => [s.playerId, s.rank])).toEqual([['b', 1], ['a', 2], ['c', 3]]);
    expect(f.winnerId).toBe('b');
    expect(f.awards.find((a) => a.id === 'champion')?.playerId).toBe('b');
  });
  it('cow holder not on top keeps their place', () => {
    expect(standings([p('a', 900, 1), p('b', 500, 2, { hasCow: true })]).map((s) => s.playerId)).toEqual(['a', 'b']);
  });
});

describe('awards', () => {
  it('skips awards with no eligible data', () => {
    const f = computeFinal([p('a', 10, 1), p('b', 5, 2)]);
    expect(f.awards.map((a) => a.id)).toEqual(['champion']);
  });
  it('assigns each award to the best player, ties to the earlier joiner', () => {
    const f = computeFinal([
      p('a', 10, 1, { stats: { herdHits: 2, wvVotes: 3, guessErr: 30, guessN: 3 } }),
      p('b', 20, 2, { stats: { herdHits: 2, cows: 1, turingWrong: 4, titles: 2, guessErr: 10, guessN: 2 } }),
    ]);
    const by = Object.fromEntries(f.awards.map((a) => [a.id, a.playerId]));
    expect(by).toEqual({
      champion: 'b', most_in_sync: 'a', mind_reader: 'b', chaos_agent: 'b', crowd_favourite: 'a',
      certified_bot: 'b', main_character: 'b',
    });
  });
});

describe('modes + util', () => {
  it('phase order per family', () => {
    expect(nextPhase('hot_seat', 'answer')).toBe('vote');
    expect(nextPhase('herd', 'answer')).toBe('reveal');
    expect(nextPhase('most_likely', 'intro')).toBe('vote');
    expect(nextPhase('mind_reader', 'reveal')).toBe('done');
    expect(kindForPhase('intro')).toBeNull();
  });
  it('mode behaviour flags', () => {
    expect(behaviour('turing').injectAI).toBe(true);
    expect(behaviour('bluff')).toMatchObject({ addTruth: true, maxLen: 60 });
    expect(behaviour('herd').maxLen).toBe(30);
    expect(behaviour('hot_seat').seatBonus).toBe(true);
  });
  it('templates {subject} and {random}', () => {
    expect(templateQuestion('{subject} vs {random}', { subjectName: 'Riya', randomName: 'Arjun' })).toBe('Riya vs Arjun');
  });
  it('normalize strips case, spaces and punctuation', () => {
    expect(normalize(' Ganges  River-Dolphin! ')).toBe(normalize('ganges river dolphin'));
  });
  it('withTimeout falls back on a slow or failing promise', async () => {
    expect(await withTimeout(new Promise<number>((r) => setTimeout(() => r(1), 200)), 20, 0, 't')).toBe(0);
    expect(await withTimeout(() => Promise.reject(new Error('boom')), 50, 7, 't')).toBe(7);
    expect(await withTimeout(Promise.resolve(3), 50, 0, 't')).toBe(3);
  });
});
