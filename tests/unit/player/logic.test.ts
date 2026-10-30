import { describe, expect, it } from 'vitest';
import { ApiCallError } from '@/lib/client/api';
import { FIXTURES } from '@/lib/mock/fixtures';
import { EXTRA_FIXTURES } from '@/lib/mock/extra-s2';
import {
  answerMaxLen, canStart, errorMessage, inviteText, myDelta, pickScreen, rankOf, shouldAutoAdvance, standings, whatsappLink,
} from '@/components/player/logic';

describe('player logic', () => {
  it('maps API errors to friendly messages', () => {
    expect(errorMessage(new ApiCallError('MODERATED', 'flagged', 422))).toBe('Too spicy, try again');
    expect(errorMessage(new ApiCallError('BAD_PHASE', 'Phase is over', 409))).toBe('Phase is over');
    expect(errorMessage(new ApiCallError('INTERNAL', 'Network error', 0))).toBe('Network error');
    expect(errorMessage(new Error('boom'))).toBe('Something went wrong, try again');
  });

  it('builds a WhatsApp invite deeplink', () => {
    const link = whatsappLink('ABCDE', 'https://pulse.app');
    expect(link.startsWith('https://wa.me/?text=')).toBe(true);
    expect(decodeURIComponent(link.split('text=')[1])).toBe(inviteText('ABCDE', 'https://pulse.app'));
    expect(inviteText('ABCDE', 'https://pulse.app')).toContain('https://pulse.app/j/ABCDE');
  });

  it('reads my delta from the reveal', () => {
    expect(myDelta(FIXTURES.hot_seat_reveal)).toBe(450);
    expect(myDelta(FIXTURES.hot_seat_vote)).toBeNull();
    expect(myDelta(FIXTURES.herd_reveal_tie)).toBe(0);
  });

  it('sorts standings with the cow rule from final results', () => {
    const s = standings(FIXTURES.ended);
    expect(s[0].player.nickname).toBe('Priya');
    expect(s[1].player.nickname).toBe('Rohan');
    expect(rankOf(FIXTURES.ended)).toBe(3);
    // Between rounds: plain score order.
    const live = standings(FIXTURES.hot_seat_reveal);
    expect(live.map((r) => r.player.score)).toEqual([...live.map((r) => r.player.score)].sort((a, b) => b - a));
    expect(live[0].rank).toBe(1);
  });

  it('only lets the lobby start with 3+ players', () => {
    expect(canStart(FIXTURES.lobby_host)).toBe(true);
    expect(canStart(EXTRA_FIXTURES.lobby_host_small)).toBe(false);
  });

  it('uses the mode max length for answers', () => {
    expect(answerMaxLen('herd')).toBe(30);
    expect(answerMaxLen('hot_seat')).toBe(90);
    expect(answerMaxLen('bluff')).toBe(60);
  });

  it('picks the right screen for each fixture', () => {
    const none = new Set<string>();
    expect(pickScreen(FIXTURES.lobby_host, none)).toBe('lobby');
    expect(pickScreen(FIXTURES.hot_seat_intro, none)).toBe('intro');
    expect(pickScreen(FIXTURES.hot_seat_answer_writer, none)).toBe('write');
    expect(pickScreen(FIXTURES.hot_seat_answer_subject, none)).toBe('subject');
    expect(pickScreen(FIXTURES.hot_seat_answer_submitted, none)).toBe('waiting');
    expect(pickScreen(FIXTURES.hot_seat_vote, none)).toBe('ballot');
    expect(pickScreen(FIXTURES.most_likely_vote, none)).toBe('pick');
    expect(pickScreen(FIXTURES.mind_reader_answer, none)).toBe('predict');
    expect(pickScreen(FIXTURES.herd_answer, none)).toBe('write');
    expect(pickScreen(FIXTURES.herd_reveal_cow, none)).toBe('reveal');
    expect(pickScreen(FIXTURES.late_joiner_spectator, none)).toBe('spectator');
    expect(pickScreen(FIXTURES.ended, none)).toBe('ended');
    expect(pickScreen(EXTRA_FIXTURES.not_in_room, none)).toBe('not_in_room');
    // A local submit flips to waiting before the server catches up.
    const r = FIXTURES.hot_seat_vote.round!;
    expect(pickScreen(FIXTURES.hot_seat_vote, new Set([`${r.id}:vote`]))).toBe('waiting');
  });

  it('auto-advances once per phase, retrying only after the cooldown', () => {
    const attempts = new Map<string, number>();
    expect(shouldAutoAdvance({ secondsLeft: 3, key: 'r:answer', attempts, now: 0, inRoom: true })).toBe(false);
    expect(shouldAutoAdvance({ secondsLeft: 0, key: 'r:answer', attempts, now: 0, inRoom: false })).toBe(false);
    expect(shouldAutoAdvance({ secondsLeft: 0, key: 'r:answer', attempts, now: 1000, inRoom: true })).toBe(true);
    attempts.set('r:answer', 1000);
    expect(shouldAutoAdvance({ secondsLeft: 0, key: 'r:answer', attempts, now: 2000, inRoom: true })).toBe(false);
    expect(shouldAutoAdvance({ secondsLeft: 0, key: 'r:answer', attempts, now: 6000, inRoom: true })).toBe(true);
    expect(shouldAutoAdvance({ secondsLeft: 0, key: 'r:vote', attempts, now: 2000, inRoom: true })).toBe(true);
  });
});

describe('safeSeconds', () => {
  it('hides invalid timers', async () => {
    const { safeSeconds } = await import('@/components/player/logic');
    expect(safeSeconds(Number.NaN)).toBeNull();
    expect(safeSeconds(null)).toBeNull();
    expect(safeSeconds(-2)).toBe(0);
    expect(safeSeconds(7)).toBe(7);
  });
});
