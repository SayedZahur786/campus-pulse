# Deploying Campus Pulse

Vercel (Next.js) + Supabase (Postgres, anonymous auth, Realtime). Chain anchoring is optional (Base Sepolia).

## One-time setup

1. Supabase → Authentication → Sign In / Providers → **Allow anonymous sign-ins** = on.
   Also raise Authentication → Rate Limits → "anonymous sign-ins per hour" (default ~30/IP) for real events.
2. Apply the schema from a machine with `.env.local`:
   ```
   pnpm db:migrate
   ```
3. Link the Vercel project:
   ```
   vercel link --yes --project campus-pulse
   ```

## Environment variables (Vercel → Production)

| Name | Value |
|---|---|
| `NEXT_PUBLIC_APP_URL` | the production URL, e.g. `https://campus-pulse.vercel.app` |
| `NEXT_PUBLIC_SUPABASE_URL` | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase **publishable** key |
| `SUPABASE_DB_URL` | **Transaction pooler** URL (port **6543**), user `postgres.<ref>`, password URL-encoded |
| `DB_POOL_MAX` | `1` (serverless: one connection per function instance) |
| `ANTHROPIC_API_KEY` | optional; empty = template host lines and seed packs |
| `AI_MODEL_FAST` / `AI_MODEL_SMART` | `claude-haiku-5-5` / `claude-sonnet-5-5` |
| `OPENAI_API_KEY` | optional; used only when `ANTHROPIC_API_KEY` is empty |
| `OPENAI_MODEL_FAST` / `OPENAI_MODEL_SMART` | `gpt-5.4-mini` / `gpt-5.5` (optional overrides) |
| `AI_MOCK` | `false` |
| `P1_MODES` | `true` (Turing + Bluff) or `false` |
| `ANCHOR_ENABLED` | `true` only after the contract is deployed and the relayer is funded |
| `BASE_RPC_URL` | `https://sepolia.base.org` |
| `RELAYER_PRIVATE_KEY` / `ANCHOR_CONTRACT_ADDRESS` | from `.env.local` after `/chain-wallet` + `/contract-deploy` |
| `NEXT_PUBLIC_CHAIN_EXPLORER` | `https://sepolia.basescan.org` |
| `NEXT_PUBLIC_POSTHOG_KEY` / `NEXT_PUBLIC_POSTHOG_HOST` | optional analytics |

Add each without echoing secrets:
```
printf %s "$VALUE" | vercel env add NAME production
```

## Deploy

```
pnpm typecheck && pnpm test && pnpm build
vercel --prod
```

Then set `NEXT_PUBLIC_APP_URL` to the printed URL (if it changed) and redeploy once so QR codes and share links point at production.

## Smoke test (prod)

1. Laptop: open `/`, start a game, then open `/screen/CODE`.
2. Two or three phones on **mobile data** scan the QR and join.
3. Play a full Party Mix round of every mode; lock one phone mid-round and confirm the game still advances.
4. `pnpm simulate --base https://<prod-url> --rooms 3 --players 6` exits 0.
