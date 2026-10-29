// OWNER: S2
import { Suspense } from 'react';
import type { Metadata } from 'next';
import { PlayerApp } from '@/components/player/PlayerApp';

export const metadata: Metadata = { title: 'Playing · Campus Pulse' };

export default async function Page({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const roomCode = decodeURIComponent(code).toUpperCase();
  return (
    // useRoom reads useSearchParams, which needs a Suspense boundary.
    <Suspense fallback={<main className="grid h-dvh place-items-center text-muted-foreground">Loading…</main>}>
      <PlayerApp code={roomCode} />
    </Suspense>
  );
}
