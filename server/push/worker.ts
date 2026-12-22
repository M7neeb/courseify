// Cloudflare Worker that wakes a browser at the times it asked for. It knows an address and the times,
// nothing else: what the reminder says is worked out on the device, which also looks at school first.

import type { D1 } from '../leaderboard/worker.ts';
import { fromUrl, sendPush, type PushTarget, type VapidKeys } from './webPush.ts';

export interface Env {
  DB: D1;
  VAPID_PUBLIC: string;
  /** JWK, as text. */
  VAPID_PRIVATE: string;
  ORIGINS?: string;
}

const APP = 'https://m7neeb.github.io/courseify/';
const ORIGINS = ['https://m7neeb.github.io'];
/** Where browsers can be reached. Anything else would make this send requests for strangers. */
const SERVICES = /^(fcm\.googleapis\.com|([a-z0-9-]+\.)*push\.apple\.com|([a-z0-9-]+\.)*push\.services\.mozilla\.com|([a-z0-9-]+\.)*notify\.windows\.com)$/;
const MAX_WAKES = 80;
const DAY = 86_400_000;
const AHEAD = 32 * DAY;
/** Nobody opened the app for this long: the address is thrown away. */
const FORGET = 60 * DAY;
/** One round sends this many; the next minute goes on. */
const ROUND = 200;

/** Shown by newer iPhones themselves if the app can't write its own text in time. Only "mutable" lets the app try. */
export const FALLBACK = JSON.stringify({ web_push: 8030, mutable: true, notification: { title: 'Courseify', body: 'Dein Plan ist da. / Your plan is ready.', navigate: APP } });

const hex = async (s: string): Promise<string> => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)))].map((b) => b.toString(16).padStart(2, '0')).join('');

function readTarget(raw: unknown): PushTarget | null {
  const s = raw as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const [endpoint, p256dh, auth] = [s?.endpoint, s?.keys?.p256dh, s?.keys?.auth];
  if (typeof endpoint !== 'string' || endpoint.length > 1000 || typeof p256dh !== 'string' || typeof auth !== 'string' || !URL.canParse(endpoint)) return null;
  const url = new URL(endpoint);
  if (url.protocol !== 'https:' || url.port || !SERVICES.test(url.hostname)) return null;
  try {
    return fromUrl(p256dh).length === 65 && fromUrl(auth).length === 16 ? { endpoint, p256dh, auth } : null;
  } catch {
    return null;
  }
}

const vapid = (env: Env): VapidKeys => ({ publicKey: env.VAPID_PUBLIC, privateKey: JSON.parse(env.VAPID_PRIVATE) as JsonWebKey });

export async function handle(request: Request, env: Env, now = Date.now(), go: typeof fetch = fetch): Promise<Response> {
  const origin = request.headers.get('Origin') ?? '';
  const known = [...ORIGINS, ...(env.ORIGINS ?? '').split(',').filter(Boolean)].includes(origin);
  const headers: Record<string, string> = { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', Vary: 'Origin', ...(known ? { 'Access-Control-Allow-Origin': origin, 'Access-Control-Allow-Methods': 'POST, OPTIONS', 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Max-Age': '86400' } : {}) };
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers });
  const path = new URL(request.url).pathname;
  if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
  if (request.method === 'GET' && path === '/health') return reply(200, { ok: true, key: env.VAPID_PUBLIC });
  if (request.method !== 'POST' || !known) return reply(403, { error: 'forbidden' });
  try {
    const raw = await request.text();
    if (raw.length > 6000) return reply(413, { error: 'too_big' });
    const body = JSON.parse(raw) as { sub?: unknown; wakes?: unknown };
    const target = readTarget(body.sub);
    if (!target) return reply(400, { error: 'bad_request' });
    const id = await hex(target.endpoint);
    if (path === '/plan') {
      const wakes = [...new Set((Array.isArray(body.wakes) ? body.wakes : []).filter((x): x is number => Number.isInteger(x) && x > now - 60_000 && x < now + AHEAD))].sort((a, b) => a - b).slice(0, MAX_WAKES);
      await env.DB.batch([
        env.DB.prepare('INSERT INTO subs (id, endpoint, p256dh, auth, seen) VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT (id) DO UPDATE SET p256dh = ?3, auth = ?4, seen = ?5').bind(id, target.endpoint, target.p256dh, target.auth, now),
        env.DB.prepare('DELETE FROM wakes WHERE sub = ?1').bind(id),
        ...wakes.map((at) => env.DB.prepare('INSERT OR IGNORE INTO wakes (sub, at) VALUES (?1, ?2)').bind(id, at))
      ]);
      return reply(200, { planned: wakes.length });
    }
    if (path === '/forget') {
      await env.DB.batch([env.DB.prepare('DELETE FROM wakes WHERE sub = ?1').bind(id), env.DB.prepare('DELETE FROM subs WHERE id = ?1').bind(id)]);
      return reply(200, { gone: true });
    }
    if (path === '/try') {
      // Only an address that has planned before.
      const row = await env.DB.prepare('SELECT seen FROM subs WHERE id = ?1').bind(id).first<{ seen: number }>();
      if (!row) return reply(404, { error: 'unknown' });
      const status = await sendPush(target, FALLBACK, vapid(env), APP, now, go);
      return reply(status < 300 ? 200 : 502, { status });
    }
    return reply(404, { error: 'not_found' });
  } catch {
    return reply(400, { error: 'bad_request' });
  }
}

/** Every minute: wakes whoever is due. */
export async function round(env: Env, now = Date.now(), go: typeof fetch = fetch): Promise<number> {
  const { results: due } = await env.DB.prepare('SELECT DISTINCT s.id, s.endpoint, s.p256dh, s.auth FROM wakes w JOIN subs s ON s.id = w.sub WHERE w.at <= ?1 LIMIT ?2').bind(now, ROUND).all<PushTarget & { id: string }>();
  // Struck off first: a slow round must not wake anyone twice.
  if (due.length > 0) await env.DB.batch(due.map((d) => env.DB.prepare('DELETE FROM wakes WHERE sub = ?1 AND at <= ?2').bind(d.id, now)));
  const keys = vapid(env);
  const gone: string[] = [];
  for (let i = 0; i < due.length; i += 20) {
    await Promise.all(due.slice(i, i + 20).map(async (d) => {
      const status = await sendPush(d, FALLBACK, keys, APP, now, go).catch(() => 0);
      if (status === 404 || status === 410) gone.push(d.id);
    }));
  }
  const old = Math.floor(now / 60_000) % 60 === 0 ? [env.DB.prepare('DELETE FROM wakes WHERE sub IN (SELECT id FROM subs WHERE seen < ?1)').bind(now - FORGET), env.DB.prepare('DELETE FROM subs WHERE seen < ?1').bind(now - FORGET), env.DB.prepare('DELETE FROM wakes WHERE at < ?1').bind(now - DAY)] : [];
  const drop = gone.flatMap((id) => [env.DB.prepare('DELETE FROM wakes WHERE sub = ?1').bind(id), env.DB.prepare('DELETE FROM subs WHERE id = ?1').bind(id)]);
  if (old.length + drop.length > 0) await env.DB.batch([...old, ...drop]);
  return due.length;
}

export default {
  fetch: (request: Request, env: Env) => handle(request, env),
  scheduled: (_event: unknown, env: Env, ctx: { waitUntil(p: Promise<unknown>): void }) => ctx.waitUntil(round(env))
};
