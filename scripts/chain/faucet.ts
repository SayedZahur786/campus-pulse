import { config } from 'dotenv';
import { CdpClient } from '@coinbase/cdp-sdk';
import { createPublicClient, formatEther, http, parseEther } from 'viem';
import { baseSepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';

config({ path: '.env.local' });

const arg = (n: string) => {
  const i = process.argv.indexOf(n);
  return i > 0 ? process.argv[i + 1] : undefined;
};

async function main() {
  const address = (arg('--address') ??
    privateKeyToAccount(process.env.RELAYER_PRIVATE_KEY as `0x${string}`).address) as `0x${string}`;
  const min = parseEther(arg('--min') ?? '0.0005');
  const maxClaims = Number(arg('--max-claims') ?? '10');
  const pub = createPublicClient({ chain: baseSepolia, transport: http(process.env.BASE_RPC_URL) });
  const cdp = new CdpClient(); // reads CDP_API_KEY_ID, CDP_API_KEY_SECRET, CDP_WALLET_SECRET

  let bal = await pub.getBalance({ address });
  console.log(`address ${address} balance ${formatEther(bal)} ETH target ${formatEther(min)}`);

  for (let i = 0; i < maxClaims && bal < min; i++) {
    try {
      const { transactionHash } = await cdp.evm.requestFaucet({ address, network: 'base-sepolia', token: 'eth' });
      await pub.waitForTransactionReceipt({ hash: transactionHash as `0x${string}` });
      bal = await pub.getBalance({ address });
      console.log(`claim ${i + 1}: ${transactionHash} -> ${formatEther(bal)} ETH`);
    } catch (e) {
      console.error(`claim ${i + 1} failed: ${(e as Error).message}`);
      await new Promise((r) => setTimeout(r, 3000));
    }
  }

  if (bal < min) {
    console.error(`FUND_MANUALLY ${address}`);
    process.exit(2);
  }
  console.log('FUNDED');
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
