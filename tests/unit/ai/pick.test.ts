import { afterEach, describe, expect, it } from 'vitest';
import type { ModeId, PublicPlayer, Question, RoomSettings } from '@/lib/contracts/types';
import { PRESETS } from '@/lib/contracts/modes';
import { pickQuestions, seededRng } from '@/lib/ai';

const player = (id: string, isBot = false): PublicPlayer => ({
  id, nickname: id, avatar: '😎', score: 0, isHost: id === 'p1', isBot, online: true, hasCow: false,
});
const PLAYERS = ['p1', 'p2', 'p3', 'p4'].map((id) => player(id));
const settings = (over: Partial<RoomSettings> = {}): RoomSettings => ({
  preset: 'party_mix', playlist: PRESETS.party_mix.playlist, rounds: 8, pack: 'party', spice: 1, anchor: false, ...over,
});

const ORIGINAL_P1 = process.env.P1_MODES;
afterEach(() => {
  if (ORIGINAL_P1 === undefined) delete process.env.P1_MODES;
  else process.env.P1_MODES = ORIGINAL_P1;
});

describe('pickQuestions', () => {
  it('is deterministic for the same rng seed and without an rng', () => {
    const a = pickQuestions({ settings: settings(), players: PLAYERS, count: 8, rng: seededRng(42) });
    const b = pickQuestions({ settings: settings(), players: PLAYERS, count: 8, rng: seededRng(42) });
    expect(a).toEqual(b);
    const c = pickQuestions({ settings: settings(), players: PLAYERS, count: 8 });
    const d = pickQuestions({ settings: settings(), players: PLAYERS, count: 8 });
    expect(c).toEqual(d);
    const e = pickQuestions({ settings: settings(), players: PLAYERS, count: 8, rng: seededRng(43) });
    expect(e.map((r) => r.question.id)).not.toEqual(a.map((r) => r.question.id));
  });

  it('a room-id seeded rng gives different plans for a rematch with the same settings', () => {
    const a = pickQuestions({ settings: settings(), players: PLAYERS, count: 8, rng: seededRng('room-a') });
    const b = pickQuestions({ settings: settings(), players: PLAYERS, count: 8, rng: seededRng('room-b') });
    expect(a.map((r) => r.question.id)).not.toEqual(b.map((r) => r.question.id));
  });

  it('returns exactly count rounds and rotates the playlist in order', () => {
    const plan = pickQuestions({ settings: settings(), players: PLAYERS, count: 12, rng: seededRng(1) });
    expect(plan).toHaveLength(12);
    const playlist = PRESETS.party_mix.playlist;
    plan.forEach((r, n) => expect(r.mode).toBe(playlist[n % playlist.length]));
    plan.forEach((r) => expect(r.question.mode).toBe(r.mode));
  });

  it('filters by spice and by pack (+ party fallback)', () => {
    for (let s = 0; s < 20; s++) {
      const plan = pickQuestions({
        settings: settings({ preset: 'campus', playlist: PRESETS.campus.playlist, pack: 'campus', spice: 0 }),
        players: PLAYERS, count: 12, rng: seededRng(s),
      });
      for (const r of plan) {
        expect(r.question.spice).toBe(0);
        expect(['campus', 'party']).toContain(r.question.pack);
      }
    }
    const trip = pickQuestions({
      settings: settings({ preset: 'trip', playlist: PRESETS.trip.playlist, pack: 'trip', spice: 1 }),
      players: PLAYERS, count: 12, rng: seededRng(3),
    });
    for (const r of trip) {
      expect(r.question.spice).toBeLessThanOrEqual(1);
      expect(['trip', 'party']).toContain(r.question.pack);
    }
    // The room's own pack is preferred over the party fallback.
    expect(trip.filter((r) => r.question.pack === 'trip').length).toBeGreaterThan(trip.length / 2);
  });

  it('never repeats a question within a game', () => {
    const plan = pickQuestions({ settings: settings({ spice: 2 }), players: PLAYERS, count: 12, rng: seededRng(9) });
    const ids = plan.map((r) => r.question.id);
    expect(new Set(ids).size).toBe(ids.length);
    // Even a 20-round marathon of one mode has no repeats while the pool lasts.
    const long = pickQuestions({ settings: settings({ playlist: ['herd'] }), players: PLAYERS, count: 20, rng: seededRng(9) });
    expect(new Set(long.map((r) => r.question.id)).size).toBe(20);
  });

  it('rotates the hot seat round-robin over non-bot players, nobody twice before everyone once', () => {
    const players = [...PLAYERS, player('bot1', true)];
    const plan = pickQuestions({ settings: settings({ playlist: ['hot_seat'] }), players, count: 9, rng: seededRng(5) });
    const subjects = plan.map((r) => r.subjectId);
    expect(subjects.every((s) => s && s !== 'bot1')).toBe(true);
    expect(new Set(subjects.slice(0, 4)).size).toBe(4);
    expect(new Set(subjects.slice(4, 8)).size).toBe(4);
    expect(subjects[8]).toBe(subjects[0]);
    // Only hot_seat gets a subject.
    const mixed = pickQuestions({ settings: settings(), players, count: 10, rng: seededRng(5) });
    for (const r of mixed) expect(r.subjectId !== undefined).toBe(r.mode === 'hot_seat');
  });

  it('skips hot_seat when there are no non-bot players', () => {
    const bots = [player('b1', true), player('b2', true), player('b3', true)];
    const plan = pickQuestions({ settings: settings(), players: bots, count: 8, rng: seededRng(2) });
    expect(plan).toHaveLength(8);
    expect(plan.some((r) => r.mode === 'hot_seat')).toBe(false);
    const only = pickQuestions({ settings: settings({ playlist: ['hot_seat'] }), players: bots, count: 3, rng: seededRng(2) });
    expect(only).toHaveLength(3);
    expect(only.every((r) => r.mode === 'most_likely' && r.subjectId === undefined)).toBe(true);
  });

  it('skips p1 modes unless P1_MODES=true', () => {
    delete process.env.P1_MODES;
    const hh = settings({ preset: 'hacker_house', playlist: PRESETS.hacker_house.playlist, pack: 'hacker_house' });
    const off = pickQuestions({ settings: hh, players: PLAYERS, count: 10, rng: seededRng(1) });
    expect(off.some((r) => r.mode === 'turing')).toBe(false);
    expect(off).toHaveLength(10);
    process.env.P1_MODES = 'true';
    const on = pickQuestions({ settings: hh, players: PLAYERS, count: 10, rng: seededRng(1) });
    expect(on.filter((r) => r.mode === 'turing')).toHaveLength(2);
    const tripPlan = pickQuestions({
      settings: settings({ preset: 'trip', playlist: PRESETS.trip.playlist, pack: 'trip' }), players: PLAYERS, count: 10, rng: seededRng(1),
    });
    for (const r of tripPlan.filter((x) => x.mode === 'bluff')) expect(r.question.truth).toBeTruthy();
  });

  it('keeps {subject}/{random} placeholders in the text (S1 templates them)', () => {
    const plan = pickQuestions({ settings: settings({ playlist: ['hot_seat'] }), players: PLAYERS, count: 3, rng: seededRng(1) });
    for (const r of plan) expect(r.question.text).toContain('{subject}');
  });

  it('mixes in generated questions first, capped at 60%, skipping invalid ones', () => {
    const modes: ModeId[] = ['herd', 'most_likely', 'mind_reader'];
    const generated: Question[] = [];
    for (const mode of modes) {
      for (let n = 0; n < 10; n++) {
        const text = mode === 'most_likely' ? `Most likely to do generated thing ${n}?` : `Generated ${mode} ${n}?`;
        generated.push({ id: `ai-${mode}-${n}`, mode, text, spice: 0, pack: 'ai' });
      }
    }
    generated.push({ id: 'ai-bad-spice', mode: 'herd', text: 'Too spicy?', spice: 2, pack: 'ai' });
    generated.push({ id: 'ai-bad-subject', mode: 'herd', text: 'Where is {subject}?', spice: 0, pack: 'ai' });
    const plan = pickQuestions({
      settings: settings({ playlist: modes, spice: 1 }), players: PLAYERS, generated, count: 10, rng: seededRng(4),
    });
    const gen = plan.filter((r) => r.question.pack === 'ai');
    expect(gen).toHaveLength(6);
    expect(plan.slice(0, 6).every((r) => r.question.pack === 'ai')).toBe(true);
    expect(gen.some((r) => r.question.id.startsWith('ai-bad'))).toBe(false);
  });

  it('falls back to the preset playlist when the room playlist is empty', () => {
    const plan = pickQuestions({ settings: settings({ playlist: [] }), players: PLAYERS, count: 5, rng: seededRng(1) });
    expect(plan.map((r) => r.mode)).toEqual(PRESETS.party_mix.playlist);
  });

  it('a 20-round Hacker House game plays each of its five modes four times, all from its own pack', () => {
    process.env.P1_MODES = 'true';
    const hh = settings({ preset: 'hacker_house', playlist: PRESETS.hacker_house.playlist, pack: 'hacker_house', spice: 1 });
    const plan = pickQuestions({ settings: hh, players: PLAYERS, count: 20, rng: seededRng(7) });
    expect(plan).toHaveLength(20);
    for (const mode of PRESETS.hacker_house.playlist) expect(plan.filter((r) => r.mode === mode), mode).toHaveLength(4);
    expect(plan.every((r) => r.question.pack === 'hacker_house')).toBe(true);
    expect(new Set(plan.map((r) => r.question.id)).size).toBe(20);
  });
});
