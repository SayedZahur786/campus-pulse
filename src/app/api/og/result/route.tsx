// OWNER: S3. Result card for a player (champion or their award), with an emoji summary of the game.
import { ImageResponse } from 'next/og';
import { MODES } from '@/lib/contracts/modes';
import { loadRoom } from '../_data';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BG = '#0B0B12';

export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const code = (params.get('code') ?? '').slice(0, 8);
  const playerId = params.get('player') ?? '';
  let state = null;
  try {
    state = await loadRoom(code);
  } catch (e) {
    console.error('[og/result] load failed', (e as Error).message);
  }
  const final = state?.final;
  const player = state?.players.find((p) => p.id === playerId) ?? state?.players.find((p) => p.id === final?.winnerId);

  if (!state || !final || !player) {
    return new ImageResponse(
      (
        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', background: BG, color: '#F5F5FA', fontSize: 64 }}>
          Campus Pulse 🎉
        </div>
      ),
      { width: 1200, height: 630 },
    );
  }

  const award = final.awards.find((a) => a.playerId === player.id);
  const rank = final.standings.find((s) => s.playerId === player.id)?.rank;
  const isChamp = final.winnerId === player.id;
  const summary = state.room.settings.playlist.map((m) => MODES[m].emoji).join('');

  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center',
        justifyContent: 'center', background: BG, color: '#F5F5FA', gap: 18 }}>
        <div style={{ display: 'flex', fontSize: 36, fontWeight: 700 }}>Campus<span style={{ color: '#FF3D7F' }}>Pulse</span></div>
        <div style={{ display: 'flex', fontSize: 150 }}>{player.avatar}</div>
        <div style={{ display: 'flex', fontSize: 80, fontWeight: 900 }}>{player.nickname}</div>
        <div style={{ display: 'flex', fontSize: 52, color: '#FFD23F' }}>
          {isChamp ? '🏆 Champion' : award ? `${award.emoji} ${award.title}` : `#${rank ?? '?'} of ${state.players.length}`}
        </div>
        <div style={{ display: 'flex', fontSize: 34, color: '#9A9AB0' }}>
          {player.score} pts · {state.players.length} players · {summary}
        </div>
      </div>
    ),
    { width: 1200, height: 630, headers: { 'cache-control': 'public, max-age=3600' } },
  );
}
