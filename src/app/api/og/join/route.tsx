// OWNER: S3. Join card: "Join my Campus Pulse game, code ABCDE".
import { ImageResponse } from 'next/og';
import { ROOM_CODE_ALPHABET, ROOM_CODE_LEN } from '@/lib/contracts/constants';

export const runtime = 'nodejs';

export function GET(req: Request) {
  const raw = new URL(req.url).searchParams.get('code') ?? '';
  const code = raw.toUpperCase().split('').filter((c) => ROOM_CODE_ALPHABET.includes(c)).join('').slice(0, ROOM_CODE_LEN);
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'center',
        alignItems: 'center', background: '#0B0B12', color: '#F5F5FA', fontSize: 48, gap: 24 }}>
        <div style={{ display: 'flex', fontSize: 40, fontWeight: 700 }}>
          Campus<span style={{ color: '#FF3D7F' }}>Pulse</span>
        </div>
        <div style={{ display: 'flex' }}>Join my game 🎉</div>
        <div style={{ display: 'flex', fontSize: 160, fontWeight: 900, letterSpacing: 24, color: '#FFD23F' }}>{code || '?????'}</div>
        <div style={{ display: 'flex', fontSize: 32, color: '#9A9AB0' }}>🔥🐄👑🔮🦈 · AI-hosted party games · no app needed</div>
      </div>
    ),
    { width: 1200, height: 630, headers: { 'cache-control': 'public, max-age=86400' } },
  );
}
