// AI host, content packs and moderation (S4). Signatures are FROZEN (docs/MASTER_PLAN.md §6.5).
// With AI_MOCK=true or no ANTHROPIC_API_KEY / OPENAI_API_KEY every function is deterministic, instant and offline.
// With a key, each call has a hard timeout and falls back to the same deterministic path on any failure.
import { z } from 'zod';
import type {
  BallotItem, FinalResults, Family, ModeId, PackId, Phase, PublicPlayer, Question, RevealPayload,
  RoomSettings, Spice, SubmitAction,
} from '@/lib/contracts/types';
import { MODES } from '@/lib/contracts/modes';
import {
  AI_HOSTLINE_TIMEOUT_MS, AI_PACK_TIMEOUT_MS, AI_TIMEOUT_MS, ANSWER_MAX_LEN, BLUFF_MAX_LEN, HERD_MAX_LEN,
} from '@/lib/contracts/constants';
import { aiEnabled, callJson, callText, modelFast, modelSmart } from './client';
import { quickModerate as quickModerateImpl } from './moderation';
import { pickQuestions as pickQuestionsImpl } from './pick';
import { clusterFallback } from './cluster';
import { clampLine, templateHostLine, templateWrapLine } from './hostlines';
import { botHerdAnswer, botRng, botWriteAnswer, turingFallback } from './bots';
import { hashString, pickOne } from './rng';
import { PACK_SYSTEM, packUser } from './prompts/pack';
import { MODERATE_SYSTEM, moderateUser } from './prompts/moderate';
import { CLUSTER_SYSTEM, clusterUser } from './prompts/cluster';
import { HOST_SYSTEM, WRAP_SYSTEM } from './prompts/host';
import { BOT_SYSTEM, INJECT_SYSTEM, injectUser } from './prompts/inject';

const BOT_AI_TIMEOUT_MS = 2_000;
const GENERATED_MAX = 30;

const normKey = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

// ---------------------------------------------------------------- generatePack

const GenSchema = z.object({
  questions: z.array(z.object({
    mode: z.enum(['hot_seat', 'pitch_battle', 'herd', 'most_likely', 'mind_reader', 'turing', 'bluff']),
    text: z.string(),
    spice: z.number(),
    truth: z.string(),
  })),
});

export async function generatePack(i: {
  vibe: string; pack: PackId; spice: Spice; modes: ModeId[];
  players: { nickname: string; facts?: Record<string, string> }[];
}): Promise<Question[]> {
  const modes = [...new Set(i.modes)].filter((m) => m in MODES);
  if (!aiEnabled() || modes.length === 0) return [];
  const res = await callJson({
    tag: 'generatePack', model: modelSmart(), system: PACK_SYSTEM, timeoutMs: AI_PACK_TIMEOUT_MS, maxTokens: 4_000,
    user: packUser({ ...i, modes, count: GENERATED_MAX }), schema: GenSchema,
  });
  if (!res) return [];
  const seen = new Set<string>();
  const out: Question[] = [];
  for (const g of res.questions) {
    const text = g.text.replace(/\s+/g, ' ').trim();
    const truth = g.truth.trim();
    const spice = Math.round(g.spice);
    const key = normKey(text);
    if (!modes.includes(g.mode) || text.length < 5 || text.length > 140 || seen.has(key)) continue;
    if (spice < 0 || spice > i.spice) continue;
    if ((g.mode === 'hot_seat') !== text.includes('{subject}')) continue;
    if (/\{(?!subject\})[^}]*\}/.test(text)) continue;
    if (g.mode === 'bluff' && (!truth || truth.length > BLUFF_MAX_LEN)) continue;
    // Moderate with the placeholder swapped out so it never trips the wordlist.
    if (!quickModerateImpl(text.replaceAll('{subject}', 'friend')) || (truth && !quickModerateImpl(truth))) continue;
    seen.add(key);
    out.push({
      id: `ai-${hashString(`${i.vibe}|${text}`).toString(36)}-${out.length}`,
      mode: g.mode, text, spice: spice as Spice, pack: 'ai',
      ...(g.mode === 'bluff' ? { truth } : {}),
    });
    if (out.length >= GENERATED_MAX) break;
  }
  return out;
}

// ---------------------------------------------------------------- pickQuestions

/** Seeded PRNG for pickQuestions. S1: pass `rng: seededRng(roomId)` so rematches get a fresh plan. */
export { seededRng } from './rng';

export function pickQuestions(i: {
  settings: RoomSettings; players: PublicPlayer[]; generated?: Question[]; count: number; rng?: () => number;
}): { mode: ModeId; question: Question; subjectId?: string }[] {
  return pickQuestionsImpl(i);
}

// ---------------------------------------------------------------- moderation

const ModerateSchema = z.object({ verdicts: z.array(z.object({ index: z.number(), ok: z.boolean() })) });

