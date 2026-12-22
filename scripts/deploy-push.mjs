// Puts the reminder server on Cloudflare: its D1 database, the worker and a clock that runs every minute.
// The first run makes the signing keys: the private one goes straight into the worker's secrets and is
// kept nowhere else, the public one is printed for src/push/config.ts. Later runs keep both.
// Needs CLOUDFLARE_API_TOKEN (Workers Scripts and D1 edit rights). Run: node scripts/deploy-push.mjs

import { readFileSync } from 'node:fs';
import { build } from 'esbuild';

const NAME = 'courseify-push';
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!token) throw new Error('Set CLOUDFLARE_API_TOKEN first.');

async function cf(path, init = {}) {
  const res = await fetch(`https://api.cloudflare.com/client/v4${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  const data = await res.json();
  if (!data.success) throw new Error(`${path}: ${JSON.stringify(data.errors)}`);
  return data.result;
}
const json = (method, body) => ({ method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });

const [account] = await cf('/accounts');
const base = `/accounts/${account.id}`;
const db = (await cf(`${base}/d1/database?name=${NAME}`)).find((d) => d.name === NAME) ?? (await cf(`${base}/d1/database`, json('POST', { name: NAME })));
await cf(`${base}/d1/database/${db.uuid}/query`, json('POST', { sql: readFileSync(new URL('../server/push/schema.sql', import.meta.url), 'utf8') }));

const has = await cf(`${base}/workers/scripts/${NAME}/settings`).then((s) => s.bindings.some((b) => b.name === 'VAPID_PRIVATE'), () => false);
const bindings = [{ type: 'd1', name: 'DB', id: db.uuid }];
if (!has) {
  const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
  const key = Buffer.from(await crypto.subtle.exportKey('raw', pair.publicKey)).toString('base64url');
  const { kty, crv, x, y, d } = await crypto.subtle.exportKey('jwk', pair.privateKey);
  bindings.push({ type: 'plain_text', name: 'VAPID_PUBLIC', text: key }, { type: 'secret_text', name: 'VAPID_PRIVATE', text: JSON.stringify({ kty, crv, x, y, d }) });
  console.log(`New signing key. PUSH_KEY for src/push/config.ts: ${key}`);
}

const out = await build({ entryPoints: [new URL('../server/push/worker.ts', import.meta.url).pathname], bundle: true, format: 'esm', target: 'es2022', write: false, minify: true });
const form = new FormData();
form.append('metadata', new Blob([JSON.stringify({ main_module: 'worker.js', compatibility_date: '2025-01-01', bindings, ...(has ? { keep_bindings: ['plain_text', 'secret_text'] } : {}) })], { type: 'application/json' }));
form.append('worker.js', new Blob([out.outputFiles[0].text], { type: 'application/javascript+module' }), 'worker.js');
await cf(`${base}/workers/scripts/${NAME}`, { method: 'PUT', body: form });
await cf(`${base}/workers/scripts/${NAME}/subdomain`, json('POST', { enabled: true }));
await cf(`${base}/workers/scripts/${NAME}/schedules`, json('PUT', [{ cron: '* * * * *' }]));
const { subdomain } = await cf(`${base}/workers/subdomain`);
console.log(`Live at https://${NAME}.${subdomain}.workers.dev`);
