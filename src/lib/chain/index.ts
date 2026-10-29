// OWNER: S6. Commitments, Merkle roots and Base Sepolia anchoring. Signatures are FROZEN (docs/MASTER_PLAN.md §6.5).
// Server-only: anchorRoot signs with RELAYER_PRIVATE_KEY. Browser code imports '@/lib/chain/core' instead.
import 'server-only';
import { createPublicClient, createWalletClient, http, nonceManager, parseAbi, type Hex } from 'viem';
import { privateKeyToAccount } from 'viem/accounts';
import { baseSepolia } from 'viem/chains';
import { db } from '@/lib/server/db';
import { bumpAndBroadcast } from '@/lib/server/broadcast';
import { commitHash as commitHashCore, computeRoot as computeRootCore, idToBytes32, isBytes32 } from './core';

export const ANCHOR_CHAIN_ID = baseSepolia.id; // 84532, testnet only
export const ANCHOR_ABI = parseAbi([
  'function anchor(bytes32 roundId, bytes32 roomId, uint32 roundIdx, bytes32 root, uint16 leaves)',
  'event Anchored(bytes32 indexed roundId, bytes32 indexed roomId, uint32 roundIdx, bytes32 root, uint16 leaves)',
]);

const RECEIPT_TIMEOUT_MS = 30_000;
const RETRY_DELAY_MS = 1_500;

/** keccak256(abi.encode(roundId, userId, kind, keccak256(canonicalJSON(payload)), salt)), see ./core. */
export function commitHash(i: { roundId: string; userId: string; kind: string; payload: unknown; salt: string }): string {
  return commitHashCore(i);
}

/** OpenZeppelin StandardMerkleTree root of the commit hashes, see ./core. */
export function computeRoot(leaves: string[]): { root: string } {
  return computeRootCore(leaves);
}

function buildClients(pk: Hex, address: Hex) {
  const transport = http(process.env.BASE_RPC_URL || undefined, { timeout: 10_000 });
  // Local nonce tracking so concurrent reveals in one process don't reuse a nonce.
  const account = privateKeyToAccount(pk, { nonceManager });
  return {
    wallet: createWalletClient({ account, chain: baseSepolia, transport }),
    pub: createPublicClient({ chain: baseSepolia, transport }),
    address,
  };
}

type ChainClients = ReturnType<typeof buildClients>;
let clients: ChainClients | null | undefined;

/** Lazily built clients, or null when anchoring is off or not configured. */
function chainClients(): ChainClients | null {
  if (clients !== undefined) return clients;
  const pk = process.env.RELAYER_PRIVATE_KEY;
  const address = process.env.ANCHOR_CONTRACT_ADDRESS;
  if (process.env.ANCHOR_ENABLED !== 'true' || !pk || !address) {
    console.warn('[chain] anchoring disabled (needs ANCHOR_ENABLED=true, RELAYER_PRIVATE_KEY, ANCHOR_CONTRACT_ADDRESS)');
    clients = null;
    return clients;
  }
  clients = buildClients(pk as Hex, address as Hex);
  return clients;
}

/** Read-only client (verify API block times). Needs no relayer key. */
export function chainReader() {
  return createPublicClient({ chain: baseSepolia, transport: http(process.env.BASE_RPC_URL || undefined, { timeout: 4_000 }) });
}

interface AnchorArgs {
  roundId: string;
  roomId: string;
  roundIdx: number;
  root: Hex;
  leafCount: number;
}

/** Send anchor() with one retry. Never resends once a hash exists (that would anchor twice). */
async function sendAnchor(c: ChainClients, i: AnchorArgs): Promise<Hex> {
  let lastError: unknown;
  for (let attempt = 1; attempt <= 2; attempt++) {
    let hash: Hex | undefined;
    try {
      hash = await c.wallet.writeContract({
        address: c.address,
        abi: ANCHOR_ABI,
        functionName: 'anchor',
        args: [idToBytes32(i.roundId), idToBytes32(i.roomId), i.roundIdx, i.root, i.leafCount],
      });
    } catch (e) {
      lastError = e;
      console.warn(`[chain] anchor send attempt ${attempt} failed for round ${i.roundId}:`, firstLine(e));
      if (attempt === 1) await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
      continue;
    }
    const receipt = await c.pub.waitForTransactionReceipt({ hash, timeout: RECEIPT_TIMEOUT_MS }).catch((e: unknown) => {
      console.warn('[chain] receipt not confirmed in time, keeping tx', hash, firstLine(e));
      return null;
    });
    if (receipt && receipt.status !== 'success') throw new Error(`anchor tx reverted: ${hash}`);
    return hash;
  }
  throw lastError;
}

const firstLine = (e: unknown) => String((e as Error)?.message ?? e).split('\n')[0];

/**
 * Stores the round's leaves in `anchors`, anchors the root on Base Sepolia, then writes
 * `anchors.tx_hash` + `rounds.anchor_tx` and pings clients. Idempotent per round. Never throws.
 */
export async function anchorRoot(i: {
  roundId: string; roomId: string; roundIdx: number; root: string; leaves: string[];
}): Promise<{ txHash?: string }> {
  try {
    if (!isBytes32(i.root)) throw new Error(`root is not bytes32: ${i.root.slice(0, 20)}`);
    const pool = db();
    const { rows } = await pool.query<{ id: string; tx_hash: string | null }>(
      'select id, tx_hash from public.anchors where round_id = $1 order by (tx_hash is not null) desc, created_at desc limit 1',
      [i.roundId],
    );
    if (rows[0]?.tx_hash) return { txHash: rows[0].tx_hash };

    let anchorId = rows[0]?.id;
    if (anchorId) {
      await pool.query('update public.anchors set root = $2, leaves = $3::jsonb where id = $1', [anchorId, i.root, JSON.stringify(i.leaves)]);
    } else {
      const ins = await pool.query<{ id: string }>(
        'insert into public.anchors (round_id, root, leaves, chain_id) values ($1, $2, $3::jsonb, $4) returning id',
        [i.roundId, i.root, JSON.stringify(i.leaves), ANCHOR_CHAIN_ID],
      );
      anchorId = ins.rows[0].id;
    }
    await pool.query('update public.rounds set commit_root = coalesce(commit_root, $2) where id = $1', [i.roundId, i.root]);

    const c = chainClients();
    if (!c) return {};

    const started = Date.now();
    const txHash = await sendAnchor(c, {
      roundId: i.roundId,
      roomId: i.roomId,
      roundIdx: i.roundIdx,
      root: i.root,
      leafCount: Math.min(i.leaves.length, 65_535),
    });
    await pool.query('update public.anchors set tx_hash = $2 where id = $1', [anchorId, txHash]);
    await pool.query('update public.rounds set anchor_tx = $2 where id = $1', [i.roundId, txHash]);
    console.info(`[chain] anchored round ${i.roundId} (${i.leaves.length} leaves) in ${Date.now() - started}ms: ${txHash}`);
    await bumpAndBroadcast(i.roomId);
    return { txHash };
  } catch (e) {
    console.error(`[chain] anchorRoot failed for round ${i.roundId}:`, firstLine(e));
    return {};
  }
}
