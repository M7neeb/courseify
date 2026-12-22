import { test } from 'node:test';
import assert from 'node:assert/strict';
import { memoryDb } from '../leaderboard/memoryDb.ts';
import { FALLBACK, handle, round, type Env } from './worker.ts';
import { fromUrl, seal, toUrl, vapidHeader } from './webPush.ts';

const APP = 'https://m7neeb.github.io';
const NOW = Date.parse('2026-12-22T18:00:00Z');
const curve = { name: 'ECDH', namedCurve: 'P-256' };

async function setup() {
  const pair = (await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])) as CryptoKeyPair;
  const env: Env = { DB: memoryDb(new URL('./schema.sql', import.meta.url)), VAPID_PUBLIC: toUrl(new Uint8Array((await crypto.subtle.exportKey('raw', pair.publicKey)) as ArrayBuffer)), VAPID_PRIVATE: JSON.stringify(await crypto.subtle.exportKey('jwk', pair.privateKey)) };
  const browser = (await crypto.subtle.generateKey(curve, true, ['deriveBits'])) as CryptoKeyPair;
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const p256dh = toUrl(new Uint8Array((await crypto.subtle.exportKey('raw', browser.publicKey)) as ArrayBuffer));
  const sub = (n: number, host = 'fcm.googleapis.com') => ({ endpoint: `https://${host}/fcm/send/${n}`, keys: { p256dh, auth: toUrl(auth) } });
  const sent: { url: string; init: RequestInit }[] = [];
  let status = 201;
  const go = (async (url: string, init: RequestInit) => (sent.push({ url, init }), new Response(null, { status }))) as unknown as typeof fetch;
  const post = async (path: string, body: unknown, origin = APP) => {
    const r = await handle(new Request(`https://push.test${path}`, { method: 'POST', headers: { Origin: origin }, body: JSON.stringify(body) }), env, NOW, go);
    return { status: r.status, body: (await r.json()) as any };
  };
  return { env, pair, browser, auth, p256dh, sub, sent, go, post, answer: (s: number) => (status = s) };
}

test('the envelope opens in the browser it is for, and says what was put in', async () => {
  const { browser, auth, p256dh } = await setup();
  const box = await seal('Hallo Köln', { endpoint: '', p256dh, auth: toUrl(auth) });
  // What a browser does with it, step by step (RFC 8291).
  const [salt, from] = [box.slice(0, 16), box.slice(21, 86)];
  assert.deepEqual([...box.slice(16, 21)], [0, 0, 16, 0, 65]);
  const bits = async (secret: Uint8Array<ArrayBuffer>, s: Uint8Array<ArrayBuffer>, info: Uint8Array<ArrayBuffer>, n: number) => new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt: s, info }, await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']), n * 8));
  const enc = (s: string) => new TextEncoder().encode(s);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: await crypto.subtle.importKey('raw', from, curve, false, []) }, browser.privateKey, 256));
  const ikm = await bits(shared, auth, new Uint8Array([...enc('WebPush: info\0'), ...fromUrl(p256dh), ...from]), 32);
  const key = await crypto.subtle.importKey('raw', await bits(ikm, salt, enc('Content-Encoding: aes128gcm\0'), 16), 'AES-GCM', false, ['decrypt']);
  const open = new Uint8Array(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: await bits(ikm, salt, enc('Content-Encoding: nonce\0'), 12) }, key, box.slice(86)));
  assert.equal(open.at(-1), 2);
  assert.equal(new TextDecoder().decode(open.slice(0, -1)), 'Hallo Köln');
});

test('the known example of the standard gives the known bytes (RFC 8291, appendix A)', async () => {
  const secret = 'yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw';
  const pub = fromUrl('BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8');
  const jwk = { kty: 'EC', crv: 'P-256', x: toUrl(pub.slice(1, 33)), y: toUrl(pub.slice(33)) };
  const own = { publicKey: await crypto.subtle.importKey('jwk', jwk, curve, true, []), privateKey: await crypto.subtle.importKey('jwk', { ...jwk, d: secret }, curve, true, ['deriveBits']) } as CryptoKeyPair;
  const box = await seal('When I grow up, I want to be a watermelon', { endpoint: '', p256dh: 'BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4', auth: 'BTBZMqHH6r4Tts7J_aSIgg' }, own, fromUrl('DGv6ra1nlYgDCS1FRnbzlw'));
  assert.equal(toUrl(box), 'DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN');
});

