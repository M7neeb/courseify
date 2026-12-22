// Puts the relay for WebUntis, IServ and calendar links on Cloudflare. It has no storage.
// Needs CLOUDFLARE_API_TOKEN (Workers Scripts edit rights). Run: node scripts/deploy-school.mjs

import { build } from 'esbuild';

const NAME = 'courseify-school';
const API = 'https://api.cloudflare.com/client/v4';
const token = process.env.CLOUDFLARE_API_TOKEN;
if (!token) throw new Error('Set CLOUDFLARE_API_TOKEN first.');

async function cf(path, init = {}) {
  const res = await fetch(API + path, { ...init, headers: { Authorization: `Bearer ${token}`, ...(init.headers ?? {}) } });
  const data = await res.json();
  if (!data.success) throw new Error(`${path}: ${JSON.stringify(data.errors)}`);
  return data.result;
}

const [account] = await cf('/accounts');
const base = `/accounts/${account.id}/workers`;
const out = await build({ entryPoints: [new URL('../server/school/worker.ts', import.meta.url).pathname], bundle: true, format: 'esm', target: 'es2022', write: false, minify: true });
const form = new FormData();
const metadata = {
  main_module: 'worker.js',
  compatibility_date: '2025-01-01',
  bindings: [{ type: 'ratelimit', name: 'LIMIT', namespace_id: '2612', simple: { limit: 20, period: 60 } }],
  // Requests carry sign-ins, so nothing about them is kept.
  observability: { enabled: false }
};
form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
form.append('worker.js', new Blob([out.outputFiles[0].text], { type: 'application/javascript+module' }), 'worker.js');
await cf(`${base}/scripts/${NAME}`, { method: 'PUT', body: form });
await cf(`${base}/scripts/${NAME}/subdomain`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ enabled: true }) });
const { subdomain } = await cf(`${base}/subdomain`);
console.log(`Live at https://${NAME}.${subdomain}.workers.dev`);
