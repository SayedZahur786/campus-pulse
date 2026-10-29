import { config } from 'dotenv';

// Load local secrets for integration tests (unit tests must not need them).
config({ path: '.env.local', quiet: true });
// Unit tests never hit the network for AI.
process.env.AI_MOCK ??= 'true';