test('the signature belongs to the key and names the push service', async () => {
  const { env, pair } = await setup();
  const head = await vapidHeader('https://web.push.apple.com/abc', { publicKey: env.VAPID_PUBLIC, privateKey: JSON.parse(env.VAPID_PRIVATE) }, 'https://x.de', NOW);
  const [, jwt] = /^vapid t=([^,]+), k=/.exec(head)!;
  const [h, p, s] = jwt!.split('.');
  assert.ok(await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, pair.publicKey, fromUrl(s!), new TextEncoder().encode(`${h}.${p}`)));
  const said = JSON.parse(atob(p!));
  assert.deepEqual([said.aud, said.exp - NOW / 1000], ['https://web.push.apple.com', 43200]);
});

test('a plan wakes each browser once at its time, a new plan replaces the old one', async () => {
  const s = await setup();
  const min = 60_000;
  assert.deepEqual((await s.post('/plan', { sub: s.sub(1), wakes: [NOW + min, NOW + min, NOW + 5 * min, NOW - 9 * min, NOW + 99 * 86_400_000, 'x'] })).body, { planned: 2 });
  await s.post('/plan', { sub: s.sub(2), wakes: [NOW + min] });
  assert.equal(await round(s.env, NOW, s.go), 0);
  assert.equal(await round(s.env, NOW + min, s.go), 2);
  assert.equal(await round(s.env, NOW + 2 * min, s.go), 0);
  await s.post('/plan', { sub: s.sub(1), wakes: [] });
  assert.equal(await round(s.env, NOW + 6 * min, s.go), 0);
  assert.equal(s.sent.length, 2);
  const h = s.sent[0]!.init.headers as Record<string, string>;
  assert.deepEqual([h['Content-Encoding'], h.TTL], ['aes128gcm', '3600']);
  assert.equal(JSON.parse(FALLBACK).mutable, true);
  // Nothing about anyone in it, and nothing in the database but addresses and times.
  assert.ok(!/school|lesson|name/i.test(FALLBACK));
});

test('an address that is gone is forgotten, also one nobody used for two months', async () => {
  const s = await setup();
  const count = async () => (await s.env.DB.prepare('SELECT COUNT(*) n FROM subs').first<{ n: number }>())!.n;
  await s.post('/plan', { sub: s.sub(1), wakes: [NOW + 1] });
  s.answer(410);
  await round(s.env, NOW + 60_000, s.go);
  assert.equal(await count(), 0);
  await s.post('/plan', { sub: s.sub(2), wakes: [] });
  await round(s.env, NOW + 61 * 86_400_000, s.go);
  assert.equal(await count(), 0);
  await s.post('/plan', { sub: s.sub(3), wakes: [NOW + 5] });
  assert.deepEqual((await s.post('/forget', { sub: s.sub(3) })).body, { gone: true });
  assert.equal(await count(), 0);
});

test('only the app may plan, and only real push services are written to', async () => {
  const s = await setup();
  assert.equal((await s.post('/plan', { sub: s.sub(1), wakes: [] }, 'https://evil.example')).status, 403);
  for (const host of ['evil.example', 'fcm.googleapis.com.evil.example', '127.0.0.1', 'localhost']) assert.equal((await s.post('/plan', { sub: s.sub(1, host), wakes: [] })).status, 400, host);
  assert.equal((await s.post('/plan', { sub: s.sub(1, 'web.push.apple.com'), wakes: [] })).status, 200);
  assert.equal((await s.post('/try', { sub: s.sub(9) })).status, 404);
  assert.equal((await s.post('/try', { sub: s.sub(1, 'web.push.apple.com') })).status, 200);
  assert.equal((await s.post('/plan', { sub: { endpoint: 'x' } })).status, 400);
  assert.equal(s.sent.length, 1);
});
