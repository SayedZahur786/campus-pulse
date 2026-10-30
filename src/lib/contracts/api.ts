// FROZEN CONTRACT (contracts-v1). zod schemas for every request body in docs/MASTER_PLAN.md §6.4.
import { z } from 'zod';
import { ANSWER_MAX_LEN, AVATARS, FACT_MAX, NICKNAME_MAX } from './constants';
import type { ApiError, ErrorCode } from './types';

export const modeIdSchema = z.enum(['hot_seat', 'pitch_battle', 'herd', 'most_likely', 'mind_reader', 'turing', 'bluff']);
export const presetIdSchema = z.enum(['party_mix', 'hacker_house', 'trip', 'campus']);
export const packIdSchema = z.enum(['party', 'hacker_house', 'trip', 'campus']);
export const spiceSchema = z.union([z.literal(0), z.literal(1), z.literal(2)]);

export const roomSettingsSchema = z.object({
  preset: presetIdSchema,
  playlist: z.array(modeIdSchema).min(1).max(7),
  rounds: z.union([z.literal(5), z.literal(8), z.literal(12), z.literal(20)]),
  pack: packIdSchema,
  spice: spiceSchema,
  vibe: z.string().trim().max(200).optional(),
  anchor: z.boolean(),
});

export const nicknameSchema = z.string().trim().min(1).max(NICKNAME_MAX);
export const avatarSchema = z.string().refine((a) => (AVATARS as readonly string[]).includes(a), 'unknown avatar');
export const factsSchema = z.record(z.string().max(60), z.string().trim().max(FACT_MAX)).optional();

export const playerProfileSchema = z.object({
  nickname: nicknameSchema,
  avatar: avatarSchema,
  facts: factsSchema,
  isAdult: z.literal(true),
});

export const createRoomBody = z.object({ settings: roomSettingsSchema, host: playerProfileSchema });
export const joinBody = playerProfileSchema;
export const settingsBody = z.object({ settings: roomSettingsSchema });
export const packBody = z.object({ vibe: z.string().trim().min(3).max(200) });
export const emptyBody = z.object({}).passthrough();
export const kickBody = z.object({ userId: z.string().uuid() });
export const advanceBody = z.object({
  roundId: z.string().uuid(),
  fromPhase: z.enum(['intro', 'answer', 'vote', 'reveal']),
  force: z.boolean().optional(),
});
export const reportBody = z.object({
  roomCode: z.string().trim().toUpperCase(),
  roundId: z.string().uuid(),
  ballotId: z.string().min(1).max(64),
  reason: z.string().trim().max(200).optional().default(''),
});

export const submitBody = z.union([
  z.object({ roundId: z.string().uuid(), kind: z.literal('answer'), text: z.string().trim().min(1).max(ANSWER_MAX_LEN) }),
  z.object({
    roundId: z.string().uuid(),
    kind: z.literal('answer'),
    choice: z.enum(['yes', 'no']),
    guess: z.number().int().min(0).max(100),
  }),
  z.object({ roundId: z.string().uuid(), kind: z.literal('vote'), ballotId: z.string().min(1).max(64) }),
  z.object({ roundId: z.string().uuid(), kind: z.literal('vote'), playerId: z.string().uuid() }),
]);

/** Thrown by route handlers; `fail()` in src/lib/server/http.ts turns it into a JSON ApiError. */
export class AppError extends Error {
  constructor(
    public readonly code: ErrorCode,
    message: string = code,
    public readonly status: number = statusFor(code),
  ) {
    super(message);
  }
  toJSON(): ApiError {
    return { error: { code: this.code, message: this.message } };
  }
}

export function statusFor(code: ErrorCode): number {
  switch (code) {
    case 'UNAUTHENTICATED': return 401;
    case 'NOT_HOST':
    case 'NOT_IN_ROOM':
    case 'NOT_ADULT': return 403;
    case 'ROOM_NOT_FOUND': return 404;
    case 'BAD_PHASE':
    case 'ALREADY_SUBMITTED':
    case 'ROOM_FULL': return 409;
    case 'INVALID_INPUT':
    case 'MODERATED': return 422;
    default: return 500;
  }
}

/** Parse a JSON request body. Throws AppError('INVALID_INPUT' | 'NOT_ADULT'). */
export async function parseBody<S extends z.ZodTypeAny>(schema: S, req: Request): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    const text = await req.text();
    raw = text ? JSON.parse(text) : {};
  } catch {
    throw new AppError('INVALID_INPUT', 'Body must be JSON');
  }
  const res = schema.safeParse(raw);
  if (!res.success) {
    const adultIssue = res.error.issues.find((i) => i.path.at(-1) === 'isAdult');
    if (adultIssue) throw new AppError('NOT_ADULT', 'You must be 18+ to play');
    throw new AppError('INVALID_INPUT', res.error.issues.map((i) => `${i.path.join('.') || 'body'}: ${i.message}`).join('; '));
  }
  return res.data;
}
