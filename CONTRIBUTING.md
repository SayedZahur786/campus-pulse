# Contributing to Campus Pulse

Thanks for helping make friend groups put their phones to better use. 🎉

## Quick start

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local   # Supabase values; AI keys are optional
pnpm dev
```

You don't need a database to work on UI: every screen has a mock at
`/play/TEST1?mock=<key>` and `/screen/TEST1?mock=<key>` (keys in `src/lib/mock/fixtures.ts`).

## Before you open a pull request

```bash
pnpm typecheck && pnpm test && pnpm build
```

- Unit tests must pass with no network. Integration tests run only when `SUPABASE_DB_URL` is set, and they share a real database: create your own rooms and never truncate or drop tables.
- Fixing a bug? Add a test that fails without your fix.
- Keep pull requests small and focused: one feature or fix each.
- Check UI changes on a phone-sized screen (360 × 640) and on the big screen (1920 × 1080).

## Code conventions

- TypeScript strict, no `any` in exported signatures.
- Server code talks to Postgres through `db` / `tx` from `src/lib/server/db` with parameterised SQL (`$1`). Never interpolate values into SQL.
- Route handlers wrap their work in `handle(async () => ...)` and throw `AppError` for expected failures.
- Every AI call needs a timeout and a deterministic fallback. The game must run with no AI key.
- Shared types, mode metadata and constants live in `src/lib/contracts/`. Change them deliberately, since both the engine and the UI depend on them.

## Adding questions

Question packs are JSON in `src/content/packs/`. Each item looks like:

```json
{ "id": "hh-hs-013", "mode": "hot_seat", "text": "What's {subject}'s 3 AM order?", "spice": 0, "pack": "hacker_house" }
```

- `text` is 5 to 140 characters. `{subject}` is required in `hot_seat` and not allowed anywhere else.
- Most Likely questions start with "Most likely to" and end with "?".
- Bluff questions need a `truth` of 60 characters or fewer.
- `spice` is 0 (clean), 1 (light roast) or 2 (needs host opt-in).
- `tests/unit/ai/packs.test.ts` enforces all of this, plus unique texts across packs.

**Roast the moment, never the identity.** No jokes about caste, religion, region, body, sexuality, gender identity, disability or family, and no sexual content about a player.

## Adding a game mode

1. Pick an engine family in `src/lib/engine/families/` (write_vote, herd, pick_player or predict), or add one.
2. Register the mode's metadata (phases, timers, answer length) in `src/lib/contracts/modes.ts`.
3. Add the phone UI in `src/components/player/` and the reveal in `src/components/reveal/`.
4. Add seed questions to at least one pack, plus mock fixtures for each phase.
5. Cover the scoring rules with unit tests in `tests/unit/engine/`.

## Commit messages

Write a short imperative subject ("Add Spectrum mode"), then a body explaining *why* when it isn't obvious.
