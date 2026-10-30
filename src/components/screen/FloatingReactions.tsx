// S3. Emojis floating up the big screen.
'use client';
import { AnimatePresence, motion } from 'motion/react';
import { useReactions } from '@/components/reveal/reactions';

export function FloatingReactions({ code }: { code: string | null }) {
  const items = useReactions(code);
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
      <AnimatePresence>
        {items.map((r) => (
          <motion.span key={r.id} className="absolute bottom-0 text-6xl" style={{ left: `${r.x}%` }}
            initial={{ y: 0, opacity: 1, scale: 0.6 }} animate={{ y: '-90vh', opacity: 0, scale: 1.4, x: [0, 20, -20, 0] }}
            exit={{ opacity: 0 }} transition={{ duration: 3, ease: 'easeOut' }}>
            {r.emoji}
          </motion.span>
        ))}
      </AnimatePresence>
    </div>
  );
}
