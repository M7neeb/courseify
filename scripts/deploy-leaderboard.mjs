// Puts the leaderboard server on Cloudflare: makes the D1 database if it is missing, applies
// server/leaderboard/schema.sql, bundles the worker and uploads it with the database bound as DB.
// Needs CLOUDFLARE_API_TOKEN (Workers Scripts and D1 edit rights). Run: node scripts/deploy-leaderboard.mjs

import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const NAME = 'courseify-leaderboard';
const API = 'https://api.cloudflare.com/client/v4';
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!token) throw new Error('Set CLOUDFLARE_API_TOKEN first.');

async function cf(path, init = {}) {
  const res = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  const data = await res.json();
  if (!data.success) throw new Error(`${path}: ${JSON.stringify(data.errors)}`);
  return data.result;
}
const json = (body) => ({ headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const [account] = await cf('/accounts');
const base = `/accounts/${account.id}`;

let db = (await cf(`${base}/d1/database?name=${NAME}`)).find((d) => d.name === NAME);
if (!db) {
  db = await cf(`${base}/d1/database`, { method: 'POST', ...json({ name: NAME }) });
  console.log('Made the database.');
}
await cf(`${base}/d1/database/${db.uuid}/query`, { method: 'POST', ...json({ sql: readFileSync(new URL('../server/leaderboard/schema.sql', import.meta.url), 'utf8') }) });
console.log('Schema applied.');

const out = await build({
  entryPoints: [new URL('../server/leaderboard/worker.ts', import.meta.url).pathname],
  bundle: true,
  format: 'esm',
  target: 'es2022',
  write: false,
  minify: true
});
const form = new FormData();
form.append(
  'metadata',
  new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2025-01-01', bindings: [{ type: 'd1', name: 'DB', id: db.uuid }] })], { type: 'application/json' })
);
form.append('worker.js', new Blob([out.outputFiles[0].text], { type: 'application/javascript+module' }), 'worker.js');
await cf(`${base}/workers/scripts/${NAME}`, { method: 'PUT', body: form });
await cf(`${base}/workers/scripts/${NAME}/subdomain`, { method: 'POST', ...json({ enabled: true }) });
const { subdomain } = await cf(`${base}/workers/subdomain`);
console.log(`Live at https://${NAME}.${subdomain}.workers.dev`);
