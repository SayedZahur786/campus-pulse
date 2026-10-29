# Campus Pulse

AI-hosted party games for friend groups. Phones are controllers, `/screen/CODE` is the big screen.
The full spec is `docs/MASTER_PLAN.md` — read Sections 1-7 plus your own brief before writing code.

## Build deviations from the plan (decided by the lead, binding for everyone)

1. **No Supabase service-role key.** Server code talks to Postgres directly with `pg` through the Supabase pooler:
   `import { db, tx } from '@/lib/server/db'` (`SUPABASE_DB_URL`). There is no `lib/supabase/admin.ts`.
   Use parameterised SQL (`$1`), never string-interpolate values. Conditional transitions use
   `update ... where id=$1 and phase=$2` and check `rowCount`.
2. **Auth**: `requireUser(req)` / `optionalUser(req)` from `@/lib/server/auth` (verifies the bearer token with Supabase Auth).
3. **Broadcast**: `bumpAndBroadcast(roomId, code)` from `@/lib/server/broadcast` calls SQL `public.bump_and_broadcast`,
   which bumps `rooms.version` and runs `realtime.send({version}, 'v', 'room:CODE', private=false)`.
   Clients subscribe with the browser client to the **public** channel `room:CODE`, event `v`.
4. **Errors**: throw `new AppError(code, message)` (`@/lib/contracts/api`) inside `handle(async () => ...)` from `@/lib/server/http`.
5. **No Anthropic key yet.** Every AI function must work with `ANTHROPIC_API_KEY` empty: treat a missing key exactly like
   `AI_MOCK=true` (deterministic fallbacks, no network). When the key is added later, AI turns on with no code change.
6. **Anonymous sign-in is rate limited** by Supabase (~30/hour per IP). Scripts and E2E must reuse sessions
   (cache refresh tokens in `.sessions/*.json`, gitignored) instead of signing in fresh each run.
7. Shared cloud database: every builder, test and simulate run uses the same Supabase project. Never truncate or
   drop tables; tests create their own rooms and may delete only rows they created.

## Rules

1. Only edit files you own (docs/MASTER_PLAN.md §7). Need a change elsewhere? Write `CONTRACT REQUEST:` or
   `NEEDS FROM Sx:` in your status file and keep going with mocks.
2. Never edit `package.json`, `pnpm-lock.yaml`, `supabase/migrations/**`, `src/lib/contracts/**`, `src/lib/server/**`,
   `src/lib/supabase/**`, `src/lib/client/api.ts`, `src/components/ui/**`, `src/components/shared/**`, `CLAUDE.md`.
   Dependencies are pre-installed; install with `pnpm install --frozen-lockfile`. If one is missing, request it.
3. Commit every 15-20 minutes on your branch with prefix `[S{n}]`. Run `pnpm typecheck` before each commit.
   Never push, never touch `main`, never commit `.env*` files or secrets.
4. Update `status/S{n}.md` at least every 15 minutes (format in §9). Write `FREEZE READY` when done.
5. Dev server on your own port (S1 3001 … S6 3006): `pnpm dev --port 300{n}`. Stop it when you finish.
6. TypeScript strict, no `any` in exported signatures, no new global state libraries (React state + `useRoom`).
7. Mobile first: design and check at 360×640.
8. Never put secrets in client code. Only `NEXT_PUBLIC_*` env vars may be read in client components.
   Never print secrets (keys, DB URL, RELAYER_PRIVATE_KEY) to output, logs or status files.
9. Next.js 15: route `params` are a Promise. DB routes export `runtime = 'nodejs'` and `dynamic = 'force-dynamic'`.
   Use `after()` from `next/server` for fire-and-forget work. Pages that call `useRoom` (it uses `useSearchParams`)
   must be wrapped in `<Suspense>`.
10. Tests: `pnpm test` (vitest; unit tests must pass with no network), `pnpm e2e` (Playwright).
    Before you report done: `pnpm typecheck && pnpm test && pnpm build` must pass in your worktree.

## Useful commands

- `pnpm db:migrate` — apply `supabase/migrations` (lead only).
- `pnpm simulate --base http://localhost:300{n} --players 5 --preset party_mix` — bots play a real game (S6, from ~T+1:05).
- Mock UI: `/play/TEST1?mock=<key>` and `/screen/TEST1?mock=<key>`; keys in `src/lib/mock/fixtures.ts`.
