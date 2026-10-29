// S3. Mind Reader reveal: giant % rolls up to yesPct, avgGuess marker, perception gap line, guesses as dots.
'use client';
import { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import type { RevealPayload } from '@/lib/contracts/types';
import { cn } from '@/lib/utils';
import { PlayerAvatar, text, useConfetti, useStage, type PlayerLookup, type Size } from './util';

type Predict = Extract<RevealPayload, { kind: 'predict' }>;

function useCountUp(target: number, run: boolean, ms = 1500): number {
  const [v, setV] = useState(0);
  useEffect(() => {
    if (!run) return;
    const start = performance.now();
    let raf = 0;
    const step = (t: number) => {
      const k = Math.min(1, (t - start) / ms);
      setV(Math.round(target * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, run, ms]);
  return v;
}

export function PredictReveal({ reveal, players, size, stageKey }: { reveal: Predict; players: PlayerLookup; size: Size; stageKey: string }) {
  const stage = useStage(4, 1500, stageKey); // 0 count, 1 avg marker, 2 gap line, 3 dots
  const pct = useCountUp(reveal.yesPct, true);
  const gap = Math.abs(reveal.avgGuess - reveal.yesPct);
  const best = [...reveal.perPlayer].sort((a, b) => b.points - a.points)[0];
  useConfetti(stage >= 3 && !!best && best.points >= 90, stageKey);

  return (
    <div className="flex w-full flex-col items-center gap-4">
      <div className="text-center">
        <div className={cn('font-display font-black tabular-nums text-pink', text.big[size])}>{pct}%</div>
        <div className={cn('text-muted-foreground', text.body[size])}>said YES</div>
      </div>

      <div className={cn('relative w-full', size === 'screen' ? 'h-24' : 'h-14')}>
        <div className="absolute inset-x-0 top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-secondary" />
        <motion.div className="absolute top-1/2 h-1.5 -translate-y-1/2 rounded-full bg-pink" initial={{ width: 0 }}
          animate={{ width: `${reveal.yesPct}%` }} transition={{ duration: 1.5, ease: 'easeOut' }} />
        {stage >= 1 && (
          <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
            className="absolute top-0 -translate-x-1/2 text-center" style={{ left: `${reveal.avgGuess}%` }}>
            <div className={cn('font-bold text-yellow', text.small[size])}>avg guess {reveal.avgGuess}%</div>
            <div className="mx-auto h-8 w-0.5 bg-yellow" />
          </motion.div>
        )}
        {stage >= 3 && reveal.perPlayer.map((p, i) => (
          <motion.div key={p.playerId} initial={{ opacity: 0, scale: 0 }} animate={{ opacity: 1, scale: 1 }} transition={{ delay: i * 0.08 }}
            className="absolute bottom-0 -translate-x-1/2" style={{ left: `${p.guess}%` }} title={`${players.name(p.playerId)}: ${p.guess}%`}>
            <PlayerAvatar id={p.playerId} players={players} size="sm" />
          </motion.div>
        ))}
      </div>

      {stage >= 2 && (
        <motion.p initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }} className={cn('text-center font-display font-bold', text.title[size])}>
          Perception gap: you thought <span className="text-yellow">{reveal.avgGuess}%</span>, it&apos;s{' '}
          <span className="text-pink">{reveal.yesPct}%</span>
          {gap <= 5 ? ' 🔮 scary accurate' : gap >= 25 ? ' 😳 way off' : ''}
        </motion.p>
      )}

      {stage >= 3 && size === 'screen' && (
        <div className="grid w-full grid-cols-3 gap-2 text-xl">
          {[...reveal.perPlayer].sort((a, b) => b.points - a.points).map((p) => (
            <div key={p.playerId} className="flex items-center gap-2 rounded-xl bg-surface px-3 py-2">
              <PlayerAvatar id={p.playerId} players={players} size="sm" />
              <span className="truncate">{players.name(p.playerId)}</span>
              <span className="ml-auto text-muted-foreground">{p.choice === 'yes' ? '👍' : '👎'} {p.guess}%</span>
              <span className="font-bold text-mint">+{p.points}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
