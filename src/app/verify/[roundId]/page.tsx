// OWNER: S6
import type { Metadata } from 'next';
import { VerifyClient } from './VerifyClient';

export const metadata: Metadata = { title: 'Verified round · Campus Pulse' };

export default async function Page({ params }: { params: Promise<{ roundId: string }> }) {
  const { roundId } = await params;
  return <VerifyClient roundId={roundId} />;
}
