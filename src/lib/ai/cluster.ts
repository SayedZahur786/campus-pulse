// Herd answer clustering fallback (docs/MASTER_PLAN.md §3.7): normalize + synonym map + exact grouping.

export interface Cluster { label: string; memberIds: string[] }

/** Normalized key -> canonical key. Keys are post-normalization (lowercase, letters/digits only, runs collapsed). */
const SYNONYMS: Record<string, string> = {
  magi: 'magi', magie: 'magi', maginodle: 'magi', maginodles: 'magi', maginoodle: 'magi', instantnodle: 'magi',
  nodle: 'magi', nodles: 'magi',
  chai: 'chai', tea: 'chai', chay: 'chai', cuttingchai: 'chai', cutingchai: 'chai', masalachai: 'chai', cuting: 'chai',
  coffe: 'cofe', cofe: 'cofe', filtercofe: 'cofe', kapi: 'cofe',
  biryani: 'biryani', biriyani: 'biryani', briyani: 'biryani', biriani: 'biryani', bryani: 'biryani',
  momo: 'momo', momos: 'momo',
  vadapav: 'vadapav', vadapao: 'vadapav', wadapav: 'vadapav',
  paratha: 'paratha', parantha: 'paratha', parotha: 'paratha', aloparatha: 'paratha',
  dosa: 'dosa', dosai: 'dosa', masaladosa: 'dosa',
  pizza: 'piza', piza: 'piza',
  icecream: 'icecream', icecreams: 'icecream',
  sleep: 'slep', slep: 'slep', sleping: 'slep', nap: 'slep', soja: 'slep', sona: 'slep',
  netflix: 'netflix', netflixandchil: 'netflix', netflixandchill: 'netflix',
  instagram: 'insta', insta: 'insta', ig: 'insta', reels: 'insta', instareels: 'insta',
  youtube: 'youtube', yt: 'youtube',
  whatsapp: 'whatsap', whatsap: 'whatsap', wa: 'whatsap',
  goa: 'goa', manali: 'manali', ladakh: 'ladakh', leh: 'ladakh', lehladakh: 'ladakh',
  bangalore: 'bengaluru', bengaluru: 'bengaluru', blr: 'bengaluru', bombay: 'mumbai', mumbai: 'mumbai',
  ok: 'ok', okay: 'ok', k: 'ok', okk: 'ok',
  bro: 'bro', bhai: 'bro', bruh: 'bro',
  yes: 'yes', yeah: 'yes', haan: 'yes', ha: 'yes', no: 'no', nah: 'no', nahi: 'no',
};

const STOP_PREFIXES = ['the ', 'a ', 'an ', 'some ', 'my '];

/** Canonical comparison key for an answer. Exported for tests. */
export function normalizeAnswer(text: string): string {
  let s = text.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
  for (const p of STOP_PREFIXES) if (s.startsWith(p) && s.length > p.length + 2) s = s.slice(p.length);
  s = s.replace(/[^\p{L}\p{N}]+/gu, '');
  s = s.replace(/(.)\1+/gu, '$1');
  if (SYNONYMS[s]) return SYNONYMS[s];
  // Simple plural: "samosas" -> "samosa" (keep short words like "gas" intact).
  if (s.length > 4 && s.endsWith('s')) {
    const singular = s.slice(0, -1);
    return SYNONYMS[singular] ?? singular;
  }
  return s || text.trim().toLowerCase();
}

/** Exact grouping on normalized keys. Clusters sorted by size desc, then first appearance. */
export function clusterFallback(a: { userId: string; text: string }[]): Cluster[] {
  const groups = new Map<string, { first: number; memberIds: string[]; spellings: Map<string, number> }>();
  a.forEach(({ userId, text }, idx) => {
    const key = normalizeAnswer(text ?? '');
    const g = groups.get(key) ?? { first: idx, memberIds: [] as string[], spellings: new Map<string, number>() };
    if (!g.memberIds.includes(userId)) g.memberIds.push(userId);
    const shown = (text ?? '').trim();
    g.spellings.set(shown, (g.spellings.get(shown) ?? 0) + 1);
    groups.set(key, g);
  });
  return [...groups.values()]
    .sort((x, y) => y.memberIds.length - x.memberIds.length || x.first - y.first)
    .map((g) => {
      // Label: most common spelling; ties go to the first one typed.
      let label = '';
      let best = 0;
      for (const [spelling, n] of g.spellings) if (n > best) [label, best] = [spelling, n];
      return { label: label.slice(0, 30), memberIds: g.memberIds };
    });
}
