// OWNER: S6. Pure commitment + Merkle helpers shared by the server (lib/chain/index.ts) and the
// browser (/verify page recomputes the root locally). No secrets, no Node-only imports.
import { StandardMerkleTree } from '@openzeppelin/merkle-tree';
import { encodeAbiParameters, isHex, keccak256, pad, stringToHex, type Hex } from 'viem';

export const ZERO_ROOT: Hex = `0x${'0'.repeat(64)}`;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** JSON with object keys sorted at every level, so equal values always hash the same (jsonb reorders keys). */
export function canonicalJSON(value: unknown): string {
  if (value === null || typeof value !== 'object') {
    const s = JSON.stringify(value);
    return s === undefined ? 'null' : s;
  }
  const withToJSON = value as { toJSON?: () => unknown };
  if (typeof withToJSON.toJSON === 'function') return canonicalJSON(withToJSON.toJSON());
  if (Array.isArray(value)) {
    return `[${value.map((v) => (v === undefined || typeof v === 'function' ? 'null' : canonicalJSON(v))).join(',')}]`;
  }
  const obj = value as Record<string, unknown>;
  const keys = Object.keys(obj)
    .filter((k) => obj[k] !== undefined && typeof obj[k] !== 'function')
    .sort();
  return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalJSON(obj[k])}`).join(',')}}`;
}

/** uuid → bytes32 (its 16 bytes, left-padded). Anything else → keccak256 of its UTF-8 bytes. */
export function idToBytes32(id: string): Hex {
  if (UUID_RE.test(id)) return pad(`0x${id.replace(/-/g, '').toLowerCase()}`, { size: 32 });
  return keccak256(stringToHex(id));
}

export interface CommitInput {
  roundId: string;
  userId: string;
  kind: string;
  payload: unknown;
  salt: string;
}

/** keccak256(abi.encode(roundId, userId, kind, keccak256(canonicalJSON(payload)), salt)). */
export function commitHash(i: CommitInput): Hex {
  return keccak256(
    encodeAbiParameters(
      [{ type: 'bytes32' }, { type: 'bytes32' }, { type: 'string' }, { type: 'bytes32' }, { type: 'string' }],
      [idToBytes32(i.roundId), idToBytes32(i.userId), i.kind, keccak256(stringToHex(canonicalJSON(i.payload))), i.salt],
    ),
  );
}

export function isBytes32(v: string): v is Hex {
  return isHex(v, { strict: true }) && v.length === 66;
}

/** Leaves are commit hashes (bytes32). Anything else is hashed to bytes32 so computeRoot never throws. */
export function toLeaf(l: string): Hex {
  return isBytes32(l) ? (l.toLowerCase() as Hex) : keccak256(stringToHex(l));
}

/** OpenZeppelin StandardMerkleTree root over [bytes32] leaves (leaf order does not matter: the tree sorts). */
export function computeRoot(leaves: string[]): { root: string } {
  if (leaves.length === 0) return { root: ZERO_ROOT };
  return { root: StandardMerkleTree.of(leaves.map((l) => [toLeaf(l)]), ['bytes32']).root };
}

/** One submission as returned by GET /api/verify/[roundId]. `payload` is null when moderation hid it. */
export interface VerifySubmission {
  userId: string;
  nickname: string | null;
  kind: string;
  payload: unknown;
  salt: string | null;
  commitHash: string;
  hidden: boolean;
}

export interface VerifyResponse {
  roundId: string;
  root: string | null;
  txHash: string | null;
  chainId: number;
  leaves: string[];
  anchoredAt: string | null;
  explorer: string | null;
  round: { idx: number; mode: string; question: string; roomCode: string; phase: string };
  submissions: VerifySubmission[];
}

export interface VerifyResult {
  /** Root recomputed from the anchored leaves. */
  recomputedRoot: string;
  rootMatches: boolean;
  /** Per submission: recomputed hash (null when hidden) and whether it is one of the anchored leaves. */
  checks: { index: number; recomputed: string | null; inLeaves: boolean; matchesStored: boolean }[];
  /** Every anchored leaf is backed by a revealed (or moderation-hidden) submission. */
  leavesExplained: boolean;
  ok: boolean;
}

/** What the /verify page runs in the browser: recompute every commitment and the Merkle root. */
export function verifyBundle(v: Pick<VerifyResponse, 'roundId' | 'root' | 'leaves' | 'submissions'>): VerifyResult {
  const leafSet = new Set(v.leaves.map((l) => l.toLowerCase()));
  const explained = new Set<string>();
  const checks = v.submissions.map((s, index) => {
    const recomputed =
      s.hidden || s.salt === null ? null : commitHash({ roundId: v.roundId, userId: s.userId, kind: s.kind, payload: s.payload, salt: s.salt });
    const hash = (recomputed ?? s.commitHash).toLowerCase();
    const inLeaves = leafSet.has(hash);
    if (inLeaves) explained.add(hash);
    return { index, recomputed, inLeaves, matchesStored: recomputed === null || recomputed.toLowerCase() === s.commitHash.toLowerCase() };
  });
  const recomputedRoot = computeRoot(v.leaves).root;
  const rootMatches = v.root !== null && v.leaves.length > 0 && recomputedRoot.toLowerCase() === v.root.toLowerCase();
  const leavesExplained = [...leafSet].every((l) => explained.has(l));
  return { recomputedRoot, rootMatches, checks, leavesExplained, ok: rootMatches && leavesExplained && checks.every((c) => c.matchesStored) };
}
