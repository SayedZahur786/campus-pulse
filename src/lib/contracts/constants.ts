// FROZEN CONTRACT (contracts-v1). Every number from docs/MASTER_PLAN.md §3 lives here.

// Room
export const MAX_PLAYERS = 12;
export const MIN_PLAYERS = 3;
export const ROUND_OPTIONS = [5, 8, 12, 20] as const;
export const DEFAULT_ROUNDS = 8;
export const ONLINE_WINDOW_MS = 15_000;
export const LAST_SEEN_THROTTLE_MS = 5_000;
export const POLL_MS = 2_000;
export const ADVANCE_GRACE_MS = 500;
export const ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const ROOM_CODE_LEN = 5;
export const ROOM_TTL_DAYS = 7;
export const NICKNAME_MAX = 16;
export const FACT_MAX = 80;
export const FACT_PROMPTS = ['Your go-to 2am order?', 'Your toxic trait in one line?', 'The app you open most?'] as const;
export const BOT_NAMES = ['Chai Bot', 'Biscuit Bot', 'Samosa Bot', 'Maggi Bot', 'Vada Pav Bot', 'Jalebi Bot'] as const;
export const AVATARS = [
  '😎', '🤓', '🥸', '🤠', '👻', '🤖', '👽', '🐵', '🦊', '🐼', '🐯', '🦁',
  '🐸', '🐧', '🦄', '🐙', '🦖', '🍕', '🌶️', '🔥', '⚡', '🎧', '🚀', '🧋',
] as const;

// AI timeouts
export const AI_TIMEOUT_MS = 4_000;
export const AI_HOSTLINE_TIMEOUT_MS = 3_000;
export const AI_PACK_TIMEOUT_MS = 8_000;
export const HOSTLINE_MAX = 140;

// Hot Seat (§3.3)
export const PTS_PER_VOTE = 100;
export const PTS_SEAT_PICK = 150;
export const PTS_SUBJECT_VOTED = 50;

// Pitch Battle (§3.4)
export const PTS_PITCH_WINNER = 200;

// Turing (§3.5)
export const PTS_TURING_SPOT = 100;
export const PTS_TURING_FOOLED = 50;
export const TURING_AI_COUNT = (humans: number) => (humans >= 6 ? 2 : 1);

// Bluff (§3.6)
export const PTS_BLUFF_TRUTH = 100;
export const PTS_BLUFF_FOOLED = 50;
export const BLUFF_MAX_LEN = 60;

// Herd (§3.7)
export const PTS_HERD_MAJORITY = 100;
export const HERD_MAX_LEN = 30;

// Most Likely (§3.8)
export const PTS_MOST_LIKELY_HIT = 50;

// Mind Reader (§3.8): max(0, 100 - 2*|guess - yesPct|), rounded to nearest 5
export const MIND_READER_MAX = 100;
export const MIND_READER_SLOPE = 2;
export const MIND_READER_ROUND_TO = 5;

// Write-vote answers (§3.3/3.4/3.5)
export const ANSWER_MAX_LEN = 90;
export const REMOVED_TEXT = '🚫 cooked too hard, removed';
