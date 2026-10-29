import { describe, expect, it } from 'vitest';
import { MODES, PRESETS } from '@/lib/contracts/modes';
import { FIXTURES } from '@/lib/mock/fixtures';
import { submitBody } from '@/lib/contracts/api';

describe('contracts', () => {
  it('every preset only uses defined modes', () => {
    for (const p of Object.values(PRESETS)) for (const m of p.playlist) expect(MODES[m]).toBeDefined();
  });

  it('fixtures cover every P0 mode', () => {
    const keys = Object.keys(FIXTURES);
    for (const m of ['hot_seat', 'herd', 'most_likely', 'mind_reader', 'pitch_battle']) {
      expect(keys.some((k) => k.startsWith(m) && k.includes('reveal'))).toBe(true);
    }
    expect(keys.length).toBeGreaterThanOrEqual(18);
  });

  it('submit body accepts each shape and rejects garbage', () => {
    const roundId = '11111111-1111-4111-8111-111111111111';
    expect(submitBody.safeParse({ roundId, kind: 'answer', text: 'Maggi' }).success).toBe(true);
    expect(submitBody.safeParse({ roundId, kind: 'answer', choice: 'yes', guess: 40 }).success).toBe(true);
    expect(submitBody.safeParse({ roundId, kind: 'vote', ballotId: 'b1' }).success).toBe(true);
    expect(submitBody.safeParse({ roundId, kind: 'answer', choice: 'yes', guess: 140 }).success).toBe(false);
    expect(submitBody.safeParse({ roundId, kind: 'answer', text: '' }).success).toBe(false);
  });
});
