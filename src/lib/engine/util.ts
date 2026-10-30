// OWNER: S1. Small pure helpers shared by the engine.

/** Lowercase, strip whitespace and punctuation. Used for Bluff truth matching and herd fallback clustering. */
export function normalize(text: string): string {
  return text
    .normalize('NFKD')
    .toLowerCase()
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
}

/** Deterministic PRNG (mulberry32) so ballots/templating are stable and testable. */
export function seededRng(seed: string): () => number {
  let h = 1779033703 ^ seed.length;
  for (let i = 0; i < seed.length; i++) {
    h = Math.imul(h ^ seed.charCodeAt(i), 3432918353);
    h = (h << 13) | (h >>> 19);
  }
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Fisher-Yates shuffle returning a new array. */
export function shuffle<T>(xs: readonly T[], rng: () => number = Math.random): T[] {
  const out = [...xs];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Resolve `p` or fall back after `ms`. Never rejects: an AI error or a slow AI must never stall a phase.
 * `label` is used for logging only.
 */
export async function withTimeout<T>(p: Promise<T> | (() => Promise<T>), ms: number, fallback: T, label: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((resolve) => {
    timer = setTimeout(() => {
      console.warn(`[engine] ${label} timed out after ${ms}ms, using fallback`);
      resolve(fallback);
    }, ms);
  });
  try {
    const work = typeof p === 'function' ? p() : p;
    return await Promise.race([work, timeout]);
  } catch (e) {
    console.warn(`[engine] ${label} failed, using fallback:`, (e as Error).message);
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

/** Round to the nearest multiple of `step`. */
export function roundTo(n: number, step: number): number {
  return Math.round(n / step) * step;
}

/** Fill {subject} / {random} placeholders with nicknames. */
export function templateQuestion(
  text: string,
  opts: { subjectName?: string; randomName?: string },
): string {
  return text
    .replace(/\{subject\}/g, opts.subjectName ?? 'someone')
    .replace(/\{random\}/g, opts.randomName ?? opts.subjectName ?? 'someone');
}
