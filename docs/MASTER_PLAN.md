# Campus Pulse: Master Build Plan

Party game for friend groups. Phones are controllers, an optional big screen is the stage, AI is the host. Built in 3 hours by 1 lead Claude Code session + 6 parallel builder sessions.

---

## How to use this file (for the human)

1. Do **Section 0 (Prerequisites)** before you start the clock. It takes about 15 minutes and none of it can be parallelised.
2. Create an empty folder, put this file at `docs/MASTER_PLAN.md`, open Claude Code in that folder.
3. Paste this kickoff prompt into the lead session:

```
You are the LEAD session building Campus Pulse. Read docs/MASTER_PLAN.md fully before doing anything.
1. Execute Phase 0 (Section 8) yourself: scaffold, install every dependency, write the frozen contracts (Section 6), migration (Section 5), stubs, fixtures, CLAUDE.md. Make `pnpm build` pass. Commit and tag contracts-v1.
2. Create six git worktrees and spawn six builder sessions S1-S6 in parallel using the briefs in Section 9, verbatim, each run in the background in its own worktree.
3. Monitor every 10-15 minutes through each worktree's status/S{n}.md and git log. Answer CONTRACT REQUESTs yourself on main.
4. Follow the timeline in Section 8 exactly. Apply the cut list (Section 11) at the T+1:25 and T+2:10 checkpoints.
5. Merge in the order in Section 10, run the integration checklist (Section 12), deploy, and prepare the demo.
Never let a builder edit files outside its ownership (Section 7). Start Phase 0 now.
```

4. Stay near your laptop for keys/approvals, and have 3-5 friends with phones ready at about T+2:10 for real testing.

**Honest scope note:** the P0 party game (5 modes, join flow, big screen, reveals, AI host, share card) is realistic in 3 hours if Phase 0 is clean. P1 items (Turing, Bluff, anchoring, daily drop, insights) are marked so the lead can drop them without breaking anything.

---

## 0. Prerequisites (before the clock, ~15 min)

| Item | What to do |
|---|---|
| Node 20+, pnpm, git | `corepack enable && corepack prepare pnpm@latest --activate` |
| Supabase project | Create project. Settings > Auth > enable **Anonymous sign-ins**. Copy URL, anon key, service role key. Install Supabase CLI and `supabase login` (optional; SQL editor works too). |
| Anthropic API key | console.anthropic.com. Put a small spend cap on it. |
| Vercel | Account + `pnpm i -g vercel && vercel login`. |
| GitHub | Empty repo `campus-pulse`. |
| Foundry | `curl -L https://foundry.paradigm.xyz \| bash && foundryup` (gives `forge`, `cast`, `anvil`). |
| Coinbase CDP API key (auto-faucet) | portal.cdp.coinbase.com → create a Secret API key and a Wallet Secret. This lets the `chain-wallet` skill pull Base Sepolia ETH by API, so nobody solves faucet captchas. No relayer wallet needed up front; the skill generates it. |
| Etherscan API key (optional, contract verification) | etherscan.io/myapikey. One V2 key covers Base Sepolia. Skip it and the contract still works; it just isn't source-verified on Basescan. |
| PostHog (optional) | Project key + host. |

Fill `.env.local` (lead creates `.env.example` with these names in Phase 0):

```
NEXT_PUBLIC_APP_URL=http://localhost:3000
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
ANTHROPIC_API_KEY=
AI_MODEL_FAST=claude-haiku-5-5
AI_MODEL_SMART=claude-sonnet-5-5
AI_MOCK=false
ANCHOR_ENABLED=false
BASE_RPC_URL=https://sepolia.base.org
RELAYER_PRIVATE_KEY=
ANCHOR_CONTRACT_ADDRESS=
NEXT_PUBLIC_CHAIN_EXPLORER=https://sepolia.basescan.org
CDP_API_KEY_ID=
CDP_API_KEY_SECRET=
CDP_WALLET_SECRET=
ETHERSCAN_API_KEY=
NEXT_PUBLIC_POSTHOG_KEY=
NEXT_PUBLIC_POSTHOG_HOST=https://us.i.posthog.com
```

`AI_MOCK=true` makes every AI function return deterministic fake output, so the game runs and tests pass with no API key.

---

## 1. Product in one page

**One line:** Jackbox-style party games for Indian friend groups, run by an AI host. Join with a code in 10 seconds, no app install, no signup.

**Where it gets played:** hacker houses, hostel wings, friend trips, resort nights, college fests, and remote group calls.

**Core loop (one round, about 90 seconds):**
1. A question drops (from a curated pack or AI-written for *this* group).
2. Everyone answers on their phone.
3. Everyone votes (in modes with voting).
4. Animated reveal on the big screen and on phones, with an AI host one-liner and points flying.
5. Leaderboard, then the next round. After 8-10 rounds: awards ("Group Wrapped"), a share card and a rematch.

**What makes it fun (design principles):**
- **It's about us.** Questions use friends' names and the optional "facts" they share on join. That's why Hot Seat and Most Likely hit harder than generic trivia.
- **Everyone acts every round.** There's no waiting while one person plays.
- **Reveal is the payoff.** Vote counts animate, authors are revealed, and the pink cow drops. Make the reveal theatrical.
- **Short and punchy.** Answers are capped at 30-90 characters. The best answers are the shortest.
- **Roast the situation, never the identity.** This is a hard safety rule (Section 3.9).

**Non-negotiable product rules (India legal + trust):**
- 18+ only (checkbox gate on join). DPDP treats under-18 users as children, which brings parental consent duties.
- No money, no stakes, no tokens, no wallets. Points are never redeemable for anything. This keeps it outside the Online Gaming Act's "online money game" definition.
- Free-text answers are moderated before they appear on any ballot or screen. There is a report button and a host kick.
- Private room content (answers, facts, votes) is never used for anything outside the room. Rooms auto-expire after 7 days.
- (P1) Only answers to *public pack* questions in Herd and Mind Reader can feed anonymous aggregate insights, and only with explicit opt-in. Minimum N of 50 per published cut.
- Crypto is invisible: (P1) we hash-anchor each round's commit root so votes are provably not edited after the fact. Users never see gas or a wallet.

---

## 2. Game catalog

### 2.1 MVP modes (ship in this build)

The modes are built on 4 engine "families", so modes are cheap to add.

| Mode | Family | How it plays | Why it's fun | Best for |
|---|---|---|---|---|
| 🔥 **Hot Seat** (P0) | write_vote | One friend is in the seat. Question about them ("{subject} becomes hostel warden for a day. First rule?"). Everyone else writes an answer. Everyone votes the best. The seat's own vote is the "Seat's Pick" bonus. | It's the group roasting one person with love. The seat reacting is the show. | Everywhere |
| 🐄 **Herd** (P0) | herd | Open question ("Best 2am food?"). Write one short answer. Score if you match the group's majority. If exactly one person is alone, they get the **Pink Cow**, and you can't win while holding it. | Arguing over whether "Maggi" = "Maggi noodles". AI clusters answers and the room fights the AI. | Trips, campus |
| 👑 **Most Likely** (P0) | pick_player | "Most likely to become a unicorn founder?" Everyone votes for a friend. The winner gets a title. Voters who picked the winner score. | Instant group truth. Titles become inside jokes. | Everywhere |
| 🔮 **Mind Reader** (P0) | predict | Yes/No question + slide to guess what % of the group said Yes. Score by how close your guess is. Reveal shows the perception gap. | "You all thought 30%, it's 70%." This is the Campus Pulse data engine. | Campus, hacker house |
| 🦈 **Pitch Battle** (P0) | write_vote | AI drops an absurd startup prompt ("Uber for ___, but on-chain"). Everyone writes a one-line pitch, then votes. An AI "Shark" delivers a verdict on the winner. | Built for hacker houses. Pure Quiplash energy. | Hacker house, fests |
| 🤖 **Turing** (P1) | write_vote | Everyone answers a prompt. The AI secretly adds 1-2 answers written in the group's style. Vote for which one is the AI. You score for spotting it, and get roasted as "Certified Bot" if people pick yours. | An AI-themed game for an AI+crypto house. It always produces screenshots. | Hacker house |
| 🃏 **Bluff** (P1) | write_vote | A weird-but-true question with a hidden real answer. Everyone writes a convincing fake. Pick the truth among the fakes. You score for picking the truth and for every friend you fooled. | Psych!/Fibbage, the classic. | Trips, resort nights |

### 2.2 v2 ideas (do NOT build now, listed for roadmap and pitch)

| Idea | Setting | Mechanic |
|---|---|---|
| Imposter | Bus rides, trips | Everyone gets a secret word except one. Describe it in one word, then vote out the imposter. Needs private roles. |
| Two Truths & a Lie | Resort nights | The seat writes 3 statements, everyone votes the lie. |
| Spectrum | Hacker house | One player gets a hidden point on a scale ("Overrated ↔ Underrated") and gives a clue. The team guesses the point. |
| Never Have I Ever (anon) | Resort nights (spice 2) | Anonymous yes counts only, with a perception-gap reveal. |
| Demo Day Oracle | Hacker house | Predict real outcomes (who wins, who ships). Settles later. Points only, never money. |
| Commit Roast | Hacker house | Connect GitHub. The AI writes Hot Seat questions from your public commit messages. |
| Trip Wrapped | Trips | A multi-day group recap across every game played on the trip. Shareable. |
| Wing Wars + Daily Pulse | Campus | A daily async 5-card drop per group with streaks, a group-vs-group leaderboard, and a weekly campus-wide reveal. |
| Red Flag / Green Flag | Campus, trips | Vote on friend-written roommate or dating scenarios. |

### 2.3 Playlist presets (host picks one in the lobby)

| Preset | Modes in rotation | Default spice |
|---|---|---|
| Party Mix | hot_seat, herd, most_likely, mind_reader, pitch_battle | 1 |
| Hacker House | pitch_battle, hot_seat, mind_reader, most_likely, turing* | 1 |
| Trip / Resort | hot_seat, herd, most_likely, bluff*, mind_reader | 1 (host may pick 2) |
| Campus | herd, mind_reader, most_likely, hot_seat | 0 |

\* If P1 modes are cut, `pickQuestions` silently skips them.

---

## 3. Exact rules and scoring (S1 implements, S1 tests)

Constants live in `src/lib/contracts/constants.ts`.

