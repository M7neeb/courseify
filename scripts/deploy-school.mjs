// Puts the relay for WebUntis, IServ and calendar links on Vercel. It has no storage.
// Needs VERCEL_TOKEN. Run: node scripts/deploy-school.mjs

import { build } from 'esbuild';

const NAME = 'courseify-school';
const token = process.env.VERCEL_TOKEN;
if (!token) throw new Error('Set VERCEL_TOKEN first.');

async function vercel(path, init = {}) {
  const res = await fetch(`https://api.vercel.com${path}`, { ...init, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' } });
  const data = await res.json();
  if (!res.ok) throw new Error(`${path}: ${JSON.stringify(data.error ?? data)}`);
  return data;
}

const out = await build({ entryPoints: [new URL('../server/school/vercel.ts', import.meta.url).pathname], bundle: true, format: 'esm', platform: 'node', target: 'node22', write: false });
const files = {
  'api/index.mjs': out.outputFiles[0].text,
  'vercel.json': JSON.stringify({ functions: { 'api/index.mjs': { maxDuration: 60 } }, rewrites: [{ source: '/(.*)', destination: '/api' }] })
};
// Next door to the schools. Vercel only takes the region from the project, not from the files.
await vercel(`/v9/projects/${NAME}`, { method: 'PATCH', body: JSON.stringify({ resourceConfig: { functionDefaultRegions: ['fra1'] } }) });
let made = await vercel('/v13/deployments', {
  method: 'POST',
  body: JSON.stringify({ name: NAME, target: 'production', projectSettings: { framework: null }, files: Object.entries(files).map(([file, data]) => ({ file, data, encoding: 'utf-8' })) })
});
while (!['READY', 'ERROR', 'CANCELED'].includes(made.readyState)) {
  await new Promise((r) => setTimeout(r, 2000));
  made = await vercel(`/v13/deployments/${made.id}`);
}
console.log(made.readyState, made.alias?.map((a) => `https://${a}`).join(' ') || made.url, made.errorMessage ?? '');
