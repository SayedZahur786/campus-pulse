// Deterministic host / wrap lines used when AI is off or slow (docs/MASTER_PLAN.md S4 brief P0.6).
import type { FinalResults, ModeId, PublicPlayer, RevealPayload } from '@/lib/contracts/types';
import { HOSTLINE_MAX } from '@/lib/contracts/constants';
import { hashString } from './rng';

type Vars = Record<string, string>;

export const HOST_TEMPLATES = {
  write_vote: [
    '{winner} said "{answer}" and the room said haan bhai. {votes} votes!',
    'Crowd has spoken: {winner} takes it. Everyone else, back to the drawing board.',
    '{winner} came prepared today. "{answer}" is going in the group chat.',
    '"{answer}". {winner}, that was illegal levels of accurate.',
    'Scene kya hai? {winner} owns this round, simple.',
    '{votes} votes for {winner}. Somebody check if they had this pre-written.',
  ],
  write_vote_tie: [
    'Tie at the top! Nobody wins, everybody pretends they meant it.',
    'Democracy is confused. Itna tight round, yaar.',
  ],
  write_vote_none: [
    'Zero votes landed. The room collectively chose violence. Or sleep.',
  ],
  pitch_battle: [
    'Shark verdict: "{answer}" by {winner}. I\'m in for ₹1 crore and a free chai.',
    'Shark verdict: {winner}, this pitch is either genius or a SEBI notice. I\'m in.',
    'Shark verdict: {winner}\'s "{answer}" has more traction than half of HSR. Funded.',
    'Shark verdict: {winner}, send me the deck. Actually don\'t, I\'ve already wired the money.',
  ],
  turing_caught: [
    '{caught} of you sniffed out the AI. Respect, the bots are scared now.',
    'The AI got caught by {caught}. Skynet postponed to next semester.',
  ],
  turing_missed: [
    'Nobody caught the AI. Congratulations, you have been replaced.',
    'Zero votes on the bot. Meanwhile {bot} is getting voted as the AI. Certified Bot energy.',
  ],
  bluff_found: [
    '{found} found the truth. The rest got bluffed like it\'s a first-year viva.',
    'Truth was "{truth}". {fooler} fooled the most people, smooth operator.',
  ],
  bluff_missed: [
    'Nobody found the truth: "{truth}". Liars, all of you. Beautiful.',
  ],
  herd: [
    'The herd says "{majority}". Moo-ve along if you disagreed.',
    '"{majority}" wins. Group chat ka collective brain is one cell, and it\'s this one.',
    'Majority went "{majority}". Sheep behaviour, but make it scoring.',
  ],
  herd_cow: [
    '{cow} is the pink cow. Bhai, who even says that?',
    'Pink cow alert: {cow}. Main character energy, zero teamwork.',
    '{cow} went their own way and got a cow for it. Iconic.',
  ],
  herd_none: [
    'No majority. This group agrees on nothing, which honestly tracks.',
    'Tie for the top. The herd has split, like a Goa plan in the group chat.',
  ],
  pick_player: [
    'The people have decided: {title}. No appeals, no review petition.',
    '{title}, the votes are in and so is the reputation.',
    'Unanimous-ish verdict for {title}. Screenshot this, it\'s evidence now.',
    '{title} getting this title surprised exactly nobody.',
  ],
  predict: [
    '{yes}% said yes, you all guessed {guess}%. Perception gap: {gap} points.',
    'Actual: {yes}%. Average guess: {guess}%. Apne dosto ko jaante bhi ho?',
    '{yes}% yes vs a {guess}% guess. Some of you are lying, and we know who.',
    'Mind reader score: the group said {yes}% yes vs a {guess}% guess. {verdict}',
  ],
} as const;

export const WRAP_TEMPLATES = [
  '{winner} wins the night! Rematch? Ego toh hurt hua hai.',
  'GG! {winner} is champion. Everyone else, the group chat is waiting for your excuses.',
  '{winner} takes the crown. Same time tomorrow, yaar?',
  'That\'s a wrap. {winner} on top, friendships mostly intact.',
  '{winner} won, {award} got the spotlight, and nobody is forgetting tonight.',
  'Final whistle: {winner} is champion. The rest of you, chai is on you.',
] as const;

function fill(t: string, vars: Vars): string {
  return t.replace(/\{(\w+)\}/g, (_, k: string) => vars[k] ?? '');
}

