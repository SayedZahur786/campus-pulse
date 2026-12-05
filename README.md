<div align="center">

<img src="docs/assets/banner.svg" alt="Campus Pulse: AI-hosted party games, phones are the controllers" width="100%">

<br>

**Party games for a room full of friends, hosted by an AI that actually knows the group.**<br>
Scan a code, type your name, and you're playing in 10 seconds. No app. No signup. One big screen, every phone a controller.

<br>

[**▶ Play it live**](https://campus-pulse-xi-two.vercel.app) · [How it works](#-how-a-round-works) · [Game modes](#-seven-game-modes) · [What we measure](#-what-we-measure) · [Run it locally](#%EF%B8%8F-run-it-locally)

<br>

![Next.js 15](https://img.shields.io/badge/Next.js-15-000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Realtime-3ecf8e?logo=supabase&logoColor=white)
![Base Sepolia](https://img.shields.io/badge/Base-Sepolia-0052ff?logo=coinbase&logoColor=white)
![Tests](https://img.shields.io/badge/tests-238-3dffb5)
![License: MIT](https://img.shields.io/badge/license-MIT-ffd23f)

<br>

<img src="docs/assets/demo.gif" alt="Campus Pulse demo: joining by QR, Hot Seat, Pitch Battle, Most Likely and Mind Reader rounds, and the big-screen reveal" width="88%">

</div>

<br>

## 🎯 The problem

Put ten friends in one room (a hostel wing at 1 AM, a hacker house after demos, a resort on day three of a trip) and everyone ends up on their own phone. The group is together, but nobody is doing anything *together*.

The tools that exist don't fit that room:

- **Party game apps want a setup ritual.** A console or PC, a purchase, an install, accounts. By the time it works, the moment has passed.
- **The content isn't about you.** Generic trivia and Western-written prompts don't land in an Indian hostel. The best jokes in any group are inside jokes, and no question pack knows them.
- **One person drives, everyone else waits.** Turn-based games lose the room the second it isn't your turn.
- **Phones are the distraction.** They are also the one device every single person already has in hand.

## 💡 The idea

**Turn the phones into controllers and put the game on one shared screen.** An AI host runs the show, writes questions about *this* group, keeps every round moving, and roasts the moment (never the person).

| | |
|---|---|
| ⚡ **10-second join** | Scan the QR on the big screen or open a link. Type a nickname. You're in. Anonymous sign-in under the hood, no email, no phone number. |
| 🫵 **It's about us** | Hot Seat and Most Likely use your friends' names and the optional fun facts people share when they join. Content packs are written in the way Indian friend groups actually talk. |
| 🙌 **Everyone plays every round** | Every phone answers or votes at the same time. No waiting for your turn. |
| 🎬 **The reveal is the show** | Votes animate on the big screen, authors get unmasked, the AI host drops a one-liner, points fly. |
| 🛡️ **Safe by default** | Every free-text answer is moderated before it reaches a ballot or a screen. Report button, host kick, 18+ gate, hard rules against identity-based jokes. |
| 🔗 **Provably fair** | Each round's answers can be hash-anchored on Base Sepolia, so nobody (including us) can quietly edit a vote after the fact. Players never see a wallet or gas. |

## 🔁 How a round works

```mermaid
flowchart LR
    A["🎤 Question drops<br/>curated pack or AI-written<br/>for this group"] --> B["📱 Everyone answers<br/>on their phone"]
    B --> C["🗳️ Everyone votes<br/>(in voting modes)"]
    C --> D["📺 Theatrical reveal<br/>votes, authors, AI host line"]
    D --> E["🏆 Leaderboard"]
    E -->|next round| A
    E -->|after the last round| F["🎁 Group Wrapped<br/>awards, share card, rematch"]
```

A round takes 30 to 100 seconds. A default game is 8 rounds (under 10 minutes); hosts can pick 5, 8, 12 or 20.

<table>
<tr>
<td width="58%"><img src="docs/assets/screens/big-screen-lobby.png" alt="Big screen lobby with QR code and room code"></td>
<td><b>The big screen</b> is any laptop, TV or projector at <code>/screen/CODE</code>. It shows the QR to join, the question, the live countdown and the reveal.<br><br><b>The phones</b> at <code>/play/CODE</code> are the controllers: answer, vote, react.</td>
</tr>
</table>

<img src="docs/assets/screens/phones.png" alt="Phone controller screens: lobby, Hot Seat, Most Likely, Mind Reader">

## 🎮 Seven game modes

Every mode is built on one of four engine families, so a new mode is mostly content and a reveal screen.

| Mode | How it plays | Why it lands |
|---|---|---|
| 🔥 **Hot Seat** | One friend is in the seat. "*Aarav says 'bas 5 min'. How long does it really take?*" Everyone else writes an answer and votes the best one. The seat's own pick earns a bonus. | The group roasts one person, with love. The seat reacting *is* the show. |
| 🦈 **Pitch Battle** | An absurd startup prompt. Everyone writes a one-line pitch, the room votes, and an AI Shark delivers the verdict. | Made for hacker houses. The shortest pitch usually wins. |
| 👑 **Most Likely** | "*Most likely to reply 'Verified' without opening the link?*" Everyone taps a friend. The winner earns a title. | Instant group truth. The titles become inside jokes. |
| 🔮 **Mind Reader** | Answer yes or no, then guess what % of the room said yes. Closest guess scores. | "You all guessed 30%. It was 70%." The perception gap is the payoff. |
| 🐄 **Herd** | Write one or two words. Match the majority to score. The lone answer gets the Pink Cow. | The AI clusters "Maggi" with "maggi noodles", and the room argues with the AI. |
| 🤖 **Turing** | Everyone answers. The AI slips in one or two answers in the group's style. Find the bot. | Fool the room and you're crowned *Certified Bot*. |
| 🃏 **Bluff** | A weird-but-true question. Write a convincing fake, then pick the real answer. | Points for finding the truth and for every friend you fool. |

**Presets** pick the rotation for the setting: **Party Mix**, **Hacker House** (20 rounds of pitches, roasts and one sneaky AI), **Trip / Resort** and **Campus** (fully clean). The game ships with **433 hand-written questions** across four packs, including 93 written for Hacker House Goa '26 from the group's own chat.

At the end, **Group Wrapped** hands out awards: 🏆 Champion · 🐑 Most in Sync · 🔮 Mind Reader · 🩷 Chaos Agent · 😂 Crowd Favourite · 🤖 Certified Bot · 👑 Main Character.

<img src="docs/assets/screens/big-screen-reveal.png" alt="Big-screen Mind Reader reveal: 67% said yes, with the live leaderboard">

## 📊 What we measure

Every game produces signal. Each data point below has a job, a home, and a privacy rule. The status column is honest about what runs today.

| # | Data point | Captured when | Why it matters | Where it lives | Status |
|:-:|---|---|---|---|:-:|
| 1 | **Room created** (with preset) | Host starts a room | Demand by setting: hostel vs hacker house vs trip | PostHog `room_created` | ✅ Live |
| 2 | **Player joined** (with referral source: QR, share link, WhatsApp) | A phone joins | The viral loop: how new players arrive | PostHog `player_joined` + `ref` | ✅ Live |
| 3 | **Players per room, rounds completed, rematches** | During and after a game | Engagement and completion. **Rematch rate is the north-star metric.** | Postgres `rooms`, `rounds`, `room_players` | ✅ Live |
| 4 | **Answers, votes, scores** | Every round | Powers the reveal, scoring and awards | Postgres, server-only | ✅ Live |
| 5 | **Round commitment** (Merkle root of every submission) | Each reveal | Public proof that no vote was edited afterwards | `PulseAnchor` on Base Sepolia, checkable at `/verify/[roundId]` | ✅ When enabled |
| 6 | **Reports and kicks** | A player reports an answer or a host kicks | Safety review and moderation tuning | Postgres `reports` | ✅ Live |
| 7 | **Campus pulse: Mind Reader and Herd answers to public-pack questions** | Opt-in only | What a campus *actually* thinks vs what it *thinks it thinks*: anonymous, aggregate insights | `public_answers` (no user id), published only at N ≥ 50 | 🧱 Schema ready, pipeline on the roadmap |

**Privacy rules we hold ourselves to**

- Private room content (answers, facts, votes) is **never** used outside the room.
- Players are anonymous: no email, no phone number, just a nickname.
- The client never reads the database. Row-level security is on with zero policies, so only the server can touch the data.
- Insight data (row 7) is opt-in, carries no user id, and is never published below 50 responses.
- No money, no stakes, no tokens. Points are never redeemable for anything.

## 🚀 Why this wins

- **Distribution is built into the game.** Every game puts a QR code in front of a room of new players, and every share card and rematch is a new room. Growth comes from playing, not from ads.
- **AI makes it personal.** The host writes questions about the people in the room. That is something a static question pack can't do.
- **Zero friction where it counts.** It's a web app, so there's nothing to download. Anonymous auth means no signup. Any screen works as the stage.
- **India-first content.** Hinglish, hostel life, train waitlists, 3 AM Maggi. The questions sound like the group chat.
- **Trust is a feature.** Moderation runs before anything reaches a screen, answers are hash-anchored, and the safety rules are written down. We roast the moment, never the identity.
- **Made where it's played.** Built for, and tested at, Hacker House Goa '26.

## 🏗️ Architecture

```mermaid
flowchart TB
    subgraph Clients
        P["📱 Phones<br/>/play/CODE"]
        S["📺 Big screen<br/>/screen/CODE"]
    end
    subgraph Vercel["Next.js 15 on Vercel"]
        API["Route handlers<br/>server-authoritative game engine"]
        AFTER["after(): AI calls, anchoring"]
    end
    DB[("Supabase Postgres<br/>via pg pooler")]
    RT["Supabase Realtime<br/>channel room:CODE"]
    AI["AI host<br/>Anthropic, OpenAI fallback,<br/>deterministic offline mode"]
    CHAIN["Base Sepolia<br/>PulseAnchor.sol"]

    P -- "POST actions" --> API
    P & S -- "GET /state (personalised)" --> API
    API --> DB
    DB -- "bump version" --> RT
    RT -- "'v' ping → refetch" --> P & S
    API --> AFTER
    AFTER --> AI
    AFTER --> CHAIN
```

- **The server is authoritative.** Clients never compute scores and never see other players' raw submissions.
- **Sync is a version ping plus a refetch.** Every change bumps `rooms.version` and broadcasts it. Clients refetch their own personalised state, and poll every 2 s as a fallback.
- **Timers are timestamps.** Phase deadlines live in the database, and any client can nudge `/advance`. A conditional `UPDATE` makes sure exactly one advance wins.
- **The AI never blocks the game.** It has hard timeouts (4 s in game, 8 s for pack generation) and deterministic fallbacks. With no API key, the whole game still runs.

More detail is in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md). The full product and build spec is in [`docs/MASTER_PLAN.md`](docs/MASTER_PLAN.md).

**Stack:** Next.js 15 (App Router) · TypeScript · Tailwind v4 · shadcn/ui · Motion · Supabase (Postgres, anonymous auth, Realtime) · `pg` · Zod · Anthropic SDK / OpenAI · viem · OpenZeppelin Merkle tree · Foundry · PostHog · Vitest · Playwright

## 🛠️ Run it locally

**You need:** Node 22+, pnpm 10, and a Supabase project with **anonymous sign-ins** enabled.

```bash
git clone https://github.com/SayedZahur786/campus-pulse.git
cd campus-pulse
pnpm install --frozen-lockfile
cp .env.example .env.local      # fill in the values below
pnpm db:migrate                 # applies supabase/migrations
pnpm dev                        # http://localhost:3000
```

Open `/` on your laptop to start a room. That page is your big screen. Join from your phone with the QR code.

**No AI key? No problem.** Leave `ANTHROPIC_API_KEY` and `OPENAI_API_KEY` empty, or set `AI_MOCK=true`. The game falls back to the seed packs, template host lines and offline answer clustering.

<details>
<summary><b>Environment variables</b></summary>

| Variable | Required | What it does |
|---|:-:|---|
| `NEXT_PUBLIC_APP_URL` | ✅ | Public URL, used for QR codes and share links |
| `NEXT_PUBLIC_SUPABASE_URL` / `NEXT_PUBLIC_SUPABASE_ANON_KEY` | ✅ | Anonymous auth and Realtime |
| `SUPABASE_DB_URL` | ✅ | Server-only Postgres URL (Supabase pooler) |
| `DB_POOL_MAX` | | Connections per instance (`1` on serverless) |
| `ANTHROPIC_API_KEY`, `AI_MODEL_FAST`, `AI_MODEL_SMART` | | AI host (Claude) |
| `OPENAI_API_KEY`, `OPENAI_MODEL_FAST`, `OPENAI_MODEL_SMART` | | Fallback AI provider, used when the Anthropic key is empty |
| `AI_MOCK` | | `true` forces offline mode |
| `P1_MODES` | | `true` enables Turing and Bluff |
| `ANCHOR_ENABLED`, `BASE_RPC_URL`, `RELAYER_PRIVATE_KEY`, `ANCHOR_CONTRACT_ADDRESS`, `NEXT_PUBLIC_CHAIN_EXPLORER` | | On-chain round anchoring (testnet) |
| `NEXT_PUBLIC_POSTHOG_KEY`, `NEXT_PUBLIC_POSTHOG_HOST` | | Product analytics |

See [`.env.example`](.env.example). Secrets only ever go in `.env.local`, which is gitignored.

</details>

<details>
<summary><b>Scripts</b></summary>

| Command | What it does |
|---|---|
| `pnpm dev` | Dev server |
| `pnpm build` / `pnpm start` | Production build and serve |
| `pnpm typecheck` | `tsc --noEmit` |
| `pnpm test` | Vitest: unit tests run offline; integration tests run when `SUPABASE_DB_URL` is set |
| `pnpm e2e` | Playwright: four phones play a full game |
| `pnpm simulate --base http://localhost:3000 --players 5 --preset party_mix` | Bots play a real game against a running server |
| `pnpm db:migrate` | Apply `supabase/migrations` |

You can preview any screen without a database: `/play/TEST1?mock=hot_seat_vote` or `/screen/TEST1?mock=most_likely_reveal`. The keys are in [`src/lib/mock/fixtures.ts`](src/lib/mock/fixtures.ts).

</details>

Deploying to Vercel is covered step by step in [`docs/DEPLOY.md`](docs/DEPLOY.md).

## 📁 Project structure

```text
campus-pulse/
├── src/
│   ├── app/                  # Next.js routes
│   │   ├── page.tsx          #   landing: create or join a room
│   │   ├── play/[code]/      #   📱 phone controller
│   │   ├── screen/[code]/    #   📺 big screen
│   │   ├── j/[code]/         #   join flow (nickname, avatar, facts)
│   │   ├── verify/[roundId]/ #   🔗 on-chain round verification
│   │   ├── g/[id]/           #   shareable Group Wrapped card
│   │   └── api/              #   room actions, state, reports, OG images
│   ├── components/           # player/, screen/, reveal/, shared/, ui/
│   ├── content/packs/        # 433 seed questions (party, hacker_house, trip, campus)
│   └── lib/
│       ├── engine/           # 🧠 server-authoritative game engine + 4 mode families
│       ├── ai/               # host lines, moderation, clustering, bots, pack generation
│       ├── chain/            # Merkle commitments + Base Sepolia anchoring
│       ├── contracts/        # shared types, mode metadata, constants, API schemas
│       ├── realtime/         # version-ping sync + useRoom hook
│       ├── server/           # db pool, auth, broadcast, HTTP helpers
│       └── analytics/        # PostHog events
├── contracts/                # Foundry project: PulseAnchor.sol + tests
├── supabase/migrations/      # Postgres schema
├── scripts/                  # migrate, simulate (bots), chain wallet + deploy helpers
├── tests/                    # unit/, integration/, e2e/
└── docs/                     # architecture, master plan, deploy guide, assets, build log
```

## 🧪 Quality

- **238 tests:** 228 unit tests that run offline, plus 10 integration tests that play every mode against a real Postgres database.
- **End-to-end:** Playwright drives four phones through a full game.
- **Simulator:** `pnpm simulate` sends bots to play complete games against any deployment.
- **CI** runs typecheck, tests and a production build on every pull request.

## 🗺️ Roadmap

- [ ] Opt-in **Campus Pulse insights**: anonymous perception-gap reports per campus (N ≥ 50)
- [ ] **Imposter**, **Two Truths & a Lie**, **Spectrum**, **Never Have I Ever (anonymous)**
- [ ] **Commit Roast**: Hot Seat questions written from your public GitHub commits
- [ ] **Trip Wrapped**: a recap across every game on a multi-day trip
- [ ] **Wing Wars**: a daily async drop with streaks and group-vs-group leaderboards
- [ ] A scheduled cleanup job that enforces the 7-day room expiry

## 🤝 Contributing

Contributions are welcome: new question packs, new modes, reveal animations, bug fixes. Start with [`CONTRIBUTING.md`](CONTRIBUTING.md). To report a security issue, see [`SECURITY.md`](SECURITY.md).

## 📄 License

[MIT](LICENSE) © 2026 Sayed Zahur

<div align="center">
<br>
<sub>Built at <b>Hacker House Goa '26</b>. Phones out. Let's play.</sub>
</div>
