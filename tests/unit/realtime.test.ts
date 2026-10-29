import { describe, expect, it } from 'vitest';
import { isStale, measureSkew, pickNewer, secondsLeft } from '@/lib/realtime/sync';
import { FIXTURES } from '@/lib/mock/fixtures';

const state = (version: number) => ({ ...FIXTURES.lobby_host, version });

describe('realtime sync helpers', () => {
  it('measures skew as server minus local', () => {
    expect(measureSkew('2026-10-30T20:00:05.000Z', Date.parse('2026-10-30T20:00:00.000Z'))).toBe(5000);
    expect(measureSkew('not a date', 123)).toBe(0);
  });

  it('counts down using skew-corrected time and never goes negative', () => {
    const end = '2026-10-30T20:00:10.000Z';
    const local = Date.parse('2026-10-30T20:00:00.000Z');
    expect(secondsLeft(end, local, 0)).toBe(10);
    expect(secondsLeft(end, local, 2500)).toBe(8); // server is 2.5s ahead → 7.5s left → ceil 8
    expect(secondsLeft(end, local + 20_000, 0)).toBe(0);
    expect(secondsLeft(null, local, 0)).toBeNull();
  });

  it('never applies an older version', () => {
    expect(pickNewer(state(5), state(4)).version).toBe(5);
    expect(pickNewer(state(5), state(6)).version).toBe(6);
    expect(pickNewer(null, state(1)).version).toBe(1);
  });

  it('only refetches on a strictly newer numeric ping', () => {
    expect(isStale(state(5), 6)).toBe(true);
    expect(isStale(state(5), 5)).toBe(false);
    expect(isStale(state(5), '9')).toBe(false);
    expect(isStale(null, 1)).toBe(true);
  });
});
