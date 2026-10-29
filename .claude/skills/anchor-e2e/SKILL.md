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