### 3.1 Players and rounds
- Room size is 3-12 players. Write-vote and herd modes need at least 3 participants, and the host can add "Chai Bot" AI players to reach 3.
- Default is 8 rounds (host chooses 5, 8 or 12). Modes rotate through the playlist in order. Hot Seat rotates the subject round-robin, and nobody sits twice before everyone has sat once.
- **Required submitters** for a phase are players where `kicked = false`, `joined_at < round.created_at` and online (`last_seen` within 15s). Bots always count and submit instantly.
- **Late joiners** see the current round as spectators and participate from the next round.

### 3.2 Phases per family
| Family | Phases |
|---|---|
| write_vote | intro → answer → vote → reveal |
| herd | intro → answer → reveal |
| pick_player | intro → vote → reveal |
| predict | intro → answer → reveal |

**Default timers (seconds):** intro 4; answer 45 (herd 25, mind_reader 20, pitch_battle 60); vote 25; reveal 12. The host can tap "Next" to end a reveal early.

**Advance rule:** a phase advances when every required submitter has submitted, or when `now >= phase_ends_at`. Advancing must be idempotent (see Section 6.4).

### 3.3 Hot Seat (write_vote, needsSubject)
- The subject does not write an answer. Everyone else writes text of 1-90 characters.
- The ballot holds the moderated answers, shuffled, with authors hidden.
- Everyone votes, including the subject. You cannot vote for your own answer.
- **Points:**
  - +100 per vote received.
  - +150 Seat's Pick bonus to the author the subject voted for.
  - The subject gets +50 for voting.
- **Reveal:** each entry with its votes, author, and a `seatPick` flag.

### 3.4 Pitch Battle (write_vote)
- Everyone writes a pitch of 1-90 characters. Everyone votes, not for their own pitch.
- **Points:**
  - +100 per vote received.
  - +200 to the round winner (most votes). On a tie, the bonus is split and rounded down to a multiple of 10.
- The AI hostLine plays the "Shark verdict" on the winning pitch.

### 3.5 Turing (write_vote, P1)
- Every human writes text of 1-90 characters.
- The server injects AI answers: 1 if there are ≤5 humans, 2 if there are 6+.
- The ballot holds the humans' answers plus the AI answers. Players vote for the one they think is the AI and cannot vote for their own answer.
- **Points:**
  - +100 for picking an AI answer.
  - +50 to a human author for each vote their answer wrongly got ("Certified Bot" award fuel).

### 3.6 Bluff (write_vote, P1)
- The question has a hidden `truth`. Each player writes a fake of 1-60 characters.
- If a fake matches the truth (case-, space- and punctuation-insensitive), the answer is rejected with "too close to the truth, try another".
- The ballot holds the fakes plus the truth. Players vote for what they think is the truth and cannot vote for their own fake.
- **Points:**
  - +100 for picking the truth.
  - +50 to a fake's author for each player it fooled.

### 3.7 Herd (herd)
- Each player writes 1-30 characters.
- The server clusters the answers with AI (synonyms and spelling variants merge), falling back to normalized exact matching.
- **Majority** is the single largest cluster. If two or more clusters tie for largest, there is no majority and nobody scores.
- **Points:** +100 to each majority member.
- **Pink Cow:**
  - If exactly one cluster has exactly 1 member and every other player is in clusters of size ≥2, that lone player gets the cow.
  - The previous holder loses it, and only one player holds it at a time.
  - At game end the cow holder cannot rank #1. If they are on top, they drop to #2 and #2 becomes the winner.

### 3.8 Most Likely (pick_player) and Mind Reader (predict)
- **Most Likely:**
  - Vote for any other player (no self-votes).
  - **Title:** the player or players with the most votes (ties share it).
  - **Points:** +50 to each voter who voted for a title holder. Receiving votes gives no points, so nobody is punished for being voted.
- **Mind Reader:**
  - Each submission is `{choice: yes|no, guess: 0-100}`.
  - `yesPct = round(100 * yesCount / submitters)`.
  - **Points:** `max(0, 100 - 2 * |guess - yesPct|)`, rounded to the nearest 5.
  - **Reveal:** yesPct, the average guess, and each player's choice, guess and points. A "Perception gap" line compares the average guess with the actual result.

### 3.9 Safety rules (S4 enforces in prompts and moderation)
- **Never generate or allow:**
  - Jokes targeting caste, religion, ethnicity, region, body, skin colour, sexuality, gender identity, disability or family.
  - Sexual content about a player.
  - Phone numbers, emails, addresses.
  - Threats, self-harm content, slurs (English, Hindi, Hinglish).
- **Spice levels:**
  - 0 is clean.
  - 1 is roast-y and cheeky.
  - 2 is party and flirty but never explicit, and requires the host to opt in (all players are already 18+).
- A flagged answer is replaced on the ballot by "🚫 cooked too hard, removed". Its author gets 0 points for the round.

### 3.10 End-of-game awards (S1 computes; S4 writes the wrap line)
- 🏆 Champion: top score, after the cow rule.
- 🐑 Most in Sync: most Herd majority hits.
- 🔮 Mind Reader: lowest average guess error.
- 🩷 Chaos Agent: most cows received.
- 😂 Crowd Favourite: most write_vote votes received.
- 🤖 Certified Bot: most Turing wrong-votes (P1).
- 👑 Main Character: most Most Likely titles.

Skip any award with no eligible data. Ties go to the earlier joiner.

---

## 4. Architecture

```
Phones (/play/CODE)        Big screen (/screen/CODE)
      │  HTTP actions (POST /api/rooms/CODE/*)       ▲
      │  GET /api/rooms/CODE/state (personalized)    │
      ▼                                              │
 Next.js 15 App Router on Vercel (route handlers, server-authoritative engine)
      │ service role                 │ after(): AI calls, anchoring
      ▼                              ▼
 Supabase Postgres  ── Realtime broadcast "v" (version ping) ──► all clients refetch
      │
 Anthropic API (fast: hostLine, moderation, clustering, bots; smart: pack generation)
 Base Sepolia (P1): PulseAnchor.sol, relayer wallet via viem
```

**Key decisions (locked):**
- **Server-authoritative.** Clients never compute scores and never read the `submissions` table.
- **Sync = version ping + personalized refetch.** Every mutation bumps `rooms.version` and broadcasts `{version}` on the Realtime channel `room:CODE`. A client that sees a higher version calls `GET /state`. Clients **also poll /state every 2s** while visible, as the fallback. This removes all RLS/realtime complexity and keeps private data (your own ballot id, the subject flag) per user.
- **Timers are timestamps.** `phase_ends_at` lives in the DB. Clients render the countdown using clock skew from `serverNow`. At zero, any client calls `/advance`, and the server checks the condition with a conditional UPDATE.
- **All DB access goes through route handlers with the service role.** RLS is enabled on every table with zero policies, so only the service role can read or write. Supabase is used client-side only for anonymous auth and the broadcast subscription.
- **AI calls have hard timeouts and deterministic fallbacks.** The game never blocks on AI for more than 4s, except pack generation in the lobby (8s, with a seed fallback).

**Stack:** Next.js 15 (App Router, TypeScript, `src/`), Tailwind v4, shadcn/ui, motion (framer-motion), canvas-confetti, qrcode.react, @supabase/supabase-js + @supabase/ssr, zod, nanoid, @anthropic-ai/sdk, viem, @openzeppelin/merkle-tree, posthog-js, next/og, vitest, @playwright/test, lucide-react, sonner. pnpm. Foundry for the contract.

**Next.js 15 gotchas, for every session:**
- Route `params` are a Promise: `{ params }: { params: Promise<{ code: string }> }`, then `const { code } = await params`.
- Use `after()` from `next/server` for fire-and-forget work. Route handlers that touch the DB need `export const runtime = 'nodejs'` and `export const dynamic = 'force-dynamic'`.

---

## 5. Data model (Phase 0: `supabase/migrations/0001_init.sql`)

All tables are created up front so no builder needs a migration.

```sql
create extension if not exists pgcrypto;

create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null,
  avatar text not null default '🙂',
  college text,
  is_adult boolean not null default false,
  research_opt_in boolean not null default false,
  consent_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.groups (            -- P1 persistent friend groups
  id uuid primary key default gen_random_uuid(),
  name text not null,
  invite_code text unique not null,
  created_by uuid not null,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid references public.groups(id) on delete cascade,
  user_id uuid not null,
  joined_at timestamptz not null default now(),
  primary key (group_id, user_id)
);

create table public.streaks (           -- P1
  group_id uuid references public.groups(id) on delete cascade,
  user_id uuid not null,
  current int not null default 0,
  best int not null default 0,
  last_played date,
  primary key (group_id, user_id)
);

create table public.rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  host_id uuid not null,
  group_id uuid references public.groups(id),
  status text not null default 'lobby' check (status in ('lobby','playing','ended')),
  settings jsonb not null,
  plan jsonb,                 -- [{mode, question, subjectId?}] built at start
  generated jsonb,            -- AI-generated Question[] for this room
  round_idx int not null default -1,
  version int not null default 0,
  final jsonb,                -- FinalResults when ended
  created_at timestamptz not null default now(),
  ended_at timestamptz
);

create table public.room_players (
  room_id uuid references public.rooms(id) on delete cascade,
  user_id uuid not null,      -- no FK: bots use random uuids
  nickname text not null,
  avatar text not null,
  facts jsonb not null default '{}'::jsonb,
  is_host boolean not null default false,
  is_bot boolean not null default false,
  score int not null default 0,
  has_cow boolean not null default false,
  stats jsonb not null default '{}'::jsonb,  -- award counters
  kicked boolean not null default false,
  last_seen timestamptz not null default now(),
  joined_at timestamptz not null default now(),
  primary key (room_id, user_id)
);

create table public.rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references public.rooms(id) on delete cascade,
  idx int not null,
  mode text not null,
  phase text not null check (phase in ('intro','answer','vote','reveal','done')),
  phase_ends_at timestamptz,
  question jsonb not null,    -- {id,text,subjectId?,truth?,pack,spice}  (truth never sent to clients)
  ballot jsonb,               -- [{id,text}] no authors
  ballot_private jsonb,       -- [{id,authorId|'ai'|'truth'}] server only
  results jsonb,
  commit_root text,
  anchor_tx text,
  created_at timestamptz not null default now(),
  unique (room_id, idx)
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  round_id uuid references public.rounds(id) on delete cascade,
  user_id uuid not null,
  kind text not null check (kind in ('answer','vote')),
  payload jsonb not null,
  salt text not null,
  commit_hash text not null,
  flagged boolean not null default false,
  created_at timestamptz not null default now(),
  unique (round_id, user_id, kind)
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  room_id uuid, round_id uuid, ballot_id text,
  reporter_id uuid not null, reason text,
  created_at timestamptz not null default now()
);

create table public.anchors (           -- P1
  id uuid primary key default gen_random_uuid(),
  round_id uuid references public.rounds(id) on delete cascade,
  root text not null, leaves jsonb not null, tx_hash text, chain_id int,
  created_at timestamptz not null default now()
);

create table public.public_answers (    -- P1 opt-in aggregate insights, no user id
  id uuid primary key default gen_random_uuid(),
  question_id text not null, mode text not null,
  answer jsonb not null, college text,
  created_at timestamptz not null default now()
);

create index on public.rounds (room_id, idx);
create index on public.submissions (round_id);
create index on public.room_players (room_id);

alter table public.profiles enable row level security;
alter table public.groups enable row level security;
alter table public.group_members enable row level security;
alter table public.streaks enable row level security;
alter table public.rooms enable row level security;
alter table public.room_players enable row level security;
alter table public.rounds enable row level security;
alter table public.submissions enable row level security;
alter table public.reports enable row level security;
alter table public.anchors enable row level security;
alter table public.public_answers enable row level security;
-- No policies on purpose: only the service role (route handlers) can access.
```

