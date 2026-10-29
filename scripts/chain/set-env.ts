import fs from 'node:fs';

export function upsertEnv(key: string, value: string, file = '.env.local') {
  const lines = fs.existsSync(file) ? fs.readFileSync(file, 'utf8').split('\n') : [];
  const i = lines.findIndex((l) => l.startsWith(`${key}=`));
  const line = `${key}=${value}`;
  if (i >= 0) lines[i] = line; else lines.push(line);
  fs.writeFileSync(file, lines.join('\n').replace(/\n*$/, '\n'));
}

if (process.argv[1]?.endsWith('set-env.ts') && process.argv[2]) {
  upsertEnv(process.argv[2], process.argv[3] ?? '');
  console.log(`set ${process.argv[2]}`);
}
