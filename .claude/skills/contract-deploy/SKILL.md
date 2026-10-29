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