---

## 6. Frozen contracts (Phase 0 writes these; builders import, never edit)

### 6.1 `src/lib/contracts/types.ts`

```ts
export type ModeId = 'hot_seat' | 'pitch_battle' | 'herd' | 'most_likely' | 'mind_reader' | 'turing' | 'bluff';
export type Family = 'write_vote' | 'herd' | 'pick_player' | 'predict';
export type Phase = 'intro' | 'answer' | 'vote' | 'reveal' | 'done';
export type Spice = 0 | 1 | 2;
export type PackId = 'party' | 'hacker_house' | 'trip' | 'campus';
export type PresetId = 'party_mix' | 'hacker_house' | 'trip' | 'campus';

export interface RoomSettings {
  preset: PresetId;
  playlist: ModeId[];
  rounds: 5 | 8 | 12;
  pack: PackId;
  spice: Spice;
  vibe?: string;                 // "6 SST juniors on a Goa trip, cricket + hackathons"
  anchor: boolean;               // P1
}

export interface Question {
  id: string;
  mode: ModeId;
  text: string;                  // may contain {subject} / {random}
  spice: Spice;
  pack: PackId | 'ai';
  truth?: string;                // bluff only, server-only
}

export interface PublicPlayer {
  id: string; nickname: string; avatar: string; score: number;
  isHost: boolean; isBot: boolean; online: boolean; hasCow: boolean;
}

export interface BallotItem { id: string; text: string; }

export type RevealPayload =
  | { kind: 'write_vote'; entries: { id: string; text: string; authorId: string | 'ai' | 'truth';
      voterIds: string[]; isAI?: boolean; isTruth?: boolean; seatPick?: boolean; removed?: boolean }[] }
  | { kind: 'herd'; clusters: { label: string; memberIds: string[]; answers: string[] }[];
      majorityLabel: string | null; cowTo: string | null }
  | { kind: 'pick_player'; tally: { playerId: string; voterIds: string[] }[]; titleTo: string[] }
  | { kind: 'predict'; yesPct: number; avgGuess: number;
      perPlayer: { playerId: string; choice: 'yes' | 'no'; guess: number; points: number }[] };

export interface RoundResults {
  deltas: Record<string, number>;
  reveal: RevealPayload;
  hostLine?: string;
}

export interface PublicRound {
  id: string; idx: number; mode: ModeId; family: Family; phase: Phase;
  phaseEndsAt: string | null;
  question: { text: string; subjectId?: string };   // already templated with names
  submittedIds: string[];                           // who has submitted in current phase
  ballot?: BallotItem[];
  results?: RoundResults;
  commitRoot?: string; anchorTx?: string;
}

export interface MeState {
  id: string; isHost: boolean; isSubject: boolean; isSpectator: boolean;
  submitted: boolean;            // submitted in current phase
  ownBallotId?: string;          // to disable voting own entry
}

export interface Award { id: string; title: string; emoji: string; playerId: string; reason: string; }

export interface FinalResults {
  standings: { playerId: string; score: number; rank: number }[];
  winnerId: string; awards: Award[]; wrapLine?: string;
}

export interface RoomState {
  version: number;
  serverNow: string;
  room: { code: string; status: 'lobby' | 'playing' | 'ended'; hostId: string;
          settings: RoomSettings; roundIdx: number; totalRounds: number };
  players: PublicPlayer[];
  round: PublicRound | null;
  me: MeState | null;            // null if requester not in room
  final?: FinalResults;
}

export type SubmitBody =
  | { roundId: string; kind: 'answer'; text: string }                           // write_vote, herd
  | { roundId: string; kind: 'answer'; choice: 'yes' | 'no'; guess: number }    // predict
  | { roundId: string; kind: 'vote'; ballotId: string }                         // write_vote
  | { roundId: string; kind: 'vote'; playerId: string };                        // pick_player

export interface ApiError { error: { code: ErrorCode; message: string } }
export type ErrorCode =
  | 'UNAUTHENTICATED' | 'ROOM_NOT_FOUND' | 'NOT_IN_ROOM' | 'NOT_HOST' | 'BAD_PHASE'
  | 'ALREADY_SUBMITTED' | 'INVALID_INPUT' | 'MODERATED' | 'ROOM_FULL' | 'NOT_ADULT' | 'INTERNAL';
```

### 6.2 `src/lib/contracts/modes.ts` (metadata only, logic lives in S1's engine)

```ts
export interface ModeDef {
  id: ModeId; family: Family; name: string; emoji: string; tagline: string;
  minPlayers: number; needsSubject: boolean; p1?: boolean;
  phases: Phase[]; timers: Partial<Record<Phase, number>>;
  maxLen?: number;
}
export const MODES: Record<ModeId, ModeDef> = {
  hot_seat:     { id:'hot_seat', family:'write_vote', name:'Hot Seat', emoji:'🔥', tagline:'One friend in the seat. Roast with love.', minPlayers:3, needsSubject:true,  phases:['intro','answer','vote','reveal'], timers:{intro:4,answer:45,vote:25,reveal:12}, maxLen:90 },
  pitch_battle: { id:'pitch_battle', family:'write_vote', name:'Pitch Battle', emoji:'🦈', tagline:'One line. One pitch. Sharks are watching.', minPlayers:3, needsSubject:false, phases:['intro','answer','vote','reveal'], timers:{intro:4,answer:60,vote:25,reveal:12}, maxLen:90 },
  herd:         { id:'herd', family:'herd', name:'Herd', emoji:'🐄', tagline:'Think like the group. Don\'t be the pink cow.', minPlayers:3, needsSubject:false, phases:['intro','answer','reveal'], timers:{intro:4,answer:25,reveal:12}, maxLen:30 },
  most_likely:  { id:'most_likely', family:'pick_player', name:'Most Likely', emoji:'👑', tagline:'Point at your friend. Everyone knows.', minPlayers:3, needsSubject:false, phases:['intro','vote','reveal'], timers:{intro:4,vote:20,reveal:12} },
  mind_reader:  { id:'mind_reader', family:'predict', name:'Mind Reader', emoji:'🔮', tagline:'Answer. Then guess how many agreed.', minPlayers:2, needsSubject:false, phases:['intro','answer','reveal'], timers:{intro:4,answer:20,reveal:12} },
  turing:       { id:'turing', family:'write_vote', name:'Turing', emoji:'🤖', tagline:'One of these answers is the AI. Find it.', minPlayers:3, needsSubject:false, p1:true, phases:['intro','answer','vote','reveal'], timers:{intro:4,answer:45,vote:25,reveal:12}, maxLen:90 },
  bluff:        { id:'bluff', family:'write_vote', name:'Bluff', emoji:'🃏', tagline:'Fake the answer. Find the truth.', minPlayers:3, needsSubject:false, p1:true, phases:['intro','answer','vote','reveal'], timers:{intro:4,answer:45,vote:25,reveal:12}, maxLen:60 },
};
export const PRESETS: Record<PresetId, { name: string; playlist: ModeId[]; pack: PackId; spice: Spice }> = {
  party_mix:    { name:'Party Mix',     playlist:['hot_seat','herd','most_likely','mind_reader','pitch_battle'], pack:'party', spice:1 },
  hacker_house: { name:'Hacker House',  playlist:['pitch_battle','hot_seat','mind_reader','most_likely','turing'], pack:'hacker_house', spice:1 },
  trip:         { name:'Trip / Resort', playlist:['hot_seat','herd','most_likely','bluff','mind_reader'], pack:'trip', spice:1 },
  campus:       { name:'Campus',        playlist:['herd','mind_reader','most_likely','hot_seat'], pack:'campus', spice:0 },
};
```

### 6.3 `src/lib/contracts/constants.ts` and `api.ts`

- `constants.ts`: every point value from Section 3, `MAX_PLAYERS = 12`, `ONLINE_WINDOW_MS = 15000`, `POLL_MS = 2000`, `ROOM_CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'`, `ROOM_CODE_LEN = 5`, `ROOM_TTL_DAYS = 7`, `FACT_PROMPTS = ['Your go-to 2am order?', 'Your toxic trait in one line?', 'The app you open most?']`.
- `api.ts`: zod schemas for every request body below, plus the `SubmitBody` union. Export `parseBody(schema, req)`.

### 6.4 API (S1 implements unless noted; auth = `Authorization: Bearer <supabase access_token>`)

