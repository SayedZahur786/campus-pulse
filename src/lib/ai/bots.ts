// Deterministic answers for Chai Bot players and Turing injections (no network).
import { hashString, pickOne, seededRng, shuffle } from './rng';

/** Herd answers (≤ 30 chars, HERD_MAX_LEN): popular picks so bots sometimes join the majority. */
export const BOT_HERD_ANSWERS = [
  'Maggi', 'Chai', 'Biryani', 'Sleep', 'Goa', 'Momos', 'Netflix', 'Pizza', 'Coffee', 'Instagram', 'Mom', 'Vada pav',
] as const;

/** Write-vote answers. Kept ≤ 60 chars so they fit every write_vote mode (bluff is the tightest at 60). */
export const BOT_WRITE_ANSWERS = [
  'Bhai, ek aur Maggi and then we talk',
  'Whatever it is, it needs a pitch deck',
  'Honestly? Chai first, decisions later',
  'Sleeping through it with full confidence',
  'Asking ChatGPT and pretending I knew',
  'Starting a WhatsApp group about it',
  'Jugaad. Always jugaad.',
  'Blaming the Wi-Fi, as is tradition',
  'Ordering Swiggy and calling it strategy',
  'A 10-step plan, executed by step 2',
  'Putting it on LinkedIn as a learning',
  'Splitwise will remember this',
  'Same as last time, but louder',
  'One word: vibes',
  'Calling mummy for advice',
  'It\'s giving 3am hostel energy',
] as const;

/** Generic, human-sounding Turing answers. The style pass in turingFallback makes them blend in. */
export const TURING_FALLBACKS = [
  'honestly no comments on this one',
  'bro dont make me answer this',
  'its complicated, ask me after chai',
  'something my mom would not approve of',
  'cant say, my roommate is reading this',
  'too many options, choosing sleep',
  'the less said the better yaar',
  'chaos. pure chaos.',
  'will tell you on the trip',
  'idk man, it was a whole phase',
  'nothing interesting, just vibes',
  'pass, next question',
] as const;

export function botRng(selfId: string, question: string, salt = ''): () => number {
  return seededRng(`${selfId}|${question}|${salt}`);
}

export function botHerdAnswer(selfId: string, question: string): string {
  return pickOne(BOT_HERD_ANSWERS, botRng(selfId, question, 'herd'));
}

export function botWriteAnswer(selfId: string, question: string): string {
  return pickOne(BOT_WRITE_ANSWERS, botRng(selfId, question, 'write'));
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Deterministic Turing injections that copy the group's surface style: lowercase vs sentence case,
 * trailing punctuation and rough length. Never duplicates a human answer or each other.
 */
export function turingFallback(question: string, humanAnswers: string[], count: number, maxLen = 90): string[] {
  const n = Math.max(0, Math.floor(count));
  const rng = seededRng(`turing|${question}|${humanAnswers.join('|')}`);
  const humans = humanAnswers.map((a) => a.trim()).filter(Boolean);
  const lowerShare = humans.length ? humans.filter((a) => a === a.toLowerCase()).length / humans.length : 1;
  const dotShare = humans.length ? humans.filter((a) => /[.!?]$/.test(a)).length / humans.length : 0;
  const avgLen = humans.length ? humans.reduce((s, a) => s + a.length, 0) / humans.length : 30;
  const taken = new Set(humans.map(norm));

  const out: string[] = [];
  for (const base of shuffle(TURING_FALLBACKS, rng)) {
    if (out.length >= n) break;
    let t: string = base;
    // Trim long templates when the group writes short answers.
    if (avgLen < 20 && t.length > 24) t = t.split(/[,.]/)[0];
    t = lowerShare >= 0.5 ? t.toLowerCase() : t.charAt(0).toUpperCase() + t.slice(1);
    t = t.replace(/[.!?]+$/, '');
    if (dotShare >= 0.5) t += '.';
    t = t.slice(0, maxLen).trim();
    if (!t || taken.has(norm(t))) continue;
    taken.add(norm(t));
    out.push(t);
  }
  // Extremely unlikely (more injections than templates): suffix to keep entries unique.
  for (let k = 0; out.length < n; k++) out.push(`${TURING_FALLBACKS[k % TURING_FALLBACKS.length]} ${hashString(String(k)) % 97}`);
  return out;
}
