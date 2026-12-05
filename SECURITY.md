# Security policy

## Reporting a vulnerability

Please **don't open a public issue** for security problems. Use GitHub's private reporting instead:
**Security** tab → **Report a vulnerability**. We aim to reply within 72 hours.

Useful things to include: what you found, how to reproduce it, and what an attacker could do with it.

## In scope

- Reading another player's private data (answers, ballots, facts) or another room's state
- Bypassing moderation, the 18+ gate, host-only actions or kicks
- Tampering with scores, votes or phase transitions
- Leaking server-side secrets (database URL, AI keys, relayer key)
- Problems in `PulseAnchor.sol` or the anchoring flow

## How the app is built to stay safe

- The server is authoritative. Clients never read the database: row-level security is on with no policies, and all data goes through route handlers using parameterised SQL.
- Every free-text answer is moderated before it appears on a ballot or a screen.
- Secrets live only in `.env.local` (gitignored) and the hosting provider's environment. Only `NEXT_PUBLIC_*` values reach the browser.
- On-chain anchoring runs on a testnet (Base Sepolia) with a dedicated relayer wallet.
