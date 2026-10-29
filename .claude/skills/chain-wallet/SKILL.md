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