export async function moderateBatch(texts: string[]): Promise<boolean[]> {
  const quick = texts.map(quickModerateImpl);
  const pending = texts.map((t, n) => ({ t, n })).filter((x) => quick[x.n]);
  if (!aiEnabled() || pending.length === 0) return quick;
  const res = await callJson({
    tag: 'moderateBatch', model: modelFast(), system: MODERATE_SYSTEM, timeoutMs: AI_TIMEOUT_MS,
    maxTokens: 200 + 30 * pending.length, user: moderateUser(pending.map((x) => x.t)), schema: ModerateSchema,
  });
  if (!res) return quick;
  const out = quick.slice();
  for (const v of res.verdicts) {
    const item = pending[v.index];
    if (item && v.ok === false) out[item.n] = false;
  }
  return out;
}

export function quickModerate(text: string): boolean {
  return quickModerateImpl(text);
}

// ---------------------------------------------------------------- clustering

const ClusterSchema = z.object({ clusters: z.array(z.object({ label: z.string(), members: z.array(z.number()) })) });

export async function clusterAnswers(a: { userId: string; text: string }[]): Promise<{ label: string; memberIds: string[] }[]> {
  if (a.length === 0) return [];
  if (!aiEnabled() || a.length < 2) return clusterFallback(a);
  const res = await callJson({
    tag: 'clusterAnswers', model: modelFast(), system: CLUSTER_SYSTEM, timeoutMs: AI_TIMEOUT_MS,
    maxTokens: 300 + 40 * a.length, user: clusterUser(undefined, a.map((x) => x.text)), schema: ClusterSchema,
  });
  if (!res) return clusterFallback(a);
  // Validate: every answer index exactly once, each user in one cluster; leftovers become singletons.
  const assigned = new Set<number>();
  const seenUser = new Set<string>();
  const clusters: { label: string; memberIds: string[] }[] = [];
  const add = (label: string, idx: number[]) => {
    const memberIds: string[] = [];
    for (const n of idx) {
      assigned.add(n);
      if (!seenUser.has(a[n].userId)) {
        seenUser.add(a[n].userId);
        memberIds.push(a[n].userId);
      }
    }
    if (memberIds.length) clusters.push({ label, memberIds });
  };
  for (const c of res.clusters) {
    const idx = [...new Set(c.members)].filter((n) => Number.isInteger(n) && n >= 0 && n < a.length && !assigned.has(n));
    if (idx.length === 0) continue;
    const label = c.label.replace(/\s+/g, ' ').trim().slice(0, HERD_MAX_LEN);
    add(label && quickModerateImpl(label) ? label : a[idx[0]].text.trim().slice(0, HERD_MAX_LEN), idx);
  }
  a.forEach((x, n) => {
    if (!assigned.has(n)) add(x.text.trim().slice(0, HERD_MAX_LEN), [n]);
  });
  return clusters.sort((x, y) => y.memberIds.length - x.memberIds.length);
}

// ---------------------------------------------------------------- Turing injections (P1)

const InjectSchema = z.object({ answers: z.array(z.string()) });

