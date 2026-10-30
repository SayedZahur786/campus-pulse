// OWNER: S1. Lobby-level room operations: create, join, settings, pack, bots, kick, rematch.
import 'server-only';
import { randomUUID } from 'node:crypto';
import { customAlphabet } from 'nanoid';
import * as ai from '@/lib/ai';
import { AppError } from '@/lib/contracts/api';
import {
  AI_PACK_TIMEOUT_MS, AVATARS, BOT_NAMES, MAX_PLAYERS, ROOM_CODE_ALPHABET, ROOM_CODE_LEN,
} from '@/lib/contracts/constants';
import type { Question, RoomSettings } from '@/lib/contracts/types';
import { tx } from '@/lib/server/db';
import { bumpAndBroadcast } from '@/lib/server/broadcast';
import * as repo from './repo';
import type { RoomRow } from './repo';
import { withTimeout } from './util';

const makeCode = customAlphabet(ROOM_CODE_ALPHABET, ROOM_CODE_LEN);
const CODE_ATTEMPTS = 8;

export interface Profile { nickname: string; avatar: string; facts?: Record<string, string> }

export async function requireRoom(code: string): Promise<RoomRow> {
  const room = await repo.getRoomByCode(code);
  if (!room) throw new AppError('ROOM_NOT_FOUND', 'Room not found');
  return room;
}

export function assertHost(room: RoomRow, userId: string): void {
  if (room.host_id !== userId) throw new AppError('NOT_HOST', 'Only the host can do that');
}

function assertLobby(room: RoomRow): void {
  if (room.status !== 'lobby') throw new AppError('BAD_PHASE', 'Only in the lobby');
}

/** Create a room with a fresh code (retrying on collision) and add the host as a player. */
export async function createRoom(hostId: string, settings: RoomSettings, host: Profile): Promise<{ code: string; roomId: string }> {
  const room = await tx(async (c) => {
    for (let i = 0; i < CODE_ATTEMPTS; i++) {
      const room = await repo.insertRoom(c, { code: makeCode(), hostId, settings });
      if (!room) continue;
      await repo.insertPlayer(c, { roomId: room.id, userId: hostId, ...host, isHost: true });
      return room;
    }
    throw new AppError('INTERNAL', 'Could not allocate a room code, try again');
  });
  return { code: room.code, roomId: room.id };
}

/**
 * Join (or idempotently rejoin) a room. Works in lobby and mid-game: a late joiner spectates the current
 * round and plays from the next one. Kicked players can't come back.
 */
export async function joinRoom(code: string, userId: string, profile: Profile): Promise<void> {
  const room = await requireRoom(code);
  await tx(async (c) => {
    await repo.getRoomById(room.id, c, true); // serialise joins so MAX_PLAYERS holds under races
    const existing = await repo.getPlayer(room.id, userId, c);
    if (existing?.kicked) throw new AppError('NOT_IN_ROOM', 'The host removed you from this room');
    if (existing) {
      await repo.updateProfile(c, room.id, userId, profile);
      return;
    }
    if (room.status === 'ended') throw new AppError('BAD_PHASE', 'This game has ended');
    if ((await repo.countActivePlayers(c, room.id)) >= MAX_PLAYERS) throw new AppError('ROOM_FULL', `Room is full (${MAX_PLAYERS} max)`);
    await repo.insertPlayer(c, { roomId: room.id, userId, ...profile });
  });
  await bumpAndBroadcast(room.id, room.code);
}

export async function updateRoomSettings(code: string, userId: string, settings: RoomSettings): Promise<void> {
  const room = await requireRoom(code);
  assertHost(room, userId);
  assertLobby(room);
  const changed = await tx((c) => repo.updateSettings(c, room.id, settings));
  if (!changed) throw new AppError('BAD_PHASE', 'Only in the lobby');
  await bumpAndBroadcast(room.id, room.code);
}

