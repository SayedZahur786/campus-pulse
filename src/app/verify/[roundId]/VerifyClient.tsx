// OWNER: S6. Fetches /api/verify/[roundId] and recomputes every commitment and the Merkle root in the browser.
'use client';
import { useCallback, useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { Logo } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { verifyBundle, type VerifyResponse } from '@/lib/chain/core';
import { MODES } from '@/lib/contracts/modes';
import type { ModeId } from '@/lib/contracts/types';

type Load =
  | { status: 'loading' }
  | { status: 'error'; message: string; retry: boolean }
  | { status: 'ready'; data: VerifyResponse };

const short = (h: string) => `${h.slice(0, 10)}…${h.slice(-6)}`;

function describePayload(kind: string, payload: unknown, names: Map<string, string>): string {
  if (payload === null || typeof payload !== 'object') return '';
  const p = payload as Record<string, unknown>;
  if (typeof p.text === 'string') return `“${p.text}”`;
  if (typeof p.choice === 'string') return `${String(p.choice).toUpperCase()} · guessed ${String(p.guess)}%`;
  if (typeof p.playerId === 'string') return `voted for ${names.get(p.playerId) ?? 'a player'}`;
  if (typeof p.ballotId === 'string') return `voted for entry ${p.ballotId}`;
  return kind;
}

export function VerifyClient({ roundId }: { roundId: string }) {
  const [load, setLoad] = useState<Load>({ status: 'loading' });

  const fetchBundle = useCallback(async (quiet = false) => {
    if (!quiet) setLoad({ status: 'loading' });
    try {
      const res = await fetch(`/api/verify/${encodeURIComponent(roundId)}`, { cache: 'no-store' });
      const json = (await res.json().catch(() => null)) as (VerifyResponse & { error?: { code: string; message: string } }) | null;
      if (!res.ok || !json || json.error) {
        const code = json?.error?.code;
        setLoad({
          status: 'error',
          message: code === 'BAD_PHASE' ? 'Verification opens right after the reveal. Check back in a few seconds.' : json?.error?.message ?? `HTTP ${res.status}`,
          retry: code !== 'ROOM_NOT_FOUND' && code !== 'INVALID_INPUT',
        });
        return;
      }
      setLoad({ status: 'ready', data: json });
    } catch {
      setLoad({ status: 'error', message: 'Network error', retry: true });
    }
  }, [roundId]);

  useEffect(() => {
    void fetchBundle();
  }, [fetchBundle]);

  // Keep polling until the anchor tx lands (it is sent right after the reveal).
  const pendingTx = load.status === 'ready' && !load.data.txHash;
  useEffect(() => {
    if (!pendingTx) return;
    const t = setTimeout(() => void fetchBundle(true), 5_000);
    return () => clearTimeout(t);
  }, [pendingTx, fetchBundle, load]);

  const result = useMemo(() => {
    if (load.status !== 'ready') return null;
    try {
      return verifyBundle(load.data);
    } catch {
      return null;
    }
  }, [load]);

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-5 safe-px py-6">
      <header className="flex items-center justify-between">
        <Link href="/"><Logo className="text-xl" /></Link>
        <span className="text-sm text-muted-foreground">🔒 Proof of fair play</span>
      </header>

      <p className="rounded-2xl bg-surface p-4 text-sm leading-relaxed">
        Every vote was locked with a cryptographic commitment the moment voting closed. Nobody, including us,
        can change the votes after the fact.
      </p>

      {load.status === 'loading' && <p className="animate-pulse text-center text-muted-foreground">Loading proof…</p>}

      {load.status === 'error' && (
        <div className="flex flex-col items-center gap-3 rounded-2xl bg-surface p-6 text-center" data-testid="verify-error">
          <p>{load.message}</p>
          {load.retry && <Button onClick={() => void fetchBundle()} className="h-12">Try again</Button>}
        </div>
      )}

      {load.status === 'ready' && <Proof data={load.data} result={result} />}
    </main>
  );
}

