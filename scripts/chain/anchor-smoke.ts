// OWNER: S6. Live end-to-end check of lib/chain without the game engine:
// creates a throwaway room + revealed round with 3 commitments, runs anchorRoot (real Base Sepolia tx),
// optionally checks GET <base>/api/verify/<roundId>, then deletes the room (cascades to its rows).
// Run: pnpm tsx --conditions=react-server scripts/chain/anchor-smoke.ts [--base http://localhost:3006] [--keep]
import { randomBytes, randomUUID } from 'node:crypto';
import { config } from 'dotenv';

config({ path: '.env.local', quiet: true });

const arg = (n: string) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main(): Promise<number> {
  // Imported after dotenv so the modules see the env.
  const { anchorRoot, commitHash, computeRoot } = await import('../../src/lib/chain');
  const { verifyBundle } = await import('../../src/lib/chain/core');
  const { db } = await import('../../src/lib/server/db');
  const pool = db();
  const base = arg('--base');
  const roomId = randomUUID();
  const roundId = randomUUID();
  const players = [randomUUID(), randomUUID(), randomUUID()];
  let failed = false;

  try {
    await pool.query(
      `insert into public.rooms (id, code, host_id, status, settings, round_idx)
       values ($1, $2, $3, 'playing', $4::jsonb, 0)`,
      [roomId, `SMK${randomBytes(2).toString('hex').toUpperCase()}`, players[0],
        JSON.stringify({ preset: 'party_mix', playlist: ['most_likely'], rounds: 5, pack: 'party', spice: 1, anchor: true })],
    );
    for (const [n, id] of players.entries()) {
      await pool.query(
        `insert into public.room_players (room_id, user_id, nickname, avatar, is_host) values ($1, $2, $3, '🤖', $4)`,
        [roomId, id, `Smoke ${n + 1}`, n === 0],
      );
    }
    await pool.query(
      `insert into public.rounds (id, room_id, idx, mode, phase, question) values ($1, $2, 0, 'most_likely', 'reveal', $3::jsonb)`,
      [roundId, roomId, JSON.stringify({ id: 'smoke', text: 'Most likely to anchor a Merkle root at 3am?' })],
    );
    const leaves: string[] = [];
    for (const [n, id] of players.entries()) {
      const payload = { playerId: players[(n + 1) % players.length] };
      const salt = randomBytes(16).toString('hex');
      const hash = commitHash({ roundId, userId: id, kind: 'vote', payload, salt });
      leaves.push(hash);
      await pool.query(
        `insert into public.submissions (round_id, user_id, kind, payload, salt, commit_hash) values ($1, $2, 'vote', $3::jsonb, $4, $5)`,
        [roundId, id, JSON.stringify(payload), salt, hash],
      );
    }
    const { root } = computeRoot(leaves);
    const started = Date.now();
    const { txHash } = await anchorRoot({ roundId, roomId, roundIdx: 0, root, leaves });
    console.log(`anchorRoot -> ${txHash ?? 'no tx'} in ${Date.now() - started}ms`);
    if (!txHash) failed = true;
    else console.log(`${process.env.NEXT_PUBLIC_CHAIN_EXPLORER ?? 'https://sepolia.basescan.org'}/tx/${txHash}`);

    const again = await anchorRoot({ roundId, roomId, roundIdx: 0, root, leaves });
    if (again.txHash !== txHash) {
      console.error('second anchorRoot call was not idempotent');
      failed = true;
    }
    const { rows } = await pool.query<{ anchor_tx: string | null; commit_root: string | null }>('select anchor_tx, commit_root from public.rounds where id = $1', [roundId]);
    console.log(`rounds.anchor_tx ${rows[0]?.anchor_tx === txHash ? 'ok' : 'MISSING'}, commit_root ${rows[0]?.commit_root === root ? 'ok' : 'MISSING'}`);
    if (rows[0]?.anchor_tx !== txHash) failed = true;

    if (base) {
      const res = await fetch(`${base}/api/verify/${roundId}`);
      const body = await res.json();
      const result = res.ok ? verifyBundle(body) : null;
      console.log(`GET /api/verify -> ${res.status}, root ${body.root === root ? 'ok' : 'MISMATCH'}, recompute ${result?.ok ? 'ok' : 'FAILED'}, anchoredAt ${body.anchoredAt}`);
      console.log(`page: ${base}/verify/${roundId}`);
      if (!result?.ok) failed = true;
    }
  } finally {
    if (process.argv.includes('--keep')) console.log(`kept room ${roomId} round ${roundId}`);
    else await pool.query('delete from public.rooms where id = $1', [roomId]);
    await pool.end();
  }
  console.log(failed ? 'FAIL' : 'PASS');
  return failed ? 1 : 0;
}

main().then(
  (c) => process.exit(c),
  (e) => {
    console.error('FATAL', (e as Error).message);
    process.exit(1);
  },
);
