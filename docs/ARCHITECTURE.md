# Architecture

Campus Pulse is a single Next.js 15 app on Vercel. Postgres (on Supabase) holds the room state, and Supabase Realtime tells clients when to refetch. The phones and the big screen are thin clients over one server-authoritative game engine.

```mermaid
sequenceDiagram
    participant Phone as 📱 Phone
    participant API as Next.js route handler
    participant DB as Postgres
    participant RT as Realtime (room:CODE)
    participant Screen as 📺 Big screen

    Phone->>API: POST /api/rooms/CODE/submit (bearer token)
    API->>DB: validate phase, insert submission (one transaction)
    API->>DB: bump_and_broadcast(room) → rooms.version + 1
    DB-->>RT: send {version} on room:CODE
    RT-->>Phone: v
    RT-->>Screen: v
    Phone->>API: GET /api/rooms/CODE/state
    Screen->>API: GET /api/rooms/CODE/state
    API-->>Phone: personalised state (your ballot, your role)
    API-->>Screen: spectator state (no private data)
```

## Principles

| Decision | Why |
|---|---|
| **The server is authoritative** | Clients never compute scores or read submissions. Cheating means breaking the server, not the client. |
| **Version ping, then refetch** | Realtime carries only a version number. Every client refetches its own personalised state, so private data (your ballot id, whether you're in the seat) never travels on a shared channel. Clients also poll every 2 s while visible. |
| **Timers are timestamps** | `phase_ends_at` lives in the database. Clients render the countdown using a clock-skew correction from `serverNow`. When it hits zero, any client calls `/advance`, and a conditional `UPDATE … WHERE phase = $2` lets exactly one of them win. A stale phase is also advanced lazily on read, so a room can't get stuck. |
| **No client database access** | Row-level security is on for every table with zero policies. Server code connects with `pg` through the Supabase pooler. The browser uses Supabase only for anonymous auth and the broadcast subscription. |
| **The AI never blocks** | Every AI call has a hard timeout (4 s in game, 3 s for host lines, 8 s for lobby pack generation) and a deterministic fallback. With no API key the game runs fully offline. |

## Game engine (`src/lib/engine/`)

Seven modes are built on four families. Each family defines its phases, submission validation, ballot building and scoring.

| Family | Phases | Modes |
|---|---|---|
| `write_vote` | intro → answer → vote → reveal | Hot Seat, Pitch Battle, Turing, Bluff |
| `herd` | intro → answer → reveal | Herd |
| `pick_player` | intro → vote → reveal | Most Likely |
| `predict` | intro → answer → reveal | Mind Reader |

- **`transitions.ts`**: advance rules (everyone required has submitted, or time is up), scoring on reveal, the cow rule, and game end.
- **`rooms.ts`**: create, join (idempotent rejoin, late joiners spectate one round), settings, kicks, rematch.
- **`state.ts`**: builds each viewer's personalised `RoomState`.
- **`awards.ts`**: Group Wrapped awards at the end of a game.

Scoring constants live in `src/lib/contracts/constants.ts`. The exact rules per mode are in [MASTER_PLAN.md §3](MASTER_PLAN.md#3-exact-rules-and-scoring-s1-implements-s1-tests).

## AI layer (`src/lib/ai/`)

| Job | Fallback when AI is off or slow |
|---|---|
| Host one-liners on reveals | Templates per mode and outcome |
| Moderation of every free-text answer | Local word-list check (English, Hindi, Hinglish) |
| Herd answer clustering | Normalised exact match plus a synonym map |
| Turing answers and bot players | Canned answers |
| Custom question pack from a host's "vibe" | The seed packs |

The provider is Anthropic when `ANTHROPIC_API_KEY` is set, and OpenAI when only `OPENAI_API_KEY` is set. With neither key, or with `AI_MOCK=true`, the game runs offline.

Questions come from `src/content/packs/*.json` (validated at load time) and, optionally, an AI-generated pack. `pick.ts` plans every round of a game up front, without repeats.

## On-chain anchoring (`src/lib/chain/`, `contracts/`)

When a round reveals, the server builds a Merkle tree over that round's submissions using OpenZeppelin's `StandardMerkleTree` and stores the leaves. In the background (`after()`), a relayer wallet calls `PulseAnchor.anchor(roundId, root)` on Base Sepolia.

`/verify/[roundId]` recomputes the root from the stored leaves and checks it against the chain, so anyone can confirm that no answer or vote changed after the round. This is off unless `ANCHOR_ENABLED=true`. Players never see a wallet, gas or a token.

## Data model (`supabase/migrations/0001_init.sql`)

| Table | Holds |
|---|---|
| `profiles` | Nickname and avatar per anonymous user, the 18+ flag, and the research opt-in |
| `rooms` | Code, host, settings, status, round plan, `version`, final results |
| `room_players` | Membership, score, the cow, `last_seen`, kicked flag |
| `rounds` | Mode, question, phase, `phase_ends_at`, ballot, results, commit root and anchor tx |
| `submissions` | Answers, votes and predictions with a salted commit hash and a moderation flag (server-only) |
| `reports` | Player reports on ballot entries |
| `anchors` | Merkle root, leaves and transaction hash per round |
| `public_answers` | Opt-in anonymous answers for aggregate insights. There is no user id. (Not written yet) |
| `groups`, `group_members`, `streaks` | Reserved for persistent friend groups (roadmap) |

## Safety

- Answers are moderated before they reach a ballot. A flagged entry shows as "🚫 cooked too hard, removed" and scores 0.
- Players can report any entry, and hosts can kick a player, who can't rejoin that room.
- The join API enforces an 18+ gate.
- Prompts and content packs never target caste, religion, ethnicity, region, body, sexuality, gender identity, disability or family.