function Proof({ data, result }: { data: VerifyResponse; result: ReturnType<typeof verifyBundle> | null }) {
  const mode = MODES[data.round.mode as ModeId];
  const names = new Map(data.submissions.map((s) => [s.userId, s.nickname ?? 'Player']));
  const txUrl = data.txHash && data.explorer ? `${data.explorer.replace(/\/$/, '')}/tx/${data.txHash}` : null;
  const hiddenCount = data.submissions.filter((s) => s.hidden).length;

  return (
    <>
      <section className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Room {data.round.roomCode} · Round {data.round.idx + 1} · {mode ? `${mode.emoji} ${mode.name}` : data.round.mode}
        </p>
        <h1 className="font-display text-2xl font-bold leading-tight">{data.round.question || 'Round'}</h1>
      </section>

      <section className="flex flex-col gap-3">
        <Status ok={!!data.txHash} testId="anchored-status"
          yes={`Anchored on Base Sepolia${data.anchoredAt ? ` at ${new Date(data.anchoredAt).toLocaleString()}` : ''}`}
          no={data.root ? 'Commit root recorded, waiting for the chain tx…' : 'This round was not anchored'} />
        <Status ok={!!result?.ok} testId="root-status"
          yes="Recomputed root matches, right here in your browser"
          no={result ? 'Recomputed root does NOT match' : 'Could not recompute the root'} />
      </section>

      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-2 rounded-2xl bg-surface p-4 text-sm">
        <dt className="text-muted-foreground">Commit root</dt>
        <dd className="truncate font-mono" title={data.root ?? ''}>{data.root ? short(data.root) : '—'}</dd>
        <dt className="text-muted-foreground">Recomputed</dt>
        <dd className="truncate font-mono" title={result?.recomputedRoot ?? ''}>{result ? short(result.recomputedRoot) : '—'}</dd>
        <dt className="text-muted-foreground">Commitments</dt>
        <dd>{data.leaves.length}{hiddenCount ? ` (${hiddenCount} hidden by moderation)` : ''}</dd>
        <dt className="text-muted-foreground">Chain</dt>
        <dd>Base Sepolia testnet ({data.chainId})</dd>
        <dt className="text-muted-foreground">Transaction</dt>
        <dd className="truncate">
          {txUrl ? <a href={txUrl} target="_blank" rel="noreferrer" className="font-mono text-pink underline">{short(data.txHash!)}</a> : '—'}
        </dd>
      </dl>

      <section className="flex flex-col gap-2">
        <h2 className="font-semibold">Revealed commitments</h2>
        <ul className="flex flex-col gap-2">
          {data.submissions.map((s, i) => {
            const check = result?.checks[i];
            const good = !!check && check.inLeaves && check.matchesStored;
            return (
              <li key={`${s.userId}-${s.kind}`} className="flex flex-col gap-1 rounded-xl bg-surface p-3 text-sm" data-testid="verify-submission">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold">{s.nickname ?? 'Player'} · {s.kind}</span>
                  <span aria-label={good ? 'verified' : 'not verified'}>{good ? '✅' : '❌'}</span>
                </div>
                <span className="break-words">{s.hidden ? '🚫 hidden by moderation (hash only)' : describePayload(s.kind, s.payload, names)}</span>
                <span className="truncate font-mono text-xs text-muted-foreground">
                  salt {s.salt ?? '—'} · hash {short(check?.recomputed ?? s.commitHash)}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="text-xs text-muted-foreground">
        How it works: each answer and vote is hashed as keccak256(round, player, kind, payload, salt) when it is
        submitted. The hashes form a Merkle tree whose root is written to a public testnet contract. This page
        rebuilds every hash and the root from the revealed data. No tokens, no money, testnet only.
      </p>
    </>
  );
}

function Status({ ok, yes, no, testId }: { ok: boolean; yes: string; no: string; testId: string }) {
  return (
    <div className="flex min-h-12 items-center gap-3 rounded-2xl bg-surface p-3" data-testid={testId} data-ok={ok}>
      <span className="text-2xl">{ok ? '✅' : '⏳'}</span>
      <span className="font-medium">{ok ? yes : no}</span>
    </div>
  );
}
