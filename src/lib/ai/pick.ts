// Round plan builder (docs/MASTER_PLAN.md §3.1, S4 brief P0.2). Pure: same input + same rng => same plan.
import type { ModeId, PublicPlayer, Question, RoomSettings, Spice } from '@/lib/contracts/types';
import { MODES, PRESETS } from '@/lib/contracts/modes';
import { seedPool } from './packs';
import { hashString, seededRng, shuffle } from './rng';

export interface PlannedRound { mode: ModeId; question: Question; subjectId?: string }

/** Share of the plan that may come from AI-generated questions. */
export const GENERATED_MAX_SHARE = 0.6;

export function p1Enabled(): boolean {
  return process.env.P1_MODES === 'true';
}

function allowedMode(m: ModeId): boolean {
  return m in MODES && (!MODES[m].p1 || p1Enabled());
}

function resolvePlaylist(settings: RoomSettings): ModeId[] {
  const own = (settings.playlist ?? []).filter(allowedMode);
  if (own.length) return own;
  const preset = (PRESETS[settings.preset]?.playlist ?? []).filter(allowedMode);
  return preset.length ? preset : ['most_likely', 'herd', 'mind_reader'];
}

const normText = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}{}]+/gu, '');

/** Generated items are only trusted when they obey the same rules as seed packs. */
function usableGenerated(q: Question, spice: Spice): boolean {
  if (!q || typeof q.text !== 'string' || !(q.mode in MODES) || q.spice > spice) return false;
  const hasSubject = q.text.includes('{subject}');
  if ((q.mode === 'hot_seat') !== hasSubject) return false;
  if (q.mode === 'bluff' && !q.truth) return false;
  return true;
}

/** Deterministic default seed: settings + roster. Callers wanting variety per room should pass `rng`. */
export function defaultSeed(settings: RoomSettings, players: PublicPlayer[]): number {
  const ids = players.map((p) => p.id).sort().join(',');
  return hashString(`${JSON.stringify(settings)}|${ids}`);
}

export function pickQuestions(i: {
  settings: RoomSettings; players: PublicPlayer[]; generated?: Question[]; count: number; rng?: () => number;
}): PlannedRound[] {
  const { settings, players } = i;
  const count = Math.max(0, Math.floor(i.count));
  const rng = i.rng ?? seededRng(defaultSeed(settings, players));
  const spice = settings.spice;
  const playlist = resolvePlaylist(settings);
  const humans = shuffle(players.filter((p) => !p.isBot), rng);

  // Pools: room pack shuffled first, then party shuffled (fallback). Generated pools per mode.
  const seed = new Map<ModeId, Question[]>();
  const gen = new Map<ModeId, Question[]>();
  for (const mode of new Set(playlist)) {
    const own = seedPool(settings.pack, mode, spice).filter((q) => q.pack === settings.pack);
    const fallback = seedPool(settings.pack, mode, spice).filter((q) => q.pack !== settings.pack);
    seed.set(mode, [...shuffle(own, rng), ...shuffle(fallback, rng)]);
    gen.set(mode, shuffle((i.generated ?? []).filter((q) => q.mode === mode && usableGenerated(q, spice)), rng));
  }

  const usedIds = new Set<string>();
  const usedTexts = new Set<string>();
  const fresh = (q: Question) => !usedIds.has(q.id) && !usedTexts.has(normText(q.text));
  const genQuota = Math.floor(count * GENERATED_MAX_SHARE);
  let genUsed = 0;

  const take = (mode: ModeId): Question | undefined => {
    const g = gen.get(mode) ?? [];
    const s = seed.get(mode) ?? [];
    const order = genUsed < genQuota ? [g, s] : [s, g];
    for (const pool of order) {
      const q = pool.find(fresh);
      if (q) {
        if (pool === g) genUsed++;
        return q;
      }
    }
    // Pool exhausted (very long games): allow a repeat rather than an empty round.
    return s[0] ?? g[0];
  };

  const out: PlannedRound[] = [];
  let cursor = 0;
  let seat = 0;
  for (let n = 0; n < count; n++) {
    let planned: PlannedRound | undefined;
    for (let tries = 0; tries < playlist.length && !planned; tries++) {
      const mode = playlist[cursor % playlist.length];
      cursor++;
      if (MODES[mode].needsSubject && humans.length === 0) continue; // nobody can sit: skip this slot's mode
      const question = take(mode);
      if (!question) continue;
      usedIds.add(question.id);
      usedTexts.add(normText(question.text));
      planned = { mode, question };
      if (MODES[mode].needsSubject) planned.subjectId = humans[seat++ % humans.length].id;
    }
    if (!planned) {
      // Nothing in the playlist is playable (e.g. hot_seat-only with only bots): fall back to Most Likely.
      if (!seed.has('most_likely')) seed.set('most_likely', shuffle(seedPool(settings.pack, 'most_likely', spice), rng));
      const question = take('most_likely');
      if (!question) break;
      usedIds.add(question.id);
      usedTexts.add(normText(question.text));
      planned = { mode: 'most_likely', question };
    }
    out.push(planned);
  }
  return out;
}