| Method & path | Body | Returns | Notes |
|---|---|---|---|
| POST `/api/rooms` | `{settings, host:{nickname, avatar, facts?, isAdult:true}}` | `{code}` | Creates the room and adds the host as a player. |
| GET `/api/rooms/[code]/state` | – | `RoomState` | Personalized. Updates `last_seen`, throttled to once per 5s. Never leaks `truth`, `ballot_private`, or others' submissions before reveal. |
| POST `/api/rooms/[code]/join` | `{nickname, avatar, facts?, isAdult:true}` | `{ok}` | Rejects with `NOT_ADULT` if isAdult isn't true. Max 12. Rejoin is idempotent. |
| POST `/api/rooms/[code]/settings` | `{settings}` | `{ok}` | Host only, lobby only. |
| POST `/api/rooms/[code]/pack` | `{vibe}` | `{count}` | Host only. Calls `ai.generatePack` (8s timeout) and stores it in `rooms.generated`. |
| POST `/api/rooms/[code]/bot` | `{}` | `{ok}` | Host only, lobby. Adds a "Chai Bot" with a random avatar. |
| POST `/api/rooms/[code]/start` | `{}` | `{ok}` | Host only. Builds the plan via `ai.pickQuestions` and creates round 0 in intro. |
| POST `/api/rooms/[code]/submit` | `SubmitBody` | `{ok}` | Validates phase, family, length, own-vote and self-vote. Fast moderation applies to text. Computes `commit_hash`. Auto-advances when everyone required is in. |
| POST `/api/rooms/[code]/advance` | `{roundId, fromPhase, force?}` | `{ok, advanced}` | Idempotent: `UPDATE rounds SET phase=… WHERE id=$1 AND phase=$2` and check the row count. Without `force`, requires all submitted or `now >= phase_ends_at - 500ms`. `force` is host only (skip reveal). |
| POST `/api/rooms/[code]/kick` | `{userId}` | `{ok}` | Host only. |
| POST `/api/rooms/[code]/rematch` | `{}` | `{code}` | New room with the same settings. Players follow via the `rematchCode` field (add `rematchCode?: string` to `room` in state). |
| POST `/api/report` (S5) | `{roomCode, roundId, ballotId, reason}` | `{ok}` | |
| DELETE `/api/me` (S5) | – | `{ok}` | Deletes the profile plus all `room_players` and `submissions` rows for the user. |
| GET `/api/og/join?code=` (S3) | – | PNG | Join card. |
| GET `/api/og/result?code=&player=` (S3) | – | PNG | Result card. |
| GET `/api/verify/[roundId]` (S6, P1) | – | `{root, txHash, chainId, leaves}` | |

Every mutating route ends with `await bumpAndBroadcast(roomId, code)` from `src/lib/server/broadcast.ts`.

### 6.5 Service-module interfaces (Phase 0 writes stubs with working fallbacks)

`src/lib/ai/index.ts` (stub by lead, real implementation by S4):
```ts
export async function generatePack(i:{vibe:string; pack:PackId; spice:Spice; modes:ModeId[];
  players:{nickname:string; facts?:Record<string,string>}[]}): Promise<Question[]>;          // stub: []
export function pickQuestions(i:{settings:RoomSettings; players:PublicPlayer[]; generated?:Question[];
  count:number; rng?:()=>number}): { mode:ModeId; question:Question; subjectId?:string }[];   // stub: from a tiny inline list
export async function moderateBatch(texts:string[]): Promise<boolean[]>;                       // stub: all true
export function quickModerate(text:string): boolean;                                          // stub: true
export async function clusterAnswers(a:{userId:string; text:string}[]): Promise<{label:string; memberIds:string[]}[]>; // stub: lowercase-trim exact grouping
export async function injectAnswers(i:{question:Question; humanAnswers:string[]; count:number}): Promise<string[]>; // stub: ['idk honestly']
export async function hostLine(i:{mode:ModeId; question:string; reveal:RevealPayload; players:PublicPlayer[]}): Promise<string>; // stub: ''
export async function wrapLine(i:{final:FinalResults; players:PublicPlayer[]}): Promise<string>; // stub: ''
export async function botSubmit(i:{family:Family; phase:Phase; question:string; ballot?:BallotItem[];
  players:PublicPlayer[]; selfId:string}): Promise<SubmitBody extends infer T ? Omit<T & object,'roundId'> : never>; // stub: random valid
```
`src/lib/chain/index.ts` (stub by lead, real implementation by S6):
```ts
export function commitHash(i:{roundId:string; userId:string; kind:string; payload:unknown; salt:string}): string; // stub: sha256 hex
export function computeRoot(leaves:string[]): { root:string };                                                // stub: sha256 of joined
export async function anchorRoot(i:{roundId:string; roomId:string; roundIdx:number; root:string; leaves:string[]}): Promise<{txHash?:string}>; // stub: {}
```

### 6.6 Shared client pieces (Phase 0 writes)

- `src/lib/client/api.ts`: typed fetchers for every endpoint. They attach the bearer token from the session and throw `ApiError`.
- `src/lib/client/session.ts`: `ensureSession()`, which signs in anonymously if there's no session and returns `{userId, accessToken}`. S5 may extend it.
- `src/lib/realtime/useRoom.ts`: **interface plus mock implementation**. S5 replaces the internals, and the signature is frozen:
  ```ts
  export function useRoom(code: string): {
    state: RoomState | null; loading: boolean; error?: string;
    secondsLeft: number | null;           // skew-corrected countdown for current phase
    refresh: () => Promise<void>;
  }
  ```
  If the URL has `?mock=<fixtureKey>`, it returns that fixture from `src/lib/mock/fixtures.ts` with a fake ticking countdown.
- `src/lib/mock/fixtures.ts`: `RoomState` fixtures for **every MVP mode × every phase** plus `lobby_host`, `lobby_guest`, `ended`. That's at least 18 keys, e.g. `hot_seat_answer_subject`, `hot_seat_answer_writer`, `hot_seat_vote`, `hot_seat_reveal`, `herd_reveal_cow`, `most_likely_vote`, `mind_reader_reveal`, `pitch_battle_reveal`, `ended`. Use 6 players with Indian names and emoji avatars.
- `src/components/shared/`: `Avatar`, `PlayerChip`, `Countdown` (ring), `Logo`, all minimal.
- Theme (globals.css): dark background `#0B0B12`, surface `#16161F`, primary hot pink `#FF3D7F`, accent electric yellow `#FFD23F`, success `#3DFFB5`, and 6 player colours. Fonts: "Space Grotesk" for display, "Inter" for body (next/font/google). Tap targets ≥ 48px. Everything designed for 360×640 first.

---

## 7. Repo layout and ownership

```
campus-pulse/
  CLAUDE.md                         LEAD
  .claude/skills/                   LEAD (chain-wallet, contract-deploy, anchor-e2e; frozen)
  docs/MASTER_PLAN.md               LEAD
  status/S1.md ... S6.md            each session its own file
  supabase/migrations/0001_init.sql LEAD (frozen)
  contracts/                        S6 (Foundry project)
  scripts/                          S6 (simulate.ts, deploy-anchor.ts)
  tests/unit/engine/                S1
  tests/unit/ai/                    S4
  tests/integration/                S1
  tests/e2e/                        S6
  src/
    app/
      page.tsx                      S5 landing
      j/[code]/page.tsx             S5 join flow
      me/page.tsx                   S5 my data / delete
      (legal)/privacy, terms        S5
      g/[id]/page.tsx               S5 (P1 groups)
      play/[code]/page.tsx          S2 phone game
      screen/[code]/page.tsx        S3 big screen
      verify/[roundId]/page.tsx     S6 (P1)
      api/rooms/**                  S1
      api/report, api/me, api/groups  S5
      api/og/**                     S3
      api/verify/**                 S6
    components/
      ui/                           LEAD (shadcn, frozen)
      shared/                       LEAD (frozen after Phase 0)
      player/                       S2
      reveal/                       S3 (used by S2 and S3)
      screen/                       S3
    content/packs/*.json            S4
    lib/
      contracts/                    LEAD (frozen)
      supabase/, server/            LEAD (frozen)
      client/api.ts                 LEAD (frozen)
      client/session.ts             LEAD stub → S5
      realtime/                     LEAD stub → S5
      mock/                         LEAD (S2/S3 may ADD fixtures in mock/extra-*.ts)
      engine/                       S1
      ai/                           LEAD stub → S4
      chain/                        LEAD stub → S6
      analytics/                    S5
```

**CLAUDE.md rules (lead writes these in Phase 0):**
1. Only edit files you own (table above). Need a change elsewhere? Write `CONTRACT REQUEST:` or `NEEDS FROM Sx:` in your status file and keep going with mocks.
2. Never edit `package.json`, lockfile, migrations, `src/lib/contracts/**`, `src/components/ui/**`, `src/components/shared/**`. Dependencies are pre-installed. If one is missing, request it from the lead.
3. Commit every 15-20 minutes on your branch with prefix `[S{n}]`. Run `pnpm typecheck` before each commit.
4. Update `status/S{n}.md` at least every 15 minutes (format in Section 9).
5. Run your dev server on your own port (S1 3001 ... S6 3006).
6. TypeScript strict, no `any` in exported signatures, no new global state libraries (use React state + the `useRoom` hook).
7. Mobile first. Test at 360×640 in the browser device toolbar.
8. Never put secrets in client code. Service role and Anthropic keys are server-only.

---

## 8. The 3-hour timeline

