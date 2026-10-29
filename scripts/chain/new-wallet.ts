import { config } from 'dotenv';
import { generatePrivateKey, privateKeyToAccount } from 'viem/accounts';
import { upsertEnv } from './set-env';

config({ path: '.env.local' });

const existing = process.env.RELAYER_PRIVATE_KEY as `0x${string}` | undefined;
if (existing) {
  console.log(JSON.stringify({ created: false, address: privateKeyToAccount(existing).address }));
} else {
  const pk = generatePrivateKey();
  upsertEnv('RELAYER_PRIVATE_KEY', pk);
  console.log(JSON.stringify({ created: true, address: privateKeyToAccount(pk).address }));
}
