// OWNER: S6. GET /api/verify/[roundId]: commitment root, anchor tx and revealed submissions for a round.
// Only after the reveal, so nobody can read votes early. Moderation-hidden answers keep only their hash.
import { z } from 'zod';
import { AppError } from '@/lib/contracts/api';
import type { VerifyResponse, VerifySubmission } from '@/lib/chain/core';
import { ANCHOR_CHAIN_ID, chainReader } from '@/lib/chain';
import { db } from '@/lib/server/db';
import { handle, ok } from '@/lib/server/http';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const uuid = z.string().uuid();
const blockTimes = new Map<string, string>();

/** Block timestamp of the anchor tx (ISO), cached; null if the RPC is slow or the tx is pending. */
async function anchoredAt(txHash: string): Promise<string | null> {
  const hit = blockTimes.get(txHash);
  if (hit) return hit;
  try {
    const client = chainReader();
    const receipt = await client.getTransactionReceipt({ hash: txHash as `0x${string}` });
    const block = await client.getBlock({ blockNumber: receipt.blockNumber });
    const iso = new Date(Number(block.timestamp) * 1000).toISOString();
    if (blockTimes.size > 1_000) blockTimes.clear();
    blockTimes.set(txHash, iso);
    return iso;
  } catch (e) {
    console.warn('[verify] block time lookup failed', txHash, (e as Error).message?.split('\n')[0]);
    return null;
  }
}

export async function GET(_req: Request, { params }: { params: Promise<{ roundId: string }> }) {
  return handle(async () => {
    const { roundId } = await params;
    if (!uuid.safeParse(roundId).success) throw new AppError('INVALID_INPUT', 'Not a round id');
    const pool = db();

    const { rows: [round] } = await pool.query<{
      id: string; idx: number; mode: string; phase: string; question: { text?: string; subjectId?: string } | null;
      commit_root: string | null; anchor_tx: string | null; room_id: string; code: string;
    }>(
      `select r.id, r.idx, r.mode, r.phase, r.question, r.commit_root, r.anchor_tx, r.room_id, rm.code
         from public.rounds r join public.rooms rm on rm.id = r.room_id
        where r.id = $1`,
      [roundId],
    );
    if (!round) throw new AppError('ROOM_NOT_FOUND', 'Round not found');
    if (round.phase !== 'reveal' && round.phase !== 'done') throw new AppError('BAD_PHASE', 'Verification opens after the reveal');

    const [{ rows: anchors }, { rows: subs }] = await Promise.all([
      pool.query<{ root: string; leaves: unknown; tx_hash: string | null; chain_id: number | null }>(
        `select root, leaves, tx_hash, chain_id from public.anchors
          where round_id = $1 order by (tx_hash is not null) desc, created_at desc limit 1`,
        [roundId],
      ),
      pool.query<{ user_id: string; kind: string; payload: unknown; salt: string; commit_hash: string; flagged: boolean; nickname: string | null }>(
        `select s.user_id, s.kind, s.payload, s.salt, s.commit_hash, s.flagged, p.nickname
           from public.submissions s
           left join public.room_players p on p.room_id = $2 and p.user_id = s.user_id
          where s.round_id = $1 order by s.created_at`,
        [roundId, round.room_id],
      ),
    ]);
    const anchor = anchors[0];

    const names = new Map(subs.map((s) => [s.user_id, s.nickname]));
    let question = round.question?.text ?? '';
    const subjectId = round.question?.subjectId;
    if (subjectId) {
      const subjectName =
        names.get(subjectId) ??
        (await pool.query<{ nickname: string }>('select nickname from public.room_players where room_id = $1 and user_id = $2', [round.room_id, subjectId])).rows[0]?.nickname;
      if (subjectName) question = question.replaceAll('{subject}', subjectName);
    }

    const submissions: VerifySubmission[] = subs.map((s) => ({
      userId: s.user_id,
      nickname: s.nickname,
      kind: s.kind,
      payload: s.flagged ? null : s.payload,
      salt: s.flagged ? null : s.salt,
      commitHash: s.commit_hash,
      hidden: s.flagged,
    }));

    const txHash = anchor?.tx_hash ?? round.anchor_tx ?? null;
    const body: VerifyResponse = {
      roundId,
      root: anchor?.root ?? round.commit_root ?? null,
      txHash,
      chainId: anchor?.chain_id ?? ANCHOR_CHAIN_ID,
      // Without an anchors row (anchoring off) the leaves are every stored commitment of the round.
      leaves: anchor
        ? (Array.isArray(anchor.leaves) ? (anchor.leaves as unknown[]) : []).filter((l): l is string => typeof l === 'string')
        : subs.map((s) => s.commit_hash),
      anchoredAt: txHash ? await anchoredAt(txHash) : null,
      explorer: process.env.NEXT_PUBLIC_CHAIN_EXPLORER ?? null,
      round: { idx: round.idx, mode: round.mode, question, roomCode: round.code, phase: round.phase },
      submissions,
    };
    return ok(body);
  });
}
