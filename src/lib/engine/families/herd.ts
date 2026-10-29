// OWNER: S1. herd family: pure validation, cluster repair and scoring (incl. the Pink Cow).
import { AppError } from '@/lib/contracts/api';
import { HERD_MAX_LEN, PTS_HERD_MAJORITY } from '@/lib/contracts/constants';
import { addDelta, addStat, type ScoreResult, type StatsUpdates } from '../types';
import { normalize } from '../util';

export interface HerdAnswer { userId: string; text: string }
export interface Cluster { label: string; memberIds: string[]; answers: string[] }

export function validateAnswer(rawText: string): string {
  const text = rawText.trim().replace(/\s+/g, ' ');
  if (text.length < 1) throw new AppError('INVALID_INPUT', 'Write something first');
  if ([...text].length > HERD_MAX_LEN) throw new AppError('INVALID_INPUT', `Keep it under ${HERD_MAX_LEN} characters`);
  return text;
}

/** Deterministic fallback: group by normalized text (case/space/punctuation-insensitive). */
export function fallbackClusters(answers: HerdAnswer[]): { label: string; memberIds: string[] }[] {
  const groups = new Map<string, { label: string; memberIds: string[] }>();
  for (const a of answers) {
    const key = normalize(a.text) || a.text.trim().toLowerCase();
    const g = groups.get(key) ?? { label: a.text.trim(), memberIds: [] };
    g.memberIds.push(a.userId);
    groups.set(key, g);
  }
  return [...groups.values()];
}

/**
 * Turn AI (or fallback) clusters into a clean partition of the submitters: unknown ids and duplicates are
 * dropped, empty clusters removed, and anyone the AI forgot gets merged via the normalized fallback.
 */
export function repairClusters(answers: HerdAnswer[], raw: { label: string; memberIds: string[] }[] | null): Cluster[] {
  const textOf = new Map(answers.map((a) => [a.userId, a.text]));
  const placed = new Set<string>();
  const out: Cluster[] = [];
  for (const c of raw ?? []) {
    const memberIds = (Array.isArray(c?.memberIds) ? c.memberIds : []).filter((id) => {
      if (!textOf.has(id) || placed.has(id)) return false;
      placed.add(id);
      return true;
    });
    if (!memberIds.length) continue;
    const label = typeof c.label === 'string' && c.label.trim() ? c.label.trim().slice(0, 40) : textOf.get(memberIds[0])!;
    out.push({ label, memberIds, answers: memberIds.map((id) => textOf.get(id)!) });
  }
  const missing = answers.filter((a) => !placed.has(a.userId));
  for (const c of fallbackClusters(missing)) {
    out.push({ label: c.label, memberIds: c.memberIds, answers: c.memberIds.map((id) => textOf.get(id)!) });
  }
  return out.sort((a, z) => z.memberIds.length - a.memberIds.length);
}

/** Score a herd round per §3.7. `cowTo` is the new holder, or null when the cow stays where it is. */
export function score(clusters: Cluster[], playerIds: string[]): ScoreResult {
  const deltas: Record<string, number> = Object.fromEntries(playerIds.map((id) => [id, 0]));
  const stats: StatsUpdates = {};
  const sizes = clusters.map((c) => c.memberIds.length);
  const top = Math.max(0, ...sizes);
  const topClusters = clusters.filter((c) => c.memberIds.length === top);
  const majority = top > 0 && topClusters.length === 1 ? topClusters[0] : null;
  if (majority) {
    for (const id of majority.memberIds) {
      addDelta(deltas, id, PTS_HERD_MAJORITY);
      addStat(stats, id, 'herdHits', 1);
    }
  }
  const singles = clusters.filter((c) => c.memberIds.length === 1);
  const others = clusters.filter((c) => c.memberIds.length !== 1);
  const cowTo = singles.length === 1 && others.length > 0 && others.every((c) => c.memberIds.length >= 2)
    ? singles[0].memberIds[0]
    : null;
  if (cowTo) addStat(stats, cowTo, 'cows', 1);
  return {
    deltas,
    stats,
    cowTo,
    reveal: { kind: 'herd', clusters, majorityLabel: majority?.label ?? null, cowTo },
  };
}
