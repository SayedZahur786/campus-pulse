// FROZEN (lead). Server-only Postgres access. Replaces the plan's supabase "admin client":
// every route handler talks to Postgres directly as the postgres role through the Supabase pooler.
// RLS is on with zero policies, so the browser (publishable key) can never read these tables.
import 'server-only';
import pg from 'pg';

declare global {
  var __pulsePool: pg.Pool | undefined;
}

function createPool(): pg.Pool {
  const connectionString = process.env.SUPABASE_DB_URL;
  if (!connectionString) throw new Error('SUPABASE_DB_URL is not set');
  const pool = new pg.Pool({
    connectionString,
    ssl: { rejectUnauthorized: false },
    max: Number(process.env.DB_POOL_MAX ?? 5),
    idleTimeoutMillis: 10_000,
    connectionTimeoutMillis: 8_000,
  });
  pool.on('error', (err) => console.error('[db] idle client error', err.message));
  return pool;
}

/** Shared pool (survives Next dev hot reloads). */
export function db(): pg.Pool {
  globalThis.__pulsePool ??= createPool();
  return globalThis.__pulsePool;
}

export type Queryable = Pick<pg.PoolClient, 'query'>;

/** Run `fn` inside a transaction. Rolls back and rethrows on error. */
export async function tx<T>(fn: (client: pg.PoolClient) => Promise<T>): Promise<T> {
  const client = await db().connect();
  try {
    await client.query('begin');
    const result = await fn(client);
    await client.query('commit');
    return result;
  } catch (e) {
    await client.query('rollback').catch(() => {});
    throw e;
  } finally {
    client.release();
  }
}