| Clock | Who | What |
|---|---|---|
| **T+0:00 – 0:25** | LEAD | **Phase 0 (critical path, do it serially and carefully):**<br>1. `pnpm create next-app@latest . --ts --tailwind --app --src-dir --eslint --import-alias "@/*" --use-pnpm`<br>2. Install all deps (Section 4) plus dev deps (vitest, @playwright/test, tsx). Run `pnpm dlx shadcn@latest init` and add button, input, textarea, card, dialog, slider, switch, tabs, badge, progress, sonner, avatar.<br>3. Add scripts: `typecheck`, `test` (vitest), `e2e` (playwright), `simulate` (tsx scripts/simulate.ts).<br>4. Write `.env.example`. Copy the user's `.env.local`.<br>5. Write and apply migration 0001. Use `supabase db push` if linked, otherwise print the SQL and ask the user to paste it into the SQL editor (don't wait; continue in parallel).<br>6. Write everything in Section 6: contracts, supabase clients (`browser.ts`, `server.ts`, `admin.ts`), `server/auth.ts` (`requireUser(req)` verifies the bearer via `admin.auth.getUser`), `server/broadcast.ts` (`bumpAndBroadcast`: increment `rooms.version`, then REST broadcast event `v` on channel `room:CODE`), `server/http.ts` (`ok()`, `fail(code, status)`), ai/chain stubs, `client/api.ts`, `client/session.ts`, `useRoom` mock version, fixtures, shared components, theme.<br>7. Placeholder `page.tsx` for every route with an `// OWNER: Sx` comment.<br>8. CLAUDE.md, `status/` templates, vitest and playwright configs.<br>8b. **Chain skills (2 min, copy verbatim from Appendix A):** `.claude/skills/{chain-wallet,contract-deploy,anchor-e2e}/SKILL.md`, `scripts/chain/{new-wallet,faucet,set-env}.ts`, `contracts/` Foundry project (`foundry.toml`, `src/PulseAnchor.sol`, `script/Deploy.s.sol`, `test/PulseAnchor.t.sol`). Add deps `@coinbase/cdp-sdk dotenv` and run `forge install foundry-rs/forge-std --no-git` inside `contracts/`. These must land before the worktrees are created so every session loads the skills at startup.<br>9. `pnpm typecheck && pnpm build` pass. Commit "phase0: contracts frozen", tag `contracts-v1`, push. |
| **T+0:25** | LEAD | For n in 1..6: `git worktree add ../cp-S{n} -b s{n}` and copy `.env.local` into each. Spawn S1-S6 in the background with their briefs (Section 9). Tell each one its absolute worktree path and port. Each runs `pnpm install` first (fast with the pnpm store). |
| **T+0:25 – 1:45** | S1-S6 | Parallel build, 80 minutes. |
| T+0:55 | LEAD | **Checkpoint 1.** Read all status files. Expected:<br>• S1: create/join/start/submit/advance working for hot_seat + most_likely.<br>• S2: lobby, answer and vote screens on mocks.<br>• S3: screen lobby with QR plus 2 reveals.<br>• S4: packs ≥50% done, pickQuestions done.<br>• S5: real `useRoom` + join flow.<br>• S6: contract deployed (P1) and simulate.ts in progress.<br>Answer any CONTRACT REQUESTs. |
| T+1:05 | S6 | `pnpm simulate` available. Announce it in the status file. Everyone can now test against real bots. |
| T+1:25 | LEAD | **Checkpoint 2.** Every P0 item from each brief should be done or within 20 minutes. Apply cut list step 1 (Section 11) if not. |
| **T+1:45 – 2:10** | LEAD | **Merge round** in the order in Section 10. After each merge: `pnpm typecheck && pnpm test && pnpm build`, fix trivial breaks yourself, push main. Builders keep polishing in their own areas but stop adding features. |
| **T+2:10 – 2:35** | ALL | **Integration.** Builders run `git merge main` in their worktrees. LEAD runs the Section 12 checklist with simulate plus a Playwright 4-player game per mode, and the human tests on 3-5 real phones plus a laptop as the big screen. Assign each bug to the owning session ("S2: vote screen lets you tap own answer"). Owners fix and the lead merges every 10 minutes. Apply cut list step 2 if needed. |
| **T+2:35 – 2:50** | S5 + LEAD | **Deploy.** `vercel link`, set env vars (`vercel env add` or dashboard), `vercel --prod`. Set `NEXT_PUBLIC_APP_URL` to the prod URL. Smoke test the full game on prod with real phones over mobile data, not just Wi-Fi. |
| **T+2:50 – 3:00** | LEAD + human | Demo prep: rehearse the demo script, pre-create a "Hacker House" room, screen-record one full game as the backup video. |

---

## 9. Builder session briefs (spawn each verbatim)

**Prefix for every brief (lead fills in n, path and port):**
> You are builder session S{n} for Campus Pulse. Your worktree is `{ABS_PATH}/cp-S{n}` on branch `s{n}`. `cd` there first and work only there. Read `docs/MASTER_PLAN.md` (Sections 1-7 and your brief) and `CLAUDE.md`. Contracts in `src/lib/contracts` are frozen. Run `pnpm install`, use port 300{n}. Commit every 15-20 minutes with prefix `[S{n}]`. Update `status/S{n}.md` every 15 minutes using this format:
> ```
> # S{n} status
> updated: T+h:mm
> done:
> doing:
> next:
> blocked:
> CONTRACT REQUEST:
> NEEDS FROM Sx:
> ```
> Build P0 completely before touching P1. If blocked, keep working with mocks or stubs and note it. You have about 80 minutes until feature freeze at T+1:45.

### S1: Game engine + room API
**Mission:** the server-authoritative game. If S1 works, the game works.
**Owns:** `src/app/api/rooms/**`, `src/lib/engine/**`, `tests/unit/engine/**`, `tests/integration/**`.
**P0:**
1. `lib/engine/families/{writeVote,herd,pickPlayer,predict}.ts`: pure functions `validate(phase, body, ctx)`, `buildBallot(...)` (write_vote), and `score(round, submissions, players) → {deltas, reveal, statsUpdates}`. They implement Section 3 exactly. Pink cow logic lives in herd scoring plus the room-level holder update.
2. `lib/engine/modes.ts`: maps ModeId to family behaviour (seat bonus, pitch winner bonus, turing/bluff injection flags).
3. `lib/engine/repo.ts`: all DB reads and writes via the admin client (`getRoomByCode`, `getPlayers`, `getCurrentRound`, `insertSubmission`, `transitionPhase` (conditional update), `applyDeltas`, `setCow`, ...).
4. `lib/engine/transitions.ts`: `startGame`, `advance(round, fromPhase, {force})`, `nextRoundOrEnd`. Each transition does the following:
   - **intro→answer/vote:** set the timer. Run bots via `ai.botSubmit` and insert their submissions.
   - **answer→vote** (write_vote):
     - Load answers.
     - Turing: `ai.injectAnswers`. Bluff: add the truth.
     - Run `ai.moderateBatch` (4s timeout; on timeout use `quickModerate`).
     - Build a shuffled ballot plus `ballot_private`.
     - Bots vote.
   - **answer→reveal** (herd): `ai.clusterAnswers` (4s timeout, fallback normalized). Score.
   - **answer→reveal** (predict): score.
   - **vote→reveal:**
     - Score, apply deltas and stats.
     - Write `results`, then fill `hostLine` via `after()` with a second bump.
     - Commit root: compute all submissions' `commit_hash` → `chain.computeRoot` → store `commit_root`. If `settings.anchor` and `ANCHOR_ENABLED`, call `after(() => chain.anchorRoot(...))`, which writes `anchor_tx` and then bumps.
   - **reveal→next:** create the next round from `rooms.plan` or end the game. Ending computes `FinalResults` (awards per Section 3.10, cow rule), stores `rooms.final`, sets `ended`, and fills `wrapLine` via `after()`.
5. `lib/engine/state.ts`: `getRoomState(code, userId)` returns the personalized `RoomState`. It templates `{subject}` and `{random}` with nicknames, strips `truth` and `ballot_private`, computes `submittedIds` for the current phase, and computes `me` (`ownBallotId`, `isSubject`, `isSpectator`).
6. Every route in Section 6.4 that S1 owns, with zod validation, `requireUser`, host checks and error codes. Room codes come from nanoid's `customAlphabet`, retrying on collision.
7. Bots: `/bot` route. Bot ids are random uuids, nicknames are "Chai Bot", "Biscuit Bot" and so on, and `is_bot = true`.
8. Tests: vitest for every scoring rule in Section 3 (≥25 cases, including ties, the cow, self-vote rejection, and seat bonus). Plus `tests/integration/game.test.ts`: against the dev DB with the service key, a host + 3 bots play one round of each P0 mode through the route-handler functions, with no stuck phases.

**P1:** Turing and Bluff paths fully tested, rematch, kick, late joiner as spectator.
**Acceptance:** `pnpm test` is green. A full 8-round Party Mix game with 1 human + 3 bots completes through the API, using S6's simulate or your integration test.

### S2: Phone player app
**Mission:** the controller in everyone's hand. Every screen has one obvious action.
**Owns:** `src/app/play/[code]/page.tsx`, `src/components/player/**`, `src/lib/mock/extra-s2.ts` (optional extra fixtures).
**Inputs:** `useRoom(code)` (mock now, real after the S5 merge), `client/api.ts`, `MODES`, shared components. For reveals, render `<Reveal state={state} size="phone" />` from `@/components/reveal` (S3 owns it). Until merge, create a local placeholder in your own folder named `RevealPlaceholder.tsx`, and swap the import at integration.
**P0 screens** (all switch on `state.room.status`, `state.round.phase`, `MODES[mode].family`, `state.me`):
1. **Lobby:**
   - Player grid with avatars plus a joining animation, and a big room code.
   - Invite row: WhatsApp deeplink `https://wa.me/?text=…`, copy link, QR toggle.
   - Host panel:
     - Preset picker (4 cards).
     - Rounds (5/8/12) and spice (0/1/2; 2 shows "everyone's 18+, keep it fun not explicit").
     - "Describe your group" vibe box → "✨ AI, make our questions" (calls `/pack`, shows count).
     - "Add Chai Bot".
     - Start button, disabled below 3 players.
   - Guest view: "Waiting for {host} to start" plus emoji reactions.
2. **Intro:** a full-bleed card with mode emoji, name and tagline, and a 4s countdown. Fire `navigator.vibrate(30)` on entry.
3. **Answer** by family:
   - write_vote / herd: big textarea with a live char counter (maxLen), submit button, and the 'MODERATED' error toast "Too spicy, try again".
   - Hot Seat subject view: "You're in the seat 🔥 Everyone's writing about you…" with avatars ticking in.
   - predict: two huge YES/NO buttons, then a 0-100 slider "How many of the group said YES?", then submit.
4. **Vote:**
   - write_vote: ballot cards. Your own card (`me.ownBallotId`) is greyed out with "yours". Tap a card to vote, with a confirm animation.
   - pick_player: a grid of other players' avatars.
5. **Waiting:** after submitting, "✅ locked in", a submitted-avatars row (`submittedIds`), and the countdown ring.
6. **Reveal:** `<Reveal size="phone" />`, plus your own `+points` delta badge.
7. **Leaderboard between rounds** (shown at reveal end or as part of reveal): rank list with the cow icon. Host sees a "Next ▶" button (`/advance` force).
8. **Ended:**
   - Awards cards, swipeable.
   - Your rank, with an AI wrap line.
   - Share button: Web Share API with the OG result image URL, falling back to WhatsApp.
   - "Rematch" (host) / "Join rematch" (when `rematchCode` exists).
   - Report-answer long-press on ballot items (calls `/api/report` via `api.ts`).
9. **Timer:** when `secondsLeft` hits 0 and you are in the room, call `api.advance({roundId, fromPhase})` once. Debounce it and ignore errors.
10. **Polish:** motion transitions between phases, haptics on submit and vote, never-scroll layouts at 360×640, safe-area insets, a "reconnecting…" pill when `useRoom.error` is set.

**Acceptance:** every fixture key renders correctly via `/play/TEST?mock=<key>`. The full click path works in mock mode, and with real backend after merge.

