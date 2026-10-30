// Curated seed packs (src/content/packs/*.json). Loaded once and validated at module load.
import type { ModeId, PackId, Question, Spice } from '@/lib/contracts/types';
import { MODES } from '@/lib/contracts/modes';
import party from '@/content/packs/party.json';
import hackerHouse from '@/content/packs/hacker_house.json';
import trip from '@/content/packs/trip.json';
import campus from '@/content/packs/campus.json';

export const PACK_IDS: readonly PackId[] = ['party', 'hacker_house', 'trip', 'campus'];

const RAW: Record<PackId, unknown[]> = {
  party,
  hacker_house: hackerHouse,
  trip,
  campus,
};

/** Why a pack item is invalid, or null when it is a valid seed Question for `pack`. */
export function questionProblem(q: unknown, pack: PackId | 'ai'): string | null {
  if (!q || typeof q !== 'object') return 'not an object';
  const o = q as Record<string, unknown>;
  if (typeof o.id !== 'string' || !o.id) return 'missing id';
  if (typeof o.mode !== 'string' || !(o.mode in MODES)) return `bad mode ${String(o.mode)}`;
  if (typeof o.text !== 'string' || o.text.trim().length < 5 || o.text.length > 140) return 'bad text';
  if (o.spice !== 0 && o.spice !== 1 && o.spice !== 2) return 'bad spice';
  if (o.pack !== pack) return `pack ${String(o.pack)} != ${pack}`;
  const hasSubject = o.text.includes('{subject}');
  if (o.mode === 'hot_seat' && !hasSubject) return 'hot_seat without {subject}';
  if (o.mode !== 'hot_seat' && hasSubject) return '{subject} outside hot_seat';
  if (/\{(?!subject\})[^}]*\}/.test(o.text)) return 'unknown placeholder';
  if (o.mode === 'bluff') {
    if (typeof o.truth !== 'string' || !o.truth.trim() || o.truth.length > 60) return 'bluff needs truth';
  } else if (o.truth !== undefined) {
    return 'truth outside bluff';
  }
  return null;
}

function load(): Record<PackId, Question[]> {
  const out = {} as Record<PackId, Question[]>;
  for (const pack of PACK_IDS) {
    out[pack] = RAW[pack].filter((q): q is Question => {
      const problem = questionProblem(q, pack);
      if (problem) console.warn(`[ai/packs] dropping item in ${pack}: ${problem}`);
      return !problem;
    });
  }
  return out;
}

export const SEED_PACKS: Readonly<Record<PackId, Question[]>> = load();

export function seedQuestions(pack: PackId): Question[] {
  return SEED_PACKS[pack] ?? [];
}

export function allSeedQuestions(): Question[] {
  return PACK_IDS.flatMap((p) => SEED_PACKS[p]);
}

/** Seed pool for a room: the room's pack first, then `party` as fallback, filtered by mode and spice. */
export function seedPool(pack: PackId, mode: ModeId, spice: Spice): Question[] {
  const packs: PackId[] = pack === 'party' ? ['party'] : [pack, 'party'];
  return packs.flatMap((p) => seedQuestions(p).filter((q) => q.mode === mode && q.spice <= spice));
}
