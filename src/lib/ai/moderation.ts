// Synchronous, network-free moderation (docs/MASTER_PLAN.md §3.9). Returns true when text is OK.
import { BLOCKED_PHRASES, BLOCKED_SUBSTRINGS, BLOCKED_WORDS } from './wordlist';

const WORDS = new Set(BLOCKED_WORDS.map((w) => w.normalize('NFC')));
const LEET: Record<string, string> = {
  '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '9': 'g', '@': 'a', '$': 's', '!': 'i', '|': 'i', '+': 't',
};

const ZERO_WIDTH = /[​-‍⁠﻿­]/g;
// Indian mobile (optionally +91 / 91 / 0 prefixed), or any 10+ digit run allowing single separators.
const PHONE_IN = /(?:\+?\s?91[\s.-]?|\b0)?[6-9](?:[\s.-]?\d){9}\b/;
const LONG_DIGITS = /\d(?:[\s.-]?\d){9,}/;
const EMAIL = /[a-z0-9._%+-]+\s*@\s*[a-z0-9-]+(?:\.[a-z0-9-]+)*\.[a-z]{2,}/i;
const URL = /\bhttps?:\/\/|\bwww\.|\b[a-z0-9-]{2,}\.(?:com|in|net|org|io|co|me|ly|gg|xyz|app|dev|ai|link|site|info|biz|tk)\b(?:\/|\b)/i;
// Same character 10+ times in a row ("aaaaaaaaaa", "!!!!!!!!!!", "😂😂😂…").
const MAX_REPEAT = 10;

function stripLatinDiacritics(s: string): string {
  // NFD then drop only Latin combining marks; Devanagari matras must survive.
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').normalize('NFC');
}

function deLeet(s: string): string {
  let out = '';
  for (const ch of s) out += LEET[ch] ?? ch;
  return out;
}

/** Collapse runs of the same letter: "fuuuck" -> "fuck". */
function collapseRuns(s: string): string {
  return s.replace(/(\p{L})\1+/gu, '$1');
}

function hasExcessiveRepeat(text: string): boolean {
  let run = 1;
  let prev = '';
  for (const ch of Array.from(text)) {
    if (ch === prev && !/\s/.test(ch)) {
      run++;
      if (run >= MAX_REPEAT) return true;
    } else {
      run = 1;
      prev = ch;
    }
  }
  return false;
}

function tokenize(s: string): string[] {
  return s.split(/[^\p{L}\p{M}]+/u).filter(Boolean);
}

/**
 * Token variants to check: plain letters, and leetspeak-normalized ("ch00t" -> "choot").
 * Both are checked so trailing "!" / "1" never hide a plain word.
 */
export function moderationTokens(text: string): string[][] {
  const base = stripLatinDiacritics(text.replace(ZERO_WIDTH, '').toLowerCase());
  return [tokenize(base), tokenize(deLeet(base))];
}

function tokenBlocked(tok: string): boolean {
  return WORDS.has(tok) || WORDS.has(collapseRuns(tok));
}

function tokensBlocked(tokens: string[]): boolean {
  if (tokens.some(tokenBlocked)) return true;

  // "f u c k" / "c.h.u.t.i.y.a": join runs of single-letter tokens and re-check.
  let run = '';
  for (const tok of [...tokens, '']) {
    if (Array.from(tok).length === 1) {
      run += tok;
      continue;
    }
    if (run.length >= 3 && (tokenBlocked(run) || BLOCKED_SUBSTRINGS.some((s) => run.includes(s)))) return true;
    run = '';
  }

  const joined = ` ${tokens.join(' ')} `;
  if (BLOCKED_PHRASES.some((p) => joined.includes(` ${p} `))) return true;

  const letters = tokens.join('');
  const collapsed = collapseRuns(letters);
  return BLOCKED_SUBSTRINGS.some((s) => letters.includes(s) || collapsed.includes(collapseRuns(s)));
}

export function quickModerate(text: string): boolean {
  if (typeof text !== 'string') return false;
  const raw = text.replace(ZERO_WIDTH, '');
  if (!raw.trim()) return false;

  if (hasExcessiveRepeat(raw)) return false;
  if (EMAIL.test(raw) || URL.test(raw)) return false;
  if (PHONE_IN.test(raw) || LONG_DIGITS.test(raw)) return false;

  return !moderationTokens(raw).some(tokensBlocked);
}
