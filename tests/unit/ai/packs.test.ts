import { describe, expect, it } from 'vitest';
import type { ModeId, PackId } from '@/lib/contracts/types';
import { MODES } from '@/lib/contracts/modes';
import party from '@/content/packs/party.json';
import hackerHouse from '@/content/packs/hacker_house.json';
import trip from '@/content/packs/trip.json';
import campus from '@/content/packs/campus.json';
import { questionProblem, SEED_PACKS } from '@/lib/ai/packs';
import { quickModerate } from '@/lib/ai';

const RAW: Record<PackId, unknown[]> = { party, hacker_house: hackerHouse, trip, campus };
const ALLOWED_KEYS = new Set(['id', 'mode', 'text', 'spice', 'pack', 'truth']);

const MINIMUMS: Record<ModeId, number> = {
  hot_seat: 80, herd: 80, most_likely: 80, mind_reader: 60, pitch_battle: 50, turing: 30, bluff: 30,
};

describe('content packs', () => {
  it('every raw item is a valid Question for its pack with no extra keys', () => {
    for (const [pack, items] of Object.entries(RAW) as [PackId, unknown[]][]) {
      for (const item of items) {
        const problem = questionProblem(item, pack);
        expect(problem, `${pack}: ${JSON.stringify(item)}`).toBeNull();
        for (const k of Object.keys(item as object)) expect(ALLOWED_KEYS.has(k), `${pack} key ${k}`).toBe(true);
      }
      // Nothing was dropped at load time.
      expect(SEED_PACKS[pack].length).toBe(items.length);
    }
  });

  const all = Object.values(SEED_PACKS).flat();

  it('ids are unique and stable-looking', () => {
    const ids = all.map((q) => q.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^(party|hh|trip|campus)-(hs|he|ml|mr|pb|tu|bl)-\d{3}$/);
  });

  it('texts are unique across packs', () => {
    const norm = all.map((q) => q.text.toLowerCase().replace(/[^\p{L}\p{N}{}]+/gu, ''));
    const dupes = norm.filter((t, n) => norm.indexOf(t) !== n);
    expect(dupes).toEqual([]);
  });

  it('meets the minimum count per mode', () => {
    for (const mode of Object.keys(MODES) as ModeId[]) {
      const n = all.filter((q) => q.mode === mode).length;
      expect(n, mode).toBeGreaterThanOrEqual(MINIMUMS[mode]);
    }
    expect(all.filter((q) => q.mode === 'most_likely' && q.spice <= 1).length).toBeGreaterThanOrEqual(60);
  });

  it('{subject} only in hot_seat, and every hot_seat has it', () => {
    for (const q of all) expect(q.text.includes('{subject}'), q.id).toBe(q.mode === 'hot_seat');
  });

  it('mode-specific shape rules hold', () => {
    for (const q of all) {
      if (q.mode === 'most_likely') expect(q.text, q.id).toMatch(/^Most likely to .+\?$/);
      if (q.mode === 'bluff') {
        expect(q.truth, q.id).toBeTruthy();
        expect(q.truth!.length, q.id).toBeLessThanOrEqual(60);
      } else {
        expect(q.truth, q.id).toBeUndefined();
      }
      if (q.mode !== 'pitch_battle') expect(q.text.includes('___'), q.id).toBe(false);
    }
  });

  it('campus pack is fully clean (spice 0) and every pack can serve every playlist mode at spice 0', () => {
    expect(SEED_PACKS.campus.every((q) => q.spice === 0)).toBe(true);
    for (const mode of Object.keys(MODES) as ModeId[]) {
      const zero = [...SEED_PACKS.party].filter((q) => q.mode === mode && q.spice === 0).length;
      expect(zero, `party spice-0 ${mode}`).toBeGreaterThanOrEqual(5);
    }
  });

  it('every pack text passes quickModerate', () => {
    for (const q of all) {
      expect(quickModerate(q.text.replaceAll('{subject}', 'Rohan')), q.id).toBe(true);
      if (q.truth) expect(quickModerate(q.truth), q.id).toBe(true);
    }
  });
});