/** Single line, no wrapping quotes, max HOSTLINE_MAX chars (cut on a word boundary). */
export function clampLine(s: string, max = HOSTLINE_MAX): string {
  let out = s.replace(/\s+/g, ' ').trim().replace(/^["'“”]+|["'“”]+$/g, '').trim();
  if (Array.from(out).length <= max) return out;
  const chars = Array.from(out).slice(0, max - 1).join('');
  const cut = chars.lastIndexOf(' ');
  out = (cut > max * 0.6 ? chars.slice(0, cut) : chars).replace(/[\s,;:.-]+$/, '');
  return `${out}…`;
}

const short = (s: string, n = 40) => (Array.from(s).length > n ? `${Array.from(s).slice(0, n - 1).join('')}…` : s);

function nameOf(players: PublicPlayer[], id: string | null | undefined): string {
  if (!id) return 'someone';
  if (id === 'ai') return 'the AI';
  if (id === 'truth') return 'the truth';
  return players.find((p) => p.id === id)?.nickname ?? 'someone';
}

function pickTemplate(list: readonly string[], seed: string): string {
  return list[hashString(seed) % list.length];
}

function listNames(names: string[]): string {
  if (names.length <= 1) return names[0] ?? 'someone';
  return `${names.slice(0, -1).join(', ')} & ${names[names.length - 1]}`;
}

export function templateHostLine(i: { mode: ModeId; question: string; reveal: RevealPayload; players: PublicPlayer[] }): string {
  const { reveal, players } = i;
  const seed = `${i.mode}|${i.question}|${JSON.stringify(reveal).length}`;
  switch (reveal.kind) {
    case 'write_vote': {
      const entries = reveal.entries.filter((e) => !e.removed);
      if (i.mode === 'turing') {
        const ai = entries.filter((e) => e.isAI || e.authorId === 'ai');
        const caught = ai.reduce((n, e) => n + e.voterIds.length, 0);
        if (caught > 0) return clampLine(fill(pickTemplate(HOST_TEMPLATES.turing_caught, seed), { caught: String(caught) }));
        const human = entries.filter((e) => !e.isAI && e.authorId !== 'ai').sort((a, b) => b.voterIds.length - a.voterIds.length)[0];
        const bot = human && human.voterIds.length ? nameOf(players, human.authorId) : 'nobody';
        return clampLine(fill(pickTemplate(HOST_TEMPLATES.turing_missed, seed), { bot }));
      }
      if (i.mode === 'bluff') {
        const truth = entries.find((e) => e.isTruth || e.authorId === 'truth');
        const found = truth?.voterIds.length ?? 0;
        const fooler = entries.filter((e) => !e.isTruth && e.authorId !== 'truth').sort((a, b) => b.voterIds.length - a.voterIds.length)[0];
        const vars = { truth: short(truth?.text ?? 'it'), found: String(found), fooler: nameOf(players, fooler?.authorId) };
        if (found === 0) return clampLine(fill(pickTemplate(HOST_TEMPLATES.bluff_missed, seed), vars));
        const list = fooler && fooler.voterIds.length ? HOST_TEMPLATES.bluff_found : HOST_TEMPLATES.bluff_found.slice(0, 1);
        return clampLine(fill(pickTemplate(list, seed), vars));
      }
      const sorted = [...entries].sort((a, b) => b.voterIds.length - a.voterIds.length);
      const top = sorted[0];
      if (!top || top.voterIds.length === 0) return clampLine(pickTemplate(HOST_TEMPLATES.write_vote_none, seed));
      if (sorted[1] && sorted[1].voterIds.length === top.voterIds.length) {
        return clampLine(pickTemplate(HOST_TEMPLATES.write_vote_tie, seed));
      }
      const vars = { winner: nameOf(players, top.authorId), answer: short(top.text), votes: String(top.voterIds.length) };
      const list = i.mode === 'pitch_battle' ? HOST_TEMPLATES.pitch_battle : HOST_TEMPLATES.write_vote;
      return clampLine(fill(pickTemplate(list, seed), vars));
    }
    case 'herd': {
      if (reveal.cowTo) return clampLine(fill(pickTemplate(HOST_TEMPLATES.herd_cow, seed), { cow: nameOf(players, reveal.cowTo) }));
      if (!reveal.majorityLabel) return clampLine(pickTemplate(HOST_TEMPLATES.herd_none, seed));
      return clampLine(fill(pickTemplate(HOST_TEMPLATES.herd, seed), { majority: short(reveal.majorityLabel, 30) }));
    }
    case 'pick_player': {
      const names = reveal.titleTo.map((id) => nameOf(players, id));
      return clampLine(fill(pickTemplate(HOST_TEMPLATES.pick_player, seed), { title: listNames(names) }));
    }
    case 'predict': {
      const gap = Math.abs(Math.round(reveal.avgGuess) - reveal.yesPct);
      const verdict = gap <= 10 ? 'Telepathic squad.' : gap <= 25 ? 'Close-ish, yaar.' : 'You do not know your friends.';
      return clampLine(fill(pickTemplate(HOST_TEMPLATES.predict, seed), {
        yes: String(reveal.yesPct), guess: String(Math.round(reveal.avgGuess)), gap: String(gap), verdict,
      }));
    }
    default:
      return '';
  }
}

export function templateWrapLine(i: { final: FinalResults; players: PublicPlayer[] }): string {
  const winner = nameOf(i.players, i.final.winnerId);
  const award = i.final.awards.find((a) => a.playerId !== i.final.winnerId) ?? i.final.awards[0];
  const vars = { winner, award: award ? nameOf(i.players, award.playerId) : winner };
  const list = award ? WRAP_TEMPLATES : WRAP_TEMPLATES.filter((t) => !t.includes('{award}'));
  return clampLine(fill(pickTemplate(list, `${i.final.winnerId}|${i.final.standings.length}`), vars));
}