### S3: Big screen + reveals + share cards
**Mission:** the stage. The reveal is the product's dopamine.
**Owns:** `src/app/screen/[code]/page.tsx`, `src/components/screen/**`, `src/components/reveal/**`, `src/app/api/og/**`, `src/lib/mock/extra-s3.ts`.
**P0:**
1. `components/reveal/index.tsx`: export `<Reveal state size="phone"|"screen" />`, which dispatches on `results.reveal.kind`. Sizes share logic and only scale. Each reveal uses staged animation (motion), about 6-8 seconds total:
   - **write_vote:**
     - Cards flip one by one.
     - Voter avatars fly onto each card, then the author is revealed.
     - Seat's Pick gets a crown stamp.
     - Turing: the AI card glitches into 🤖.
     - Bluff: the truth card glows.
     - Removed cards show 🚫.
   - **herd:** answers fall into cluster bins, and the majority bin pulses. If `cowTo` is set, a pink cow drops onto that player with a "moo" text bubble.
   - **pick_player:** a vote bar race, then the title badge stamps on the winner.
   - **predict:** a giant percentage counter rolls up to `yesPct`, a marker shows `avgGuess`, then the "Perception gap: you thought X, it's Y" line, then individual guesses as dots on a line.
   - Then `hostLine` typewriters in, if present.
   - canvas-confetti fires for big moments: the round winner, and the champion at the end.
2. **Screen page:**
   - Same `useRoom(code)`, but spectator mode. The screen does not join; the state route returns `me: null`, which is fine.
   - Layout for 1920×1080 and laptop:
     - Lobby: huge QR (qrcode.react) to `/j/CODE`, the code in giant type, and players popping in.
     - Intro: mode splash.
     - Answer/vote: the question in big type, an avatar row that lights up as people submit, and a countdown ring.
     - Reveal: `<Reveal size="screen" />`.
     - Leaderboard: animated reorder.
     - Ended: the awards ceremony, revealed one by one.
   - A persistent corner QR "Join: CODE" during play.
3. **Emoji reactions:** subscribe to Realtime broadcast event `react` on `room:CODE` and float the emojis up the screen. Export `sendReaction(code, emoji)` from `components/reveal/reactions.ts` so S2 can add a reaction bar. The client broadcasts directly, with no API call.
4. **OG images** with next/og `ImageResponse`:
   - `/api/og/join?code=`: "Join my Campus Pulse game, code ABCDE".
   - `/api/og/result?code=&player=`: champion or award card with avatar, title, score and a mini emoji-grid summary of the game (🔥🐄👑🔮🦈 per round). Read the state via the admin client and `getRoomState`. The import from S1's engine resolves after merge; until then use fixtures.

**P1:** sound effects (short, mutable), a "TV mode" toggle that hides the corner QR, and an ambient animated background in the lobby.
**Acceptance:** every reveal fixture plays smoothly at 60fps on a laptop. Phone reveals fit 360×640. OG routes return images for fixture data.

### S4: AI host, content packs, moderation
**Mission:** the questions are the content, and the content is the fun. Also: nobody gets hurt.
**Owns:** `src/lib/ai/**`, `src/content/packs/**`, `tests/unit/ai/**`.
**P0:**
1. **Seed packs** in `src/content/packs/{party,hacker_house,trip,campus}.json`, each an array of `Question`. Minimums across all packs: hot_seat 80, herd 80, most_likely 80 (60 at spice ≤1), mind_reader 60, pitch_battle 50, turing 30 (P1), bluff 30 (P1; only facts you are highly confident are true, with a short `truth`; skip anything uncertain). Use Indian, college, hostel, Bangalore, startup and trip flavour, Hinglish where natural. Tone examples:
   - hot_seat: "{subject} becomes hostel warden for a day. First rule?" / "What's {subject}'s villain origin story?" / "{subject} gets ₹10 lakh but must spend it in 24 hours. First purchase?" / "What would {subject} name their startup?" / "What is {subject} actually doing at 3am?"
   - herd: "Best 2am food?" / "Most overrated hill station?" / "Best excuse for missing an 8am?" / "One word every Bangalore auto driver says?" / "Snack you'd pack for a Goa trip?"
   - most_likely: "...become a unicorn founder" / "...reply 'ok' to a 10-line message" / "...miss the flight but still make the trip" / "...still be debugging at the after-party" / "...cry at the farewell"
   - mind_reader: "Have you ever pretended to be on a call to avoid someone?" / "Would you skip a placement drive for a hackathon final?" / "Have you used an AI to write a personal message?" / "Do you think AI will take your first job?"
   - pitch_battle: "Uber for ___, but on-chain" / "An AI agent that ___ while you sleep" / "Zomato, but only for ___" / "A startup that finally fixes hostel ___"
   - turing: "Describe your hostel room in 6 words" / "Worst gift you've ever received?"
2. `pickQuestions`:
   - Pure function with a seeded rng.
   - Rotates the playlist, skips `p1` modes when `process.env.P1_MODES !== 'true'`, and filters by `spice <= settings.spice` and pack (pack + `party` as fallback).
   - Mixes in `generated` questions first (up to 60%), with no repeats.
   - Hot Seat subjects rotate round-robin over non-bot players. Fill `{random}` with a random non-subject player.
3. `generatePack`:
   - Model `AI_MODEL_SMART`, 8s timeout, strict JSON output validated with zod. Invalid items are dropped.
   - Generates up to 30 questions across the room's modes using the vibe plus players' nicknames and facts.
   - Facts are used playfully and never to expose. Run every generated question through the moderation rules.
4. **Moderation:**
   - `quickModerate`: sync. Wordlist (English/Hindi/Hinglish slurs and sexual terms, kept in `lib/ai/wordlist.ts`), regex for phone numbers, emails and URLs, and a max-repeat-char check.
   - `moderateBatch`: `AI_MODEL_FAST`, one call for all texts, returns booleans per the Section 3.9 policy, 4s timeout falling back to `quickModerate`.
5. `clusterAnswers`: `AI_MODEL_FAST`, returns clusters with short labels, 4s timeout. The fallback normalizes (lowercase, strip punctuation and spaces, a simple synonym map such as maggi/maggie/maggi noodles) and groups exact matches.
6. `hostLine` and `wrapLine`: `AI_MODEL_FAST`, ≤ 140 characters, witty, roast the moment and never the identity, a light Hinglish sprinkle allowed. 3s timeout, falling back to 20 template lines chosen by reveal kind.
7. `injectAnswers` (P1 for Turing): imitate the group's style, including length, casing and slang, from `humanAnswers`.
8. `botSubmit`: plausible fast answers. Use templates or the fast model; bots must never block.
9. `AI_MOCK=true`: every function returns deterministic output with no network.
10. Prompts live in `lib/ai/prompts/*.ts`, each beginning with the safety rules block.

**Acceptance:** unit tests cover `pickQuestions` (spice filter, rotation, no repeats, subject rotation), `quickModerate` (bad strings blocked, normal strings pass), and cluster fallback. Every function returns within its timeout with AI on or off.

### S5: Platform: session, join, landing, realtime, analytics, deploy
**Mission:** zero-friction entry and a rock-solid sync loop.
**Owns:** `src/app/page.tsx`, `src/app/j/**`, `src/app/me/**`, `src/app/(legal)/**`, `src/app/g/**`, `src/app/api/report/**`, `src/app/api/me/**`, `src/app/api/groups/**`, `src/lib/client/session.ts`, `src/lib/realtime/**`, `src/lib/analytics/**`, `vercel.json` (if needed).
**P0:**
1. **Real `useRoom`** (keep the frozen signature and mock behaviour for `?mock=`):
   - `ensureSession()` → `GET /state`.
   - Subscribe to the Supabase Realtime channel `room:CODE` broadcast event `v`. When `payload.version > state.version`, refetch.
   - Poll every 2s while `document.visibilityState === 'visible'`, and refetch on `visibilitychange` and `online`.
   - Clock skew: `skew = Date.parse(serverNow) - Date.now()` measured at response time. `secondsLeft = ceil((phaseEndsAt - (now + skew)) / 1000)` with a 250ms ticker.
   - Never apply an older version.
   - Expose `error` after 2 failed fetches; S2 shows the reconnecting pill.
2. **Landing `/`:**
   - Hero ("Party games for your group. AI hosts. Phones are controllers."), "Start a game" and "Join with code" (5-char input with auto-uppercase), the 4 preset cards, and "Open big screen".
   - Start opens a sheet (nickname, avatar emoji grid of 24, 18+ checkbox), calls `POST /api/rooms`, then routes to `/play/CODE`.
   - Also a "Cast to big screen" link `/screen/CODE`.
3. **Join `/j/[code]`:**
   - Nickname (≤16), avatar grid, 18+ checkbox (required) with a link to the privacy page.
   - Optional "Make the AI funnier: answer 1-2 quick facts" using `FACT_PROMPTS`.
   - `POST /join`, then `/play/CODE`. Remember nickname and avatar in localStorage (wrapped in try/catch).
   - Error states: room not found, room full, game already ended.
4. **Privacy and terms pages** (short, plain): what's collected, private room content stays in the room, rooms expire in 7 days, 18+, no money or prizes, how to delete. `/me` has a "Delete my data" button → `DELETE /api/me`.
5. **`/api/report`, `/api/me`** routes (admin client).
6. **Analytics** (PostHog, no-op without a key): `room_created`, `player_joined` (with `ref` = utm or whatsapp), `game_started`, `round_completed` (mode), `game_completed` (rounds, players), `share_clicked`, `rematch_clicked`, `pack_generated`. Do not send answer text.
7. **Deploy owner:** `vercel link`, the env list, `NEXT_PUBLIC_APP_URL`, and a production build check. Write `docs/DEPLOY.md` with exact commands.

**P1:**
- Groups: `/g/[id]`, "Save this group" at game end (persists members), streaks updated on `game_completed`.
- Daily drop: an async room with 12h phase timers linked to `group_id`. Only if the engine supports long timers unchanged.
- `/admin/insights`: aggregates from `public_answers`, N ≥ 50, behind an env password.

**Acceptance:** two browsers plus a phone stay in sync with under 1s lag when broadcast works and under 2.5s when it doesn't (test by blocking websockets). Refresh mid-round restores the same state. Join from a QR scan takes under 15 seconds.

