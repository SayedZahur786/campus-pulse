<div align="center">

<img src="docs/assets/banner.svg" alt="Campus Pulse: AI-hosted party games, phones are the controllers" width="100%">

<br>

**The party game about *your* friends, and the most honest data India's Gen Z will ever share.**<br>
Scan a code, type your name, play in 10 seconds. No app. No signup. One big screen, every phone a controller.

<br>

[**▶ Play it tonight**](https://campus-pulse-xi-two.vercel.app) · [The story](#%EF%B8%8F-it-started-on-a-bed-in-goa) · [The numbers](#-the-numbers) · [The product](#-the-product) · [Why crypto](#-why-crypto) · [Business model](#-who-pays)

<br>

![Next.js 15](https://img.shields.io/badge/Next.js-15-000?logo=nextdotjs&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-strict-3178c6?logo=typescript&logoColor=white)
![Supabase](https://img.shields.io/badge/Supabase-Postgres%20%2B%20Realtime-3ecf8e?logo=supabase&logoColor=white)
![Base Sepolia](https://img.shields.io/badge/Base-Sepolia-0052ff?logo=coinbase&logoColor=white)
![CI](https://github.com/SayedZahur786/campus-pulse/actions/workflows/ci.yml/badge.svg)
![License: MIT](https://img.shields.io/badge/license-MIT-ffd23f)

<br>

<img src="docs/assets/demo.gif" alt="Campus Pulse demo: joining by QR, Hot Seat, Pitch Battle, Most Likely and Mind Reader rounds, and the big-screen reveal" width="88%">

</div>

<br>

## 🏖️ It started on a bed in Goa

Three friends, day one of a trip, bags still on the bed.

> **A:** Bhai, Goa toh aa gaye. Ab banana kya hai?<br>
> **B:** Pagal hai kya? Goa aaye hain. Pehle kuch game khelte hain.<br>
> **C:** Kaunsa? Kuch aisa jisme teeno involved ho.<br>
> **A:** Skribbl?<br>
> **B & C:** Bhai, boring hai.<br>
> **C:** Ek minute. Koi achha game hai hi nahi jo *humare baare mein* ho.

*(We made it to Goa, so what do we build? First, let's play something. Something all three of us are in. Skribbl? Boring. Wait. There's no good game that's actually about us.)*

That is the gap. Every group has its inside jokes, its "bas 5 min" friend, its argument about meetha vs namkeen poha. But every party game hands you generic trivia, needs a console or an install, and makes everyone wait for their turn. So the phones come out, and the group is together without doing anything together.

We wanted a game where **everyone answers, everyone guesses, and at the end you find out what your friends actually think.**

## 💡 Mazaa bhi, data bhi

Then someone sat up.

> **A:** Ye jo data hai na, kisko kya pasand hai, kaunsa product abhi chal raha hai, kaunsa restaurant famous hai...<br>
> **B:** Ye toh bahut keemti hai. Khaaskar Gen Z ka. Frontier labs, market research, brands, sabko chahiye.<br>
> **C:** Aur agar ye game ke through aa jaaye, toh mazaa bhi aur data bhi.<br>
> **B:** Aur sirf wahi data jo log khud share karna chahein. **Anonymous.**

*(What people like, which products are trending, which places are famous: that's valuable, especially from Gen Z. Labs, researchers and brands all want it. If it comes through a game, it's fun **and** data. But only what people choose to share, anonymously.)*

So Campus Pulse is two things at once:

| For players | For the world outside the room |
|---|---|
| A party game about your own group, hosted by an AI that writes questions about *you* | An opt-in, anonymous, aggregate signal of what young India actually thinks |
| Free, no install, no signup | Consented by design, provable, never tied to a person |

## 📈 The numbers

We checked before we built. Every figure below links to its source.

| | | |
|:-:|---|---|
| **40.8 / 100** | The best AI models score 40.8 out of 100 at simulating how groups of real people respond. **AI still doesn't know what people think.** | [SimBench, arXiv 2510.17516](https://arxiv.org/abs/2510.17516) |
| **$100M** | Simile raised a $100M Series A just to model how people think and decide. | [Index Ventures, Feb 2026](https://indexventures.com/perspectives/life-the-universe-and-simile-leading-similes-series-a/) |
| **₹29,008 cr** | The size of India's research and insights industry in FY2025, heading to ₹32,500 crore in FY2026. | [MRSI via MediaNews4U](https://www.medianews4u.com/indian-research-and-insights-industry-touches-%E2%82%B929008-crore-in-fy2025-set-to-reach-%E2%82%B932500-crore-by-fy2026-mrsi/) |
| **₹18,000** | The price of one standard question to 500 Gen Z respondents on a national omnibus, with results 5 working days later. **We ask a room every night, for free.** | [YouGov India Generational Omnibus](https://yougov.com/business/products/serviced-surveys/in-generational-omnibus) |
| **$3.6M** | Raised by Chomp, an anonymous Q&A game whose answers feed AI training and consumer research. **Games that produce data work.** | [Phemex, Aug 2026](https://phemex.com/news/article/anonymous-qa-game-chomp-raises-36-million-in-round-coled-by-jsquare-and-blueyard-94749) |
| **4.50 crore** | Students in Indian higher education (AISHE 2023-24). | [AISHE via Drishti IAS](https://www.drishtiias.com/daily-updates/daily-news-analysis/all-india-survey-on-higher-education-reports-for-2022-23-and-2023-24) |

## 🎮 The product

> **A:** Theek hai. Bana dete hain. *(Okay. Let's build it.)*

### Join in 10 seconds

Open the site on a laptop or TV, and it becomes the **big screen** with a QR code. Everyone scans it, types a nickname, and their phone becomes the **controller**. There's nothing to install and no account to create.

<table>
<tr>
<td width="58%"><img src="docs/assets/screens/big-screen-lobby.png" alt="Big screen lobby with QR code and room code"></td>
<td><b>The host describes the group</b> ("6 SST juniors on a Goa trip, cricket + hackathons") and the AI writes questions for exactly those people, in seconds.<br><br>No AI key? It plays from 433 hand-written questions instead.</td>
</tr>
</table>

### Play a round

```mermaid
flowchart LR
    A["🎤 Question drops<br/>about this group"] --> B["📱 Everyone answers<br/>at the same time"]
    B --> C["🗳️ Everyone votes"]
    C --> D["📺 The reveal<br/>votes, authors,<br/>AI host one-liner"]
    D --> E["🏆 Leaderboard"]
    E -->|next round| A
    E -->|game over| F["🎁 Group Wrapped<br/>awards · share card · rematch"]
```

<img src="docs/assets/screens/phones.png" alt="Phone controller screens: lobby, Hot Seat, Most Likely, Mind Reader">

### Seven modes

| Mode | What happens | |
|---|---|---|
| 🔥 **Hot Seat** | One friend is in the seat. "*Aarav says 'bas 5 min'. How long does it really take?*" Everyone writes, everyone votes, and the seat picks a favourite. | The funniest footage |
| 🐄 **Herd** | Write one word and match the majority. The AI groups "Maggi" with "maggi noodles". The lone answer gets the **Pink Cow**. | The room yells |
| 🔮 **Mind Reader** | Yes or no, then guess what % of the room said yes. *"You all guessed 30%. It was 70%."* | **The data engine** |
| 👑 **Most Likely** | "*Most likely to reply 'Verified' without opening the link?*" Tap a friend. The winner earns a title. | Instant group truth |
| 🦈 **Pitch Battle** | An absurd startup prompt, one-line pitches, a vote, then the AI Shark's verdict. | The hacker-house mode |
| 🤖 **Turing** | The AI hides its own answer among yours. Find the bot. | Made for an AI house |
| 🃏 **Bluff** | Write a fake answer to a weird-but-true question. Find the real one. | Trip classic |

A game lasts 5, 8, 12 or 20 rounds. At the end, **Group Wrapped** hands out awards (Champion, Main Character, Certified Bot, Chaos Agent, and more), a result card to share on WhatsApp, and a one-tap **Rematch**. Every rematch and every share brings a new room.

<img src="docs/assets/screens/big-screen-reveal.png" alt="Big-screen Mind Reader reveal: 67% said yes, with the live leaderboard">

**Mind Reader is where the data comes from.** Every reveal shows a perception gap: what the room *thinks* everyone believes, next to what they *actually* said. That gap is exactly what surveys pay to measure and what AI can't yet simulate.

## 🔗 Why crypto

> **B:** Round khatam hote hi har vote lock hota hai aur uska fingerprint Base pe chala jaata hai. Koi bhi, hum bhi nahi, result change nahi kar sakta.

*(When a round ends, every vote is locked and its fingerprint goes on Base. Nobody, not even us, can change the result.)*

- **For players:** each reveal carries a 🔒 **verified** chip. Tap it to see the round's Merkle root and its transaction on [Basescan](https://sepolia.basescan.org). There's no wallet, no gas and no token, and players never see any of it.
- **For data buyers:** every answer set has a timestamped on-chain fingerprint, so a brand or lab can **prove the data wasn't edited after it was collected.** A survey spreadsheet can't offer that.

The contract is [`PulseAnchor.sol`](contracts/src/PulseAnchor.sol), currently on Base Sepolia.

## ⏱️ Why now

1. **AI can now personalise a game to one friend group in seconds.** It writes questions using their names, their jokes and their trip. Two years ago, that wasn't possible.
2. **AI still doesn't know what Gen Z thinks.** The best models score [40.8/100](https://arxiv.org/abs/2510.17516) at simulating group opinion. Real human answers are in demand right now.
3. **India's consent rules start in 2027.** The DPDP Rules were notified in November 2025, and the notice and consent obligations take effect on [**13 May 2027**](https://www.barandbench.com/view-point/meity-notifies-final-digital-personal-data-protection-rules-2025). Only consented data will be usable, and our game is built on consent from the first screen.

## 👥 Who it's for

**Friend groups of 3 to 12**, wherever they're in one room with time to kill:

| 🏠 Hostels | 🧳 Trips | 💻 Hacker houses | 🎪 Fests | 🏨 Resorts |
|:-:|:-:|:-:|:-:|:-:|
| 1 AM in the wing | Day 3, out of ideas | After demos | The crowd between events | Group bookings |

One screen and everyone's phone. Nobody downloads anything.

**Built at Hacker House Goa '26**, with 93 questions written from the house's own group chat.

## 💸 Who pays

> **A:** Khelna free hai. *(Playing is free.)*

| | Who | For what |
|---|---|---|
| 🎮 **Players** | Friend groups | **Always free.** Players never pay and never win money. There are no stakes and no prizes, and points can't be redeemed for anything. |
| 📊 **Insights** | Brands, research firms, AI labs | Will pay for anonymous, aggregate, consented answers with an on-chain fingerprint, published only when at least 50 people answered |
| 🎪 **Event mode** | Fests, resorts, hacker houses | Will pay for branded rooms, bigger screens and custom question packs |

The insights tier and event mode are on the roadmap. Nobody is paying yet.

## 📊 What we collect, and what we never do

| Data point | Why | Where | Status |
|---|---|---|:-:|
| Room created (with preset) | Demand by setting | PostHog `room_created` | ✅ Live |
| Player joined (with source: QR, link, WhatsApp) | How the game spreads | PostHog `player_joined` | ✅ Live |
| Players per room, rounds completed, rematches | Engagement. **Rematch rate is our north star.** | Postgres | ✅ Live |
| Answers, votes, scores | Running the game | Postgres, server-only | ✅ Live |
| Round fingerprint (Merkle root) | Proof nothing was edited | Base Sepolia, `/verify/[roundId]` | ✅ When enabled |
| Reports and kicks | Safety | Postgres | ✅ Live |
| **Opt-in anonymous answers to public questions** | **The insights product** | `public_answers` table, with no user id | 🧱 Schema ready |

**What we never do:**
- Use a private room's answers, facts or votes outside that room.
- Ask for an email, phone number or real name. A nickname is enough.
- Publish any insight drawn from fewer than 50 people.
- Show a joke that targets caste, religion, region, body, sexuality, gender identity, disability or family. Every free-text answer is moderated before it reaches a screen. There's an 18+ gate, a report button and host kicks.

## 🛠️ Built in 3 hours

**3 humans. 6 AI builders. 1 frozen contract.** The spec in [`docs/MASTER_PLAN.md`](docs/MASTER_PLAN.md) split the build into six parallel streams:

| Stream | What it built |
|---|---|
| S1 | Game engine and room API |
| S2 | Phone app |
| S3 | Big screen and reveals |
| S4 | AI host, content and moderation |
| S5 | Platform, join flow and deploy |
| S6 | On-chain anchoring, simulation and end-to-end tests |

The stream logs are in [`docs/build-log/`](docs/build-log/).

```mermaid
flowchart TB
    P["📱 Phones /play/CODE"] & S["📺 Big screen /screen/CODE"] -- actions + personalised state --> API["Next.js 15 on Vercel<br/>server-authoritative engine"]
    API --> DB[("Supabase Postgres")]
    DB -- version ping --> RT["Supabase Realtime"] -- refetch --> P & S
    API -- "after()" --> AI["AI host<br/>Anthropic · OpenAI · offline"]
    API -- "after()" --> CH["Base Sepolia<br/>PulseAnchor"]
```

**Stack:** Next.js 15 · TypeScript · Tailwind v4 · Motion · Supabase (Postgres, anonymous auth, Realtime) · Anthropic / OpenAI · viem · OpenZeppelin Merkle · Foundry · PostHog · Vitest · Playwright

**Quality:** 238 tests (228 offline unit tests, plus 10 integration tests against real Postgres), a Playwright test where four phones play a full game, a bot simulator for any deployment, and CI on every pull request. Engine internals are in [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

<details>
<summary><b>Run it locally</b></summary>

You need Node 22+, pnpm 10, and a Supabase project with **anonymous sign-ins** enabled.

```bash
git clone https://github.com/SayedZahur786/campus-pulse.git
cd campus-pulse
pnpm install --frozen-lockfile
cp .env.example .env.local      # Supabase values; AI keys are optional
pnpm db:migrate
pnpm dev                        # http://localhost:3000
```

Open `/` on a laptop and start a room. Join from your phone with the QR code. Without AI keys, or with `AI_MOCK=true`, the game runs fully offline.

| Command | What it does |
|---|---|
| `pnpm typecheck && pnpm test && pnpm build` | What CI runs |
| `pnpm e2e` | Four phones play a full game |
| `pnpm simulate --base http://localhost:3000 --players 5 --preset party_mix` | Bots play a real game |

You can preview any screen without a database: `/play/TEST1?mock=hot_seat_vote` or `/screen/TEST1?mock=most_likely_reveal`. Environment variables are in [`.env.example`](.env.example). Deploying is covered in [`docs/DEPLOY.md`](docs/DEPLOY.md).

</details>

<details>
<summary><b>Project structure</b></summary>

```text
src/app/            play/ (phones) · screen/ (big screen) · j/ (join) · verify/ · g/ (share card) · api/
src/lib/engine/     server-authoritative game engine, 4 mode families
src/lib/ai/         host lines, moderation, clustering, bots, pack generation
src/lib/chain/      Merkle commitments + Base anchoring
src/content/packs/  433 seed questions
contracts/          PulseAnchor.sol (Foundry)
supabase/           Postgres schema
tests/              unit · integration · e2e
docs/               architecture · master plan · deploy · build log
```

</details>

## 🗺️ Roadmap

- [ ] **Campus Pulse insights:** opt-in anonymous perception-gap reports, published only at 50 or more answers
- [ ] **Event mode** for fests and resorts
- [ ] New modes: Imposter, Two Truths & a Lie, Spectrum, Never Have I Ever (anonymous)
- [ ] **Trip Wrapped:** a recap across every game on a multi-day trip
- [ ] Mainnet anchoring once insights ship

## 🤝 Contributing

New question packs, game modes and reveal animations are all welcome. Start with [`CONTRIBUTING.md`](CONTRIBUTING.md). To report a security issue, see [`SECURITY.md`](SECURITY.md).

[MIT](LICENSE) © 2026 Sayed Zahur

<div align="center">
<br>

### Goa mein banaya, Goa mein khela.

**Apne doston ko pakdo. Scan karo. Khelo.**<br>
*(Built in Goa, played in Goa. Grab your friends. Scan. Play.)*

[**campus-pulse-xi-two.vercel.app**](https://campus-pulse-xi-two.vercel.app)

</div>
