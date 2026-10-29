// LEAD stub → S4 replaces with the real implementation. Signatures are FROZEN (docs/MASTER_PLAN.md §6.5).
// Every stub is a working deterministic fallback so the game runs with no API key.
import type {
  BallotItem, FinalResults, Family, ModeId, PackId, Phase, PublicPlayer, Question, RevealPayload,
  RoomSettings, Spice, SubmitAction,
} from '@/lib/contracts/types';
import { MODES } from '@/lib/contracts/modes';

export async function generatePack(_i: {
  vibe: string; pack: PackId; spice: Spice; modes: ModeId[];
  players: { nickname: string; facts?: Record<string, string> }[];
}): Promise<Question[]> {
  return [];
}

const STUB_QUESTIONS: Question[] = [
  { id: 'stub-hs-1', mode: 'hot_seat', text: '{subject} becomes hostel warden for a day. First rule?', spice: 0, pack: 'party' },
  { id: 'stub-hs-2', mode: 'hot_seat', text: 'What would {subject} name their startup?', spice: 0, pack: 'party' },
  { id: 'stub-pb-1', mode: 'pitch_battle', text: 'Uber for ___, but on-chain', spice: 0, pack: 'party' },
  { id: 'stub-pb-2', mode: 'pitch_battle', text: 'Zomato, but only for ___', spice: 0, pack: 'party' },
  { id: 'stub-he-1', mode: 'herd', text: 'Best 2am food?', spice: 0, pack: 'party' },
  { id: 'stub-he-2', mode: 'herd', text: 'Snack you\'d pack for a Goa trip?', spice: 0, pack: 'party' },
  { id: 'stub-ml-1', mode: 'most_likely', text: 'Most likely to become a unicorn founder?', spice: 0, pack: 'party' },
  { id: 'stub-ml-2', mode: 'most_likely', text: 'Most likely to reply "ok" to a 10-line message?', spice: 0, pack: 'party' },
  { id: 'stub-mr-1', mode: 'mind_reader', text: 'Have you ever pretended to be on a call to avoid someone?', spice: 0, pack: 'party' },
  { id: 'stub-mr-2', mode: 'mind_reader', text: 'Do you think AI will take your first job?', spice: 0, pack: 'party' },
  { id: 'stub-tu-1', mode: 'turing', text: 'Describe your hostel room in 6 words', spice: 0, pack: 'party' },
  { id: 'stub-bl-1', mode: 'bluff', text: 'What is the national aquatic animal of India?', spice: 0, pack: 'party', truth: 'Ganges river dolphin' },
];

export function pickQuestions(i: {
  settings: RoomSettings; players: PublicPlayer[]; generated?: Question[]; count: number; rng?: () => number;
}): { mode: ModeId; question: Question; subjectId?: string }[] {
  const playlist = i.settings.playlist.filter((m) => !MODES[m].p1 || process.env.P1_MODES === 'true');
  const humans = i.players.filter((p) => !p.isBot);
  const out: { mode: ModeId; question: Question; subjectId?: string }[] = [];
  let seat = 0;
  for (let n = 0; n < i.count; n++) {
    const mode = playlist[n % playlist.length];
    const pool = STUB_QUESTIONS.filter((q) => q.mode === mode);
    const question = pool[Math.floor(n / playlist.length) % pool.length];
    const subjectId = MODES[mode].needsSubject && humans.length ? humans[seat++ % humans.length].id : undefined;
    out.push({ mode, question, subjectId });
  }
  return out;
}

export async function moderateBatch(texts: string[]): Promise<boolean[]> {
  return texts.map(quickModerate);
}

export function quickModerate(_text: string): boolean {
  return true;
}

export async function clusterAnswers(a: { userId: string; text: string }[]): Promise<{ label: string; memberIds: string[] }[]> {
  const groups = new Map<string, { label: string; memberIds: string[] }>();
  for (const { userId, text } of a) {
    const key = text.trim().toLowerCase();
    const g = groups.get(key) ?? { label: text.trim(), memberIds: [] };
    g.memberIds.push(userId);
    groups.set(key, g);
  }
  return [...groups.values()];
}

export async function injectAnswers(i: { question: Question; humanAnswers: string[]; count: number }): Promise<string[]> {
  return Array.from({ length: i.count }, (_, n) => (n === 0 ? 'idk honestly' : `idk honestly ${n + 1}`));
}

export async function hostLine(_i: { mode: ModeId; question: string; reveal: RevealPayload; players: PublicPlayer[] }): Promise<string> {
  return '';
}

export async function wrapLine(_i: { final: FinalResults; players: PublicPlayer[] }): Promise<string> {
  return '';
}

export async function botSubmit(i: {
  family: Family; phase: Phase; question: string; ballot?: BallotItem[]; players: PublicPlayer[]; selfId: string;
}): Promise<SubmitAction> {
  const pick = <T,>(xs: T[]): T => xs[Math.floor(Math.random() * xs.length)];
  if (i.phase === 'vote') {
    if (i.family === 'pick_player') {
      return { kind: 'vote', playerId: pick(i.players.filter((p) => p.id !== i.selfId)).id };
    }
    return { kind: 'vote', ballotId: pick(i.ballot ?? [{ id: 'none', text: '' }]).id };
  }
  if (i.family === 'predict') {
    return { kind: 'answer', choice: Math.random() < 0.5 ? 'yes' : 'no', guess: Math.round(Math.random() * 100) };
  }
  return { kind: 'answer', text: pick(['Maggi', 'chai', 'sleep', 'debugging', 'biryani']) };
}