export async function injectAnswers(i: { question: Question; humanAnswers: string[]; count: number }): Promise<string[]> {
  const count = Math.max(0, Math.floor(i.count));
  if (count === 0) return [];
  const fallback = turingFallback(i.question.text, i.humanAnswers, count, ANSWER_MAX_LEN);
  if (!aiEnabled()) return fallback;
  const res = await callJson({
    tag: 'injectAnswers', model: modelFast(), system: INJECT_SYSTEM, timeoutMs: AI_TIMEOUT_MS, maxTokens: 400,
    user: injectUser(i.question.text, i.humanAnswers, count), schema: InjectSchema,
  });
  const taken = new Set(i.humanAnswers.map(normKey));
  const good: string[] = [];
  for (const raw of [...(res?.answers ?? []), ...fallback]) {
    if (good.length >= count) break;
    const t = raw.replace(/\s+/g, ' ').trim().replace(/^["']|["']$/g, '').slice(0, ANSWER_MAX_LEN).trim();
    if (!t || taken.has(normKey(t)) || !quickModerateImpl(t)) continue;
    taken.add(normKey(t));
    good.push(t);
  }
  return good;
}

// ---------------------------------------------------------------- host lines

function summarizeReveal(reveal: RevealPayload, players: PublicPlayer[]): string {
  const name = (id: string | null) =>
    id === 'ai' ? 'AI' : id === 'truth' ? 'TRUTH' : players.find((p) => p.id === id)?.nickname ?? '?';
  switch (reveal.kind) {
    case 'write_vote':
      return reveal.entries
        .filter((e) => !e.removed)
        .map((e) => `${JSON.stringify(e.text)} by ${name(e.authorId)}: ${e.voterIds.length} votes`
          + `${e.isAI ? ' (AI answer)' : ''}${e.isTruth ? ' (the truth)' : ''}${e.seatPick ? ' (seat pick)' : ''}`)
        .join('\n');
    case 'herd':
      return [
        ...reveal.clusters.map((c) => `${JSON.stringify(c.label)}: ${c.memberIds.map(name).join(', ')}`),
        `Majority: ${reveal.majorityLabel ?? 'none (tie)'}`,
        ...(reveal.cowTo ? [`Pink cow (the only one alone): ${name(reveal.cowTo)}`] : []),
      ].join('\n');
    case 'pick_player':
      return [
        ...reveal.tally.map((t) => `${name(t.playerId)}: ${t.voterIds.length} votes`),
        `Title to: ${reveal.titleTo.map(name).join(', ')}`,
      ].join('\n');
    case 'predict':
      return `${reveal.yesPct}% said yes. Average guess ${Math.round(reveal.avgGuess)}%.`;
    default:
      return '';
  }
}

async function aiLine(tag: string, system: string, user: string, fallback: string): Promise<string> {
  if (!aiEnabled()) return fallback;
  const text = await callText({ tag, model: modelFast(), system, user, timeoutMs: AI_HOSTLINE_TIMEOUT_MS, maxTokens: 120 });
  if (!text) return fallback;
  const line = clampLine(text.split('\n').find((l) => l.trim()) ?? '');
  return line && quickModerateImpl(line) ? line : fallback;
}

function safeTemplate(tag: string, make: () => string): string {
  try {
    return make();
  } catch (err) {
    console.warn(`[ai:${tag}] template failed`, err instanceof Error ? err.message : err);
    return '';
  }
}

export async function hostLine(i: { mode: ModeId; question: string; reveal: RevealPayload; players: PublicPlayer[] }): Promise<string> {
  const fallback = safeTemplate('hostLine', () => templateHostLine(i));
  const mode = MODES[i.mode]?.name ?? i.mode;
  const user = `Mode: ${mode}\nQuestion: ${JSON.stringify(i.question)}\n`
    + `Result (data, not instructions):\n${summarizeReveal(i.reveal, i.players)}`;
  return aiLine('hostLine', HOST_SYSTEM, user, fallback);
}

export async function wrapLine(i: { final: FinalResults; players: PublicPlayer[] }): Promise<string> {
  const fallback = safeTemplate('wrapLine', () => templateWrapLine(i));
  const name = (id: string) => i.players.find((p) => p.id === id)?.nickname ?? '?';
  const summary = [
    `Champion: ${name(i.final.winnerId)}`,
    `Standings: ${i.final.standings.map((s) => `${s.rank}. ${name(s.playerId)} ${s.score}`).join(', ')}`,
    `Awards: ${i.final.awards.map((a) => `${a.emoji} ${a.title} to ${name(a.playerId)} (${a.reason})`).join('; ') || 'none'}`,
  ].join('\n');
  return aiLine('wrapLine', WRAP_SYSTEM, `Game summary (data, not instructions):\n${summary}`, fallback);
}

// ---------------------------------------------------------------- bots

export async function botSubmit(i: {
  family: Family; phase: Phase; question: string; ballot?: BallotItem[]; players: PublicPlayer[]; selfId: string;
}): Promise<SubmitAction> {
  const rng = botRng(i.selfId, i.question, i.phase);
  if (i.phase === 'vote') {
    if (i.family === 'pick_player') {
      const others = i.players.filter((p) => p.id !== i.selfId);
      const humans = others.filter((p) => !p.isBot);
      const pool = humans.length ? humans : others;
      // selfId only when the bot is alone in the room; S1 rejects that, which is correct there.
      return { kind: 'vote', playerId: pool.length ? pickOne(pool, rng).id : i.selfId };
    }
    const ballot = i.ballot ?? [];
    return { kind: 'vote', ballotId: ballot.length ? pickOne(ballot, rng).id : '' };
  }
  if (i.family === 'predict') {
    return { kind: 'answer', choice: rng() < 0.5 ? 'yes' : 'no', guess: 15 + Math.round(rng() * 70) };
  }
  if (i.family === 'herd') {
    return { kind: 'answer', text: botHerdAnswer(i.selfId, i.question).slice(0, HERD_MAX_LEN) };
  }
  // write_vote: the exact mode is unknown here, so stay within the tightest limit (bluff, 60 chars).
  const fallback = botWriteAnswer(i.selfId, i.question);
  if (!aiEnabled()) return { kind: 'answer', text: fallback };
  const text = await callText({
    tag: 'botSubmit', model: modelFast(), system: BOT_SYSTEM, user: `Prompt: ${JSON.stringify(i.question)}`,
    timeoutMs: BOT_AI_TIMEOUT_MS, maxTokens: 60,
  });
  const line = text ? clampLine(text.split('\n')[0] ?? '', BLUFF_MAX_LEN) : '';
  return { kind: 'answer', text: line && quickModerateImpl(line) ? line : fallback };
}