### S6: Chain anchoring + simulation + E2E QA
**Mission:** make it provably fair (P1) and make sure it never breaks on stage (P0).
**Owns:** `contracts/**`, `scripts/**`, `src/lib/chain/**`, `src/app/verify/**`, `src/app/api/verify/**`, `tests/e2e/**`.
**P0 (first, others depend on it):**
1. `scripts/simulate.ts` (deliver by T+1:05):
   - Usage: `pnpm simulate --base http://localhost:3001 --players 5 --preset party_mix [--code ABCDE] [--rooms 3]`.
   - Each fake player signs in anonymously with supabase-js and uses the real HTTP API: create or join, start (if host), then loop: read state, submit a random valid action for its family and phase, call advance when the timer passes.
   - Logs phase transitions with timings and exits non-zero on any stuck phase (no progress for 70s) or API 5xx.
   - With `--code`, it joins an existing room so a human on a phone plays with 4 bots.
2. `tests/e2e/game.spec.ts` (Playwright): 4 browser contexts (iPhone 13 viewport). The host creates a room, 3 join via `/j/CODE`, and they play a 5-round Party Mix by clicking the real UI, asserting each phase screen appears and the ended screen shows awards. Use `data-testid`s (coordinate the names in your status file; S2 adds them: `submit-answer`, `ballot-item`, `vote-player`, `yes-btn`, `no-btn`, `guess-slider`, `start-game`, `next-round`).
3. A load sanity run: `pnpm simulate --rooms 5 --players 8` against the dev server with no errors.

