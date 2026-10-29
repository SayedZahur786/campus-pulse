// OWNER: S5 (my data / delete)
'use client';
import { useState } from 'react';
import Link from 'next/link';
import { toast } from 'sonner';
import { Logo } from '@/components/shared';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/client/api';
import { currentSession } from '@/lib/client/session';
import { supabaseBrowser } from '@/lib/supabase/browser';

export default function Page() {
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  async function remove() {
    setBusy(true);
    try {
      if (await currentSession()) await api.deleteMe();
      await supabaseBrowser().auth.signOut().catch(() => {});
      try {
        localStorage.removeItem('pulse:profile');
      } catch {
        /* ignore */
      }
      setDone(true);
    } catch (e) {
      toast.error((e as Error).message || 'Could not delete, try again');
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col gap-6 safe-px safe-pt safe-pb py-8">
      <Link href="/"><Logo className="text-xl" /></Link>
      <h1 className="text-3xl font-bold">My data</h1>
      {done ? (
        <p className="text-mint">✅ Deleted. Your anonymous account and everything you submitted are gone.</p>
      ) : (
        <>
          <p className="text-muted-foreground">
            This deletes your anonymous account, your nickname, facts, answers and votes in every room, right now. It
            can&apos;t be undone.
          </p>
          {confirming ? (
            <div className="flex gap-2">
              <Button variant="destructive" size="lg" className="flex-1" onClick={remove} disabled={busy} data-testid="confirm-delete">
                {busy ? 'Deleting…' : 'Yes, delete everything'}
              </Button>
              <Button variant="secondary" size="lg" onClick={() => setConfirming(false)} disabled={busy}>Cancel</Button>
            </div>
          ) : (
            <Button variant="destructive" size="lg" onClick={() => setConfirming(true)} data-testid="delete-me">
              Delete my data
            </Button>
          )}
        </>
      )}
      <p className="text-sm text-muted-foreground">
        Read the <Link href="/privacy" className="underline">privacy policy</Link>.
      </p>
    </main>
  );
}