/** Ask the AI for a custom pack (8s cap). Keeps the previous pack if the AI returns nothing. */
export async function generateRoomPack(code: string, userId: string, vibe: string): Promise<{ count: number }> {
  const room = await requireRoom(code);
  assertHost(room, userId);
  assertLobby(room);
  const players = await repo.getPlayers(room.id);
  const generated = await withTimeout<Question[]>(
    () => ai.generatePack({
      vibe, pack: room.settings.pack, spice: room.settings.spice, modes: room.settings.playlist,
      players: players.filter((p) => !p.is_bot).map((p) => ({ nickname: p.nickname, facts: p.facts })),
    }),
    AI_PACK_TIMEOUT_MS, [], 'generatePack',
  );
  const valid = (Array.isArray(generated) ? generated : []).filter((q) => q && typeof q.text === 'string' && typeof q.mode === 'string');
  const settings: RoomSettings = { ...room.settings, vibe };
  await repo.setGenerated(room.id, valid.length ? valid : room.generated ?? [], settings);
  await bumpAndBroadcast(room.id, room.code);
  return { count: valid.length };
}

/** Add a bot player ("Chai Bot", "Biscuit Bot", ...). Host only, lobby only. */
export async function addBot(code: string, userId: string): Promise<{ botId: string }> {
  const room = await requireRoom(code);
  assertHost(room, userId);
  assertLobby(room);
  const botId = randomUUID();
  await tx(async (c) => {
    await repo.getRoomById(room.id, c, true);
    const players = await repo.getPlayers(room.id, c);
    if (players.length >= MAX_PLAYERS) throw new AppError('ROOM_FULL', `Room is full (${MAX_PLAYERS} max)`);
    const used = new Set(players.map((p) => p.nickname));
    const botCount = players.filter((p) => p.is_bot).length;
    const name = BOT_NAMES.find((n) => !used.has(n)) ?? `${BOT_NAMES[botCount % BOT_NAMES.length]} ${botCount + 1}`;
    const avatar = AVATARS[Math.floor(Math.random() * AVATARS.length)];
    await repo.insertPlayer(c, { roomId: room.id, userId: botId, nickname: name.slice(0, 16), avatar, isBot: true });
  });
  await bumpAndBroadcast(room.id, room.code);
  return { botId };
}

/** Host removes a player (not themselves). Works in any phase; kicked players stop counting immediately. */
export async function kick(code: string, userId: string, targetId: string): Promise<void> {
  const room = await requireRoom(code);
  assertHost(room, userId);
  if (targetId === userId) throw new AppError('INVALID_INPUT', "You can't kick yourself");
  const done = await repo.kickPlayer(room.id, targetId);
  if (!done) throw new AppError('NOT_IN_ROOM', 'That player is not in the room');
  await bumpAndBroadcast(room.id, room.code);
}

/**
 * Host starts a rematch: a new lobby with the same settings, the host and the old room's bots.
 * Idempotent: the new code is stored as `rooms.final.rematchCode` (rooms.final is jsonb and only exists once
 * the game has ended) and returned to every later caller. Other players follow via `state.room.rematchCode`.
 */
export async function rematch(code: string, userId: string): Promise<{ code: string }> {
  const old = await requireRoom(code);
  assertHost(old, userId);
  if (old.status !== 'ended') throw new AppError('BAD_PHASE', 'Finish this game first');
  const result = await tx(async (c) => {
    const room = await repo.getRoomById(old.id, c, true);
    if (room?.final?.rematchCode) return { code: room.final.rematchCode, created: null };
    const players = await repo.getPlayers(old.id, c);
    const host = players.find((p) => p.user_id === userId);
    let created: RoomRow | null = null;
    for (let i = 0; i < CODE_ATTEMPTS && !created; i++) {
      created = await repo.insertRoom(c, { code: makeCode(), hostId: userId, settings: old.settings });
    }
    if (!created) throw new AppError('INTERNAL', 'Could not allocate a room code, try again');
    await repo.insertPlayer(c, {
      roomId: created.id, userId, isHost: true,
      nickname: host?.nickname ?? 'Host', avatar: host?.avatar ?? AVATARS[0], facts: host?.facts,
    });
    for (const b of players.filter((p) => p.is_bot)) {
      await repo.insertPlayer(c, { roomId: created.id, userId: randomUUID(), nickname: b.nickname, avatar: b.avatar, isBot: true });
    }
    await repo.patchFinal(old.id, { rematchCode: created.code }, c);
    return { code: created.code, created };
  });
  if (result.created) await bumpAndBroadcast(old.id, old.code);
  return { code: result.code };
}
