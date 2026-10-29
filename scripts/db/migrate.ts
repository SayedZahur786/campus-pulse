// Applies supabase/migrations/*.sql in filename order, once each, tracked in public._migrations.
// Usage: pnpm db:migrate   (reads SUPABASE_DB_URL from .env.local)
import fs from 'node:fs';
import path from 'node:path';
import { config } from 'dotenv';
import pg from 'pg';

config({ path: '.env.local' });

async function main() {
  const url = process.env.SUPABASE_DB_URL;
  if (!url) throw new Error('SUPABASE_DB_URL is not set');
  const client = new pg.Client({ connectionString: url, ssl: { rejectUnauthorized: false } });
  await client.connect();
  try {
    await client.query(
      'create table if not exists public._migrations (name text primary key, applied_at timestamptz not null default now())',
    );
    await client.query('alter table public._migrations enable row level security');
    const dir = path.join(process.cwd(), 'supabase', 'migrations');
    const files = fs.readdirSync(dir).filter((f) => f.endsWith('.sql')).sort();
    const { rows } = await client.query<{ name: string }>('select name from public._migrations');
    const applied = new Set(rows.map((r) => r.name));
    for (const file of files) {
      if (applied.has(file)) {
        console.log(`skip  ${file}`);
        continue;
      }
      const sql = fs.readFileSync(path.join(dir, file), 'utf8');
      await client.query('begin');
      try {
        await client.query(sql);
        await client.query('insert into public._migrations (name) values ($1)', [file]);
        await client.query('commit');
        console.log(`apply ${file}`);
      } catch (e) {
        await client.query('rollback');
        throw new Error(`${file}: ${(e as Error).message}`);
      }
    }
  } finally {
    await client.end();
  }
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
