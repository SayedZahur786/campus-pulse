import { randomUUID } from 'node:crypto';
import { it } from 'vitest';
it.skipIf(!process.env.SUPABASE_DB_URL)('debug', async () => {
  const t0 = Date.now();
  const log = (m: string) => console.log(`[${Date.now() - t0}ms] ${m}`);
  const e = await import('@/lib/engine');
  const repo = await import('@/lib/engine/repo');
  const hostId = randomUUID();
  const { code, roomId } = await e.createRoom(hostId, { preset: 'party_mix', playlist: ['most_likely'], rounds: 5, pack: 'party', spice: 1, anchor: false }, { nickname: 'D', avatar: '😎' });
  log('created ' + code);
  try {
    await e.addBot(code, hostId); log('bot1');
    await e.addBot(code, hostId); await e.addBot(code, hostId); log('bots');
    await e.startGame(roomId); log('started');
    let st = await e.getRoomState(code, hostId); log('state ' + st.round?.phase);
    await e.advance(st.round!.id, 'intro', { force: true }); log('advanced');
    st = await e.getRoomState(code, hostId); log('state ' + st.round?.phase + ' submitted=' + st.round?.submittedIds.length);
  } finally {
    await repo.deleteRoom(roomId); log('deleted');
    const { db } = await import('@/lib/server/db'); await db().end();
  }
}, 60_000);
