// OWNER: S2. Emoji reactions. The caller wires `onReact` (lead swaps in S3's sendReaction at merge).
'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { cn } from '@/lib/utils';
import { vibrate } from './logic';

export const REACTIONS = ['😂', '🔥', '💀', '👏', '😱', '🐄'] as const;

export function ReactionBar({ onReact, className }: { onReact: (emoji: string) => void; className?: string }) {
  const [burst, setBurst] = useState<{ id: number; emoji: string } | null>(null);
  return (
    <div className={cn('relative flex justify-center gap-1', className)} data-testid="reaction-bar">
      {REACTIONS.map((emoji) => (
        <motion.button
          key={emoji}
          type="button"
          whileTap={{ scale: 1.35 }}
          className="grid size-12 place-items-center rounded-full bg-surface text-2xl ring-1 ring-border"
          aria-label={`React ${emoji}`}
          onClick={() => {
            vibrate(10);
            setBurst({ id: Date.now(), emoji });
            onReact(emoji);
          }}
        >
          {emoji}
        </motion.button>
      ))}
      <AnimatePresence>
        {burst && (
          <motion.span
            key={burst.id}
            className="pointer-events-none absolute -top-2 left-1/2 text-4xl"
            initial={{ y: 0, opacity: 1, x: '-50%' }}
            animate={{ y: -60, opacity: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.8 }}
            onAnimationComplete={() => setBurst(null)}
          >
            {burst.emoji}
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  );
}
