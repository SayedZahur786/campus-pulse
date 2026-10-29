// OWNER: S6. Commitment + Merkle determinism, and that the /verify browser recompute matches the server root.
import { StandardMerkleTree } from '@openzeppelin/merkle-tree';
import { describe, expect, it } from 'vitest';
import { canonicalJSON, commitHash as coreCommitHash, computeRoot as coreComputeRoot, idToBytes32, verifyBundle, ZERO_ROOT, type VerifySubmission } from '@/lib/chain/core';
import { anchorRoot, commitHash, computeRoot } from '@/lib/chain';

const roundId = '3f1c2a9e-8b7d-4c6e-9a5f-1b2c3d4e5f60';
const users = ['a1b2c3d4-0000-4000-8000-000000000001', 'a1b2c3d4-0000-4000-8000-000000000002', 'a1b2c3d4-0000-4000-8000-000000000003'];

const subs = [
  { userId: users[0], kind: 'answer', payload: { text: 'Chai first, bugs later' }, salt: 's-1' },
  { userId: users[1], kind: 'answer', payload: { choice: 'yes', guess: 40 }, salt: 's-2' },
  { userId: users[2], kind: 'vote', payload: { ballotId: 'b3' }, salt: 's-3' },
];

describe('canonicalJSON', () => {
  it('sorts keys at every level and drops undefined', () => {
    expect(canonicalJSON({ b: 1, a: { d: [3, { z: 1, y: 2 }], c: undefined } })).toBe('{"a":{"d":[3,{"y":2,"z":1}]},"b":1}');
    expect(canonicalJSON(undefined)).toBe('null');
    expect(canonicalJSON('x')).toBe('"x"');
  });
});

describe('commitHash', () => {
  it('is a bytes32 hex and deterministic regardless of payload key order', () => {
    const a = commitHash({ roundId, userId: users[1], kind: 'answer', payload: { choice: 'yes', guess: 40 }, salt: 's' });
    const b = commitHash({ roundId, userId: users[1], kind: 'answer', payload: { guess: 40, choice: 'yes' }, salt: 's' });
    expect(a).toMatch(/^0x[0-9a-f]{64}$/);
    expect(a).toBe(b);
  });

  it('changes when any field changes', () => {
    const base = { roundId, userId: users[0], kind: 'answer', payload: { text: 'x' }, salt: 's' };
    const h = commitHash(base);
    expect(commitHash({ ...base, salt: 't' })).not.toBe(h);
    expect(commitHash({ ...base, kind: 'vote' })).not.toBe(h);
    expect(commitHash({ ...base, payload: { text: 'y' } })).not.toBe(h);
    expect(commitHash({ ...base, userId: users[1] })).not.toBe(h);
  });

  it('maps uuids to left-padded bytes32 and other ids through keccak', () => {
    expect(idToBytes32(users[0])).toBe(`0x${'0'.repeat(32)}a1b2c3d4000040008000000000000001`);
    expect(idToBytes32('not-a-uuid')).toMatch(/^0x[0-9a-f]{64}$/);
  });
});

describe('computeRoot', () => {
  const leaves = subs.map((s) => commitHash({ roundId, ...s }));

  it('matches OpenZeppelin StandardMerkleTree and ignores leaf order', () => {
    const expected = StandardMerkleTree.of(leaves.map((l) => [l]), ['bytes32']).root;
    expect(computeRoot(leaves).root).toBe(expected);
    expect(computeRoot([...leaves].reverse()).root).toBe(expected);
    expect(computeRoot(leaves.map((l) => l.toUpperCase().replace('0X', '0x'))).root).toBe(expected);
  });

  it('handles empty and non-bytes32 leaves without throwing', () => {
    expect(computeRoot([]).root).toBe(ZERO_ROOT);
    expect(computeRoot(['legacy-leaf']).root).toMatch(/^0x[0-9a-f]{64}$/);
  });

  it('server (lib/chain) and browser (lib/chain/core) agree', () => {
    expect(coreComputeRoot(leaves)).toEqual(computeRoot(leaves));
    expect(coreCommitHash({ roundId, ...subs[0] })).toBe(commitHash({ roundId, ...subs[0] }));
  });
});

describe('verifyBundle (the /verify page recompute)', () => {
  const stored: VerifySubmission[] = subs.map((s) => ({
    ...s,
    nickname: null,
    hidden: false,
    commitHash: commitHash({ roundId, ...s }),
  }));
  const leaves = stored.map((s) => s.commitHash);
  const serverRoot = computeRoot(leaves).root;

  it('recomputes the server root from the revealed submissions', () => {
    const r = verifyBundle({ roundId, root: serverRoot, leaves, submissions: stored });
    expect(r.recomputedRoot).toBe(serverRoot);
    expect(r.ok).toBe(true);
    expect(r.checks.every((c) => c.inLeaves && c.matchesStored)).toBe(true);
  });

  it('round-trips through JSON (jsonb reorders keys) and still verifies', () => {
    const viaJson = JSON.parse(JSON.stringify(stored.map((s) => ({ ...s, payload: Object.fromEntries(Object.entries(s.payload as object).reverse()) }))));
    expect(verifyBundle({ roundId, root: serverRoot, leaves, submissions: viaJson }).ok).toBe(true);
  });

  it('accepts moderation-hidden submissions by their stored hash', () => {
    const hidden = stored.map((s, i) => (i === 0 ? { ...s, payload: null, salt: null, hidden: true } : s));
    expect(verifyBundle({ roundId, root: serverRoot, leaves, submissions: hidden }).ok).toBe(true);
  });

  it('fails when a vote was changed after the fact', () => {
    const tampered = stored.map((s, i) => (i === 2 ? { ...s, payload: { ballotId: 'b1' } } : s));
    const r = verifyBundle({ roundId, root: serverRoot, leaves, submissions: tampered });
    expect(r.ok).toBe(false);
    expect(r.checks[2].inLeaves).toBe(false);
  });

  it('fails when the anchored root does not match the leaves', () => {
    expect(verifyBundle({ roundId, root: ZERO_ROOT.replace(/0$/, '1'), leaves, submissions: stored }).ok).toBe(false);
    expect(verifyBundle({ roundId, root: null, leaves, submissions: stored }).ok).toBe(false);
  });
});

describe('anchorRoot', () => {
  it('never throws, even with a bad root', async () => {
    await expect(anchorRoot({ roundId, roomId: users[0], roundIdx: 0, root: 'nope', leaves: [] })).resolves.toEqual({});
  });
});