**Chain bootstrap (do this FIRST, T+0:25 to about T+0:40, it's mostly waiting on blocks):**
0. Run the skills in order: `/chain-wallet` (generate relayer key if missing, auto-fund from the CDP faucet to ≥0.0005 ETH), then `/contract-deploy` (forge test, deploy to Base Sepolia, verify if a key exists, write `ANCHOR_CONTRACT_ADDRESS` to `.env.local`, smoke-test one `anchor()` call). Post the contract address and relayer address (never the key) in your status file. The lead copies the env lines into the other worktrees and Vercel.

**P1 (anchoring):**
4. The contract already exists from Phase 0 (`contracts/src/PulseAnchor.sol`, Appendix A). Only change it if a test fails, and if you change it, rerun `/contract-deploy`.
5. `lib/chain`:
   - `commitHash`: `keccak256(abi.encode(roundId, userId, kind, keccak256(canonicalJSON(payload)), salt))` via viem. Canonical JSON uses sorted keys.
   - `computeRoot`: `@openzeppelin/merkle-tree` `StandardMerkleTree.of(leaves.map(l => [l]), ['bytes32'])`.
   - `anchorRoot`: viem wallet client with `RELAYER_PRIVATE_KEY`, 1 retry, writes `anchor_tx` plus the leaves into `anchors`. Calls `bumpAndBroadcast` after the write. Never throws to the caller.
6. `/verify/[roundId]`:
   - Shows the round question, mode, commit root, number of commitments, chain and tx link (`NEXT_PUBLIC_CHAIN_EXPLORER`), and a "✅ Anchored at block time X" status.
   - After reveal it lists the revealed submissions with salts and recomputes the root in the browser, showing a ✅ if it matches. Explainer: "Every vote was locked with a cryptographic commitment the moment voting closed. Nobody, including us, can change the votes after the fact."
   - S3 or S2 links to it from the reveal with a "🔒 verified" chip. Coordinate via status: S2 renders a chip linking to `/verify/{roundId}` when `round.commitRoot` exists.
7. `/api/verify/[roundId]` returns root, tx, chainId, and leaves only after reveal.

**Acceptance:** simulate passes on 3 presets. The E2E test passes locally. `/anchor-e2e` passes: with anchoring on, a tx appears on Base Sepolia within about 10s of a reveal, and the verify page shows ✅.

---

## 10. Merge protocol (lead, T+1:45 – 2:10)

1. Ask all sessions to commit and write `FREEZE READY` in their status files.
2. Merge into main in this order, running `pnpm typecheck && pnpm test && pnpm build` after each step:
   1. **S4** (ai): only replaces stubs. Lowest risk.
   2. **S1** (engine/API): the game now works end to end with bots.
   3. **S6** (chain/scripts/e2e): run `pnpm simulate` right away. It must pass before continuing.
   4. **S5** (realtime/join/landing): the real `useRoom` lands.
   5. **S3** (reveal/screen/og).
   6. **S2** (player app): swap `RevealPlaceholder` for `@/components/reveal` (the one allowed cross-edit, done by the lead).
3. Conflicts should only appear in files the lead owns. Resolve them yourself and never ask builders to edit others' files.
4. Push main. Tell every builder: "run `git merge main`, then fix only bugs assigned to you."

---

## 11. Cut list (apply in order, never cut P0 core)

**Never cut:**
- Join by QR/code
- Lobby with presets
- Hot Seat, Herd, Most Likely, Mind Reader, Pitch Battle
- Timers and auto-advance
- Reveal animations, leaderboard, awards
- Big screen
- Moderation
- 18+ gate, privacy page
- Deploy

**Step 1 (T+1:25 if any P0 is at risk):** drop Turing and Bluff (`P1_MODES=false`), daily drop, groups/streaks, `/admin/insights`, sound effects.

**Chain fallback (any time):** if the CDP faucet fails twice, `/chain-wallet` prints the relayer address for a manual faucet (Alchemy, QuickNode or Coinbase web faucet). If Base Sepolia RPC is down, set `BASE_RPC_URL` to another public Base Sepolia RPC. For offline dev only, run `anvil` and deploy with `--rpc-url http://127.0.0.1:8545`.

**Step 2 (T+2:10 if integration is shaky):**
- Set `ANCHOR_ENABLED=false` and hide the verify chip.
- Drop AI pack generation and use seed packs only (the button shows "coming soon").
- Replace OG result images with text share.
- Drop emoji reactions.

**Step 3 (emergency):** set `AI_MOCK=true` for hostLine only. Templates are fine on stage.

---

## 12. Integration checklist and demo

**Checklist (all must pass on the prod URL):**
- [ ] Laptop opens `/screen/CODE`. Three phones join by scanning the QR, each in under 15 seconds.
- [ ] Host adds 1 Chai Bot, picks Party Mix with 8 rounds, and starts.
- [ ] Every P0 mode plays a full round. Phones locked mid-round still auto-advance (other clients and the timer drive it).
- [ ] A phone refreshed mid-vote shows the same vote screen with its submitted state intact.
- [ ] Own answer can't be voted. Self-vote is blocked in Most Likely.
- [ ] A test slur and a phone number are blocked: "Too spicy" on submit, or removed on the ballot.
- [ ] Pink cow appears and passes correctly. The cow holder can't be champion.
- [ ] The big screen reveal lags phones by under 1.5s.
- [ ] Ended screen shows awards and the wrap line. Share opens WhatsApp with the image link. Rematch works.
- [ ] `pnpm simulate --rooms 3 --players 6` against prod passes.
- [ ] (P1) Verify page shows the anchored root and a ✅ recompute.
- [ ] Privacy page and delete-my-data work.

**2-minute hacker house demo script:**
1. (10s) "Every group trip, hackathon and hostel night ends up on someone's phone playing random party games. We built the one with an AI host that knows your group."
2. (20s) Big screen QR. Judges scan and join in about 10 seconds with no install. Type the vibe "AI x crypto hacker house in Bangalore" and tap "AI, make our questions".
3. (60s) Play Hot Seat with a judge in the seat, then Pitch Battle with an on-chain prompt, then Mind Reader on "Will AI take your first job?" with the perception-gap reveal.
4. (15s) Tap the 🔒 chip: "Every vote is cryptographically committed and anchored on Base. Nobody, not even us, can rig the roast. Users never see a wallet."
5. (15s) Traction slide (from Section 13). The ask.

---

## 13. After the build: first 48 hours of users (for the human)

- **Day 1 evening** (hostel dinner, 7-11pm):
  - Run 5 live games in different hostel wings with the big screen on a laptop.
  - Every game ends with the share card, and every rematch is a new room.
  - Seed through 8-10 "node" people (wing WhatsApp admins, club leads).
  - Target: 30 rooms, 150 unique players.
- **Day 2:** run it at the hacker house as the evening activity, plus 2 friend groups on trips or weekend plans who agreed in advance.
- **Metrics to show VCs** (from PostHog):
  - Rooms created.
  - Players per room.
  - Rounds per game (completion rate).
  - **% of games that rematch.**
  - **Invites per game:** new players arriving via share or QR who weren't in the first room.
  - Day-2 return of hosts.
- **What not to do:** no cash prizes, no paid ads, no token. Organic share and rematch rate are the story.

---

## Appendix A: Chain skills and scripts (LEAD writes these verbatim in Phase 0, step 8b)

Three Claude Code skills turn the chain work into one-command steps that any session can run: `/chain-wallet`, `/contract-deploy`, `/anchor-e2e`. Funding uses the Coinbase CDP faucet API (0.0001 ETH per claim on Base Sepolia; the script loops claims until the target balance is reached), so no captcha or manual faucet is needed.

**Lead's job after S6 posts the contract address (about T+0:45):** run `pnpm tsx scripts/chain/set-env.ts ANCHOR_CONTRACT_ADDRESS <addr>` and the same for `RELAYER_PRIVATE_KEY` and `ANCHOR_ENABLED=true`, inside each `../cp-S*` worktree and on main. Then add all three to Vercel with `printf %s "$VALUE" | vercel env add NAME production`. Never echo the private key into chat, logs or status files.

### A.1 `.claude/skills/chain-wallet/SKILL.md`

```markdown
---
name: chain-wallet
description: Create or load the testnet relayer wallet and auto-fund it with Base Sepolia ETH through the Coinbase CDP faucet API. Use before deploying a contract or anchoring, or whenever a chain transaction fails with insufficient funds.
---

# chain-wallet

Testnet only. Never print, log, commit or paste RELAYER_PRIVATE_KEY anywhere. Only addresses and tx hashes may appear in output or status files.

1. Confirm `.env.local` is listed in `.gitignore`. Add it if missing.
2. Run `pnpm tsx scripts/chain/new-wallet.ts`. It creates RELAYER_PRIVATE_KEY in `.env.local` if missing and prints `{created, address}`.
3. Check that CDP_API_KEY_ID, CDP_API_KEY_SECRET and CDP_WALLET_SECRET are set in `.env.local` (check presence only, never print values). If any is missing, skip to step 5.
4. Run `pnpm tsx scripts/chain/faucet.ts --min 0.0005 --max-claims 10`.
   - Output `FUNDED` (exit 0): done.
   - Exit 2 (`FUND_MANUALLY <address>`): go to step 5.
5. Manual fallback: tell the user "Send Base Sepolia ETH to <address>" with faucet options (Coinbase CDP web faucet, Alchemy, QuickNode). Then poll `cast balance <address> --rpc-url "$BASE_RPC_URL" --ether` every 20s for up to 5 minutes until it is at least 0.0003.
6. Report the address, the balance and `https://sepolia.basescan.org/address/<address>`.
```

### A.2 `.claude/skills/contract-deploy/SKILL.md`

```markdown
---
name: contract-deploy
description: Build, test, deploy and optionally verify the PulseAnchor contract on Base Sepolia with Foundry, write the address into .env.local, and smoke-test one anchor() call. Use after chain-wallet has funded the relayer, or after any change to contracts/.
---

# contract-deploy

Testnet only (Base Sepolia, chain id 84532). Refuse any mainnet deploy unless the user explicitly asks for it in this conversation.

1. If `cast balance` for the relayer address is below 0.0002 ETH, run the chain-wallet skill first.
2. Load env for Foundry (it does not read .env.local on its own):
   `cd contracts && set -a && source ../.env.local && set +a && export ETHERSCAN_API_KEY="${ETHERSCAN_API_KEY:-none}"`
3. `forge build && forge test -vv`. All tests must pass before deploying.
4. Deploy:
   - With an Etherscan key: `forge script script/Deploy.s.sol:Deploy --rpc-url base_sepolia --broadcast --verify`
   - Without one (ETHERSCAN_API_KEY=none): the same command without `--verify`.
   - If only verification fails, do NOT redeploy. Note it and move on; verification is cosmetic.
5. Read the address:
   `ADDR=$(node -e "const r=require('./broadcast/Deploy.s.sol/84532/run-latest.json');console.log(r.transactions.filter(t=>t.transactionType==='CREATE').pop().contractAddress)")`
6. `cd .. && pnpm tsx scripts/chain/set-env.ts ANCHOR_CONTRACT_ADDRESS "$ADDR"`
7. Smoke test (the key comes from the env and is never echoed):
   `TX=$(cast send "$ADDR" "anchor(bytes32,bytes32,uint32,bytes32,uint16)" $(cast keccak smoke-round) $(cast keccak smoke-room) 0 $(cast keccak smoke-root) 1 --private-key "$RELAYER_PRIVATE_KEY" --rpc-url "$BASE_RPC_URL" --json | node -e "process.stdin.on('data',d=>console.log(JSON.parse(d).transactionHash))")`
   then `cast receipt "$TX" status --rpc-url "$BASE_RPC_URL"` must print 1 (or `success`).
8. Write to your status file: the contract address, the Basescan link `https://sepolia.basescan.org/address/<ADDR>`, the smoke tx link, and verified yes/no. Ask the lead to propagate ANCHOR_CONTRACT_ADDRESS and ANCHOR_ENABLED=true (Appendix A intro).
```

### A.3 `.claude/skills/anchor-e2e/SKILL.md`

```markdown
---
name: anchor-e2e
description: Prove end-to-end that completed game rounds are anchored on Base Sepolia and verifiable on the /verify page. Use after contract-deploy, after merging lib/chain, and before the demo.
---

# anchor-e2e

1. Confirm `.env.local` has ANCHOR_ENABLED=true and ANCHOR_CONTRACT_ADDRESS set, and the dev server (or prod URL) is running.
2. Run `pnpm simulate --base <url> --players 4 --preset party_mix --rooms 1`. Rooms created by simulate set `settings.anchor = true` whenever ANCHOR_ENABLED=true. Note the round ids from its log.
3. Check events on chain:
   `FROM=$(( $(cast block-number --rpc-url "$BASE_RPC_URL") - 1000 )); cast logs --address "$ANCHOR_CONTRACT_ADDRESS" --from-block $FROM --rpc-url "$BASE_RPC_URL"`
   Expect at least one `Anchored` log per completed round.
4. For one round id: `curl -s <url>/api/verify/<roundId>` must return a root and txHash. Open `<url>/verify/<roundId>` and confirm it shows ✅ for both "anchored" and "recomputed root matches".
5. If anything fails, check in order: relayer balance (run chain-wallet), server logs for anchorRoot errors, the contract address in env, and the uuid-to-bytes32 conversion in lib/chain.
6. Report pass/fail with the tx links.
```

### A.4 `scripts/chain/set-env.ts`

```ts
import fs from 'node:fs';

export function upsertEnv(key: string, value: string, file = '.env.local') {
  const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : [];
  const i = lines.findIndex((l) => l.startsWith(`${key}=`));
  const line = `${key}=${value}`;
  if (i >= 0) lines[i] = line; else lines.push(line);
  fs.writeFileSync(file, lines.join('\n').replace(/\n*$/, '\n'));
}

if (process.argv[1]?.endsWith('set-env.ts') && process.argv[2]) {
  upsertEnv(process.argv[2], process.argv[3] ?? '');
  console.log(`set ${process.argv[2]}`);
}
```

### A.5 `scripts/chain/new-wallet.ts`

```ts
import { config } from 'dotenv';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { upsertEnv } from './set-env';

config({ path: '.env.local' });

const existing = process.env.RELAYER_PRIVATE_KEY as `0x${string}` | undefined;
if (existing) {
  console.log(JSON.stringify({ created: false, address: privateKeyToAccount(existing).address }));
} else {
  const pk = generatePrivateKey();
  upsertEnv('RELAYER_PRIVATE_KEY', pk);
  console.log(JSON.stringify({ created: true, address: privateKeyToAccount(pk).address }));
}
```

### A.6 `scripts/chain/faucet.ts`

```ts
import { config } from 'dotenv';
import { CdpClient } from '@coinbase/cdp-sdk';
import { createPublicClient, formatEther, http, parseEther } from 'viem';
import { baseSepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';

config({ path: '.env.local' });

const arg = (n: string) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const address = (arg('--address') ??
    privateKeyToAccount(process.env.RELAYER_PRIVATE_KEY as `0x${string}`).address) as `0x${string}`;
  const min = parseEther(arg('--min') ?? '0.0005');
  const maxClaims = Number(arg('--max-claims') ?? '10');
  const pub = createPublicClient({ chain: baseSepolia, transport: http(process.env.BASE_RPC_URL) });
  const cdp = new CdpClient(); // reads CDP_API_KEY_ID, CDP_API_KEY_SECRET, CDP_WALLET_SECRET

  let bal = await pub.getBalance({ address });
  console.log(`address ${address} balance ${formatEther(bal)} ETH target ${formatEther(min)}`);

  for (let i = 0; i < maxClaims && bal < min; i++) {
    try {
      const { transactionHash } = await cdp.evm.requestFaucet({ address, network: 'base-sepolia', token: 'eth' });
      await pub.waitForTransactionReceipt({ hash: transactionHash as `0x${string}` });
      bal = await pub.getBalance({ address });
      console.log(`claim ${i + 1}: ${transactionHash} -> ${formatEther(bal)} ETH`);
    } catch (e) {
      console.error(`claim ${i + 1} failed: ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  if (bal < min) {
    console.error(`FUND_MANUALLY ${address}`);
    process.exit(2);
  }
  console.log('FUNDED');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
```

### A.7 `contracts/` Foundry project

`contracts/foundry.toml`
```toml
[profile.default]
src = "src"
out = "out"
libs = ["lib"]
solc_version = "0.8.24"

[rpc_endpoints]
base_sepolia = "${BASE_RPC_URL}"

[etherscan]
base_sepolia = { key = "${ETHERSCAN_API_KEY}", chain = 84532 }
```

`contracts/src/PulseAnchor.sol`
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

/// Records Merkle roots of each game round's vote/answer commitments. No tokens, no value transfer.
contract PulseAnchor {
    address public owner;
    address public relayer;

    event Anchored(bytes32 indexed roundId, bytes32 indexed roomId, uint32 roundIdx, bytes32 root, uint16 leaves);
    event RelayerSet(address relayer);

    error NotOwner();
    error NotRelayer();

    constructor(address _relayer) {
        owner = msg.sender;
        relayer = _relayer;
        emit RelayerSet(_relayer);
    }

    function setRelayer(address r) external {
        if (msg.sender != owner) revert NotOwner();
        relayer = r;
        emit RelayerSet(r);
    }

    function anchor(bytes32 roundId, bytes32 roomId, uint32 roundIdx, bytes32 root, uint16 leaves) external {
        if (msg.sender != relayer) revert NotRelayer();
        emit Anchored(roundId, roomId, roundIdx, root, leaves);
    }
}
```

`contracts/script/Deploy.s.sol`
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Script, console2} from "forge-std/Script.sol";
import {PulseAnchor} from "../src/PulseAnchor.sol";

contract Deploy is Script {
    function run() external returns (PulseAnchor a) {
        uint256 pk = vm.envUint("RELAYER_PRIVATE_KEY");
        vm.startBroadcast(pk);
        a = new PulseAnchor(vm.addr(pk));
        vm.stopBroadcast();
        console2.log("PulseAnchor", address(a));
    }
}
```

`contracts/test/PulseAnchor.t.sol`
```solidity
// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;

import {Test} from "forge-std/Test.sol";
import {PulseAnchor} from "../src/PulseAnchor.sol";

contract PulseAnchorTest is Test {
    PulseAnchor a;
    address relayer = address(0xBEEF);

    function setUp() public {
        a = new PulseAnchor(relayer);
    }

    function testAnchorEmits() public {
        vm.expectEmit(true, true, false, true);
        emit PulseAnchor.Anchored(bytes32("r"), bytes32("m"), 1, bytes32("root"), 4);
        vm.prank(relayer);
        a.anchor(bytes32("r"), bytes32("m"), 1, bytes32("root"), 4);
    }

    function testOnlyRelayer() public {
        vm.expectRevert(PulseAnchor.NotRelayer.selector);
        a.anchor(bytes32(0), bytes32(0), 0, bytes32(0), 0);
    }

    function testSetRelayerOnlyOwner() public {
        vm.prank(address(1));
        vm.expectRevert(PulseAnchor.NotOwner.selector);
        a.setRelayer(address(2));
    }
}
```

**Note for S6 (`lib/chain`):** convert uuids to bytes32 with `pad(('0x' + uuid.replace(/-/g, '')) as Hex, { size: 32 })` from viem, and use the same conversion on the verify page. Each anchor costs roughly 30-50k gas; 0.0005 ETH on Base Sepolia covers hundreds of rounds.