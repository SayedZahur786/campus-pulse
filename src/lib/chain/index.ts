// LEAD stub → S6 replaces with keccak/merkle/viem. Signatures are FROZEN (docs/MASTER_PLAN.md §6.5).
import { createHash } from 'node:crypto';

const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');

export function commitHash(i: { roundId: string; userId: string; kind: string; payload: unknown; salt: string }): string {
  return '0x' + sha256(JSON.stringify([i.roundId, i.userId, i.kind, i.payload, i.salt]));
}

export function computeRoot(leaves: string[]): { root: string } {
  return { root: '0x' + sha256([...leaves].sort().join('')) };
}

export async function anchorRoot(_i: {
  roundId: string; roomId: string; roundIdx: number; root: string; leaves: string[];
}): Promise<{ txHash?: string }> {
  return {};
}
