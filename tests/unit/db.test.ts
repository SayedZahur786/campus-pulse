// tx() must never hand a broken connection back to the pool (a dead socket would hang the next request).
import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  released: [] as unknown[],
  poolOpts: null as Record<string, unknown> | null,
  failOn: '' as string,
}));

vi.mock('pg', () => {
  class Pool {
    constructor(opts: Record<string, unknown>) {
      h.poolOpts = opts;
    }
    on() {}
    async connect() {
      return {
        query: async (sql: string) => {
          if (sql === h.failOn) throw new Error(`boom on ${sql}`);
          return { rows: [], rowCount: 0 };
        },
        release: (err?: unknown) => h.released.push(err),
      };
    }
  }
  return { default: { Pool } };
});

process.env.SUPABASE_DB_URL ||= 'postgres://u:p@localhost:5432/db';
const { tx } = await import('@/lib/server/db');

beforeEach(() => {
  h.released = [];
  h.failOn = '';
});

describe('tx', () => {
  it('returns a healthy client to the pool after commit', async () => {
    await expect(tx(async (c) => (await c.query('select 1'), 'ok'))).resolves.toBe('ok');
    expect(h.released).toEqual([undefined]);
  });

  it('destroys the client when the transaction fails', async () => {
    h.failOn = 'select 1';
    await expect(tx(async (c) => c.query('select 1'))).rejects.toThrow('boom');
    expect(h.released).toHaveLength(1);
    expect(h.released[0]).toBeInstanceOf(Error);
  });

  it('configures timeouts so a dead serverless connection fails instead of hanging', () => {
    expect(h.poolOpts).toMatchObject({ keepAlive: true, query_timeout: expect.any(Number), maxLifetimeSeconds: expect.any(Number) });
  });
});
