import { test } from 'node:test';
import assert from 'node:assert/strict';
import { colorFor, handle, type Env } from './worker.ts';
import { memoryDb } from './memoryDb.ts';

const APP = 'https://m7neeb.github.io';
const NOW = new Date('2026-12-16T12:00:00Z'); // a Wednesday; the week began 2026-12-14
const KEY = 'k'.repeat(40);

function server(now = NOW) {
  const env: Env = { DB: memoryDb() };
  let ip = 0;
  const call = async (method: string, path: string, data?: unknown, auth?: string, extra: Record<string, string> = {}) => {
    const headers: Record<string, string> = { Origin: APP, 'Content-Type': 'application/json', 'CF-Connecting-IP': `10.0.0.${ip++}`, ...extra };
    if (auth) headers.Authorization = `Bearer ${auth}`;
    const res = await handle(new Request('https://lb.test' + path, { method, headers, ...(data !== undefined ? { body: JSON.stringify(data) } : {}) }), env, now);
    return { status: res.status, body: (await res.json().catch(() => null)) as any, headers: res.headers };
  };
  const join = async (name: string, key = KEY) => {
    const r = await call('POST', '/players', { name, key });
    assert.equal(r.status, 200, JSON.stringify(r.body));
    return { ...r.body, auth: `${r.body.id}.${key}` };
  };
  const send = (auth: string, results: unknown[]) => call('POST', '/results', { results }, auth);
  return { env, call, join, send };
}

const res = (id: string, board: string, value: number, at: string, detail?: object) => ({ id, board, value, at, ...(detail ? { detail } : {}) });

test('joining gives a name with a tag; the same name gets another tag; bad names are refused', async () => {
  const s = server();
  const a = await s.join('Muneeb');
  const b = await s.join('muneeb');
  assert.match(a.tag, /^\d{4}$/);
  assert.notEqual(a.tag, b.tag);
  assert.equal((await s.call('POST', '/players', { name: 'fuck off', key: KEY })).body.error, 'name_blocked');
  assert.equal((await s.call('POST', '/players', { name: 'ab', key: KEY })).body.error, 'name_short');
  assert.equal((await s.call('POST', '/players', { name: 'Max', key: 'short' })).status, 400);
});

test('writes need the right key and the app\'s own origin', async () => {
  const s = server();
  const a = await s.join('Ada');
  assert.equal((await s.send(`${a.id}.${'x'.repeat(40)}`, [])).status, 401);
  assert.equal((await s.send('nobody.' + KEY, [])).status, 401);
  assert.equal((await s.call('POST', '/results', { results: [] }, a.auth, { Origin: 'https://evil.example' })).status, 403);
  assert.equal((await s.send(a.auth, [])).status, 200);
  // A copy of the app under test can look, but not put anyone on the board.
  const local = { Origin: 'http://localhost:4173' };
  assert.equal((await s.call('POST', '/players', { name: 'QQQQ', key: KEY }, undefined, local)).status, 403);
  assert.equal((await s.call('GET', '/boards/2048', undefined, undefined, local)).headers.get('Access-Control-Allow-Origin'), local.Origin);
  // Reading works from anywhere.
  assert.equal((await s.call('GET', '/boards/2048', undefined, undefined, { Origin: '' })).status, 200);
});

test('results are checked; a result sent twice is stored once', async () => {
  const s = server();
  const a = await s.join('Ada');
  const r = await s.send(a.auth, [
    res('r1', '2048', 2048, '2026-12-15T10:00:00Z'),
    res('r1', '2048', 2048, '2026-12-15T10:00:00Z'),
    res('r2', 'nope', 5, '2026-12-15T10:00:00Z'),
    res('r3', 'chess.rapid', 99999, '2026-12-15T10:00:00Z'),
    res('r4', '2048', 64, '2030-01-01T00:00:00Z'),
    res('r5', '2048', 64, '2026-12-15T10:00:00Z', { a: 'x'.repeat(41) })
  ]);
  assert.deepEqual(r.body.refused, ['r2', 'r3', 'r4', 'r5']);
  assert.equal((await s.send(a.auth, [res('r1', '2048', 2048, '2026-12-15T10:00:00Z')])).status, 200);
  const board = (await s.call('GET', '/boards/2048')).body;
  assert.equal(board.total, 1);
  assert.equal(board.entries[0].value, 2048);
});

test('rating boards: the latest rating counts, this week shows who played this week, with the change', async () => {
  const s = server();
  const a = await s.join('Ada');
  const b = await s.join('Bob');
  await s.send(a.auth, [res('1', 'chess.rapid', 900, '2026-12-10T10:00:00Z'), res('2', 'chess.rapid', 880, '2026-12-15T10:00:00Z')]);
  await s.send(b.auth, [res('1', 'chess.rapid', 850, '2026-12-01T10:00:00Z')]);
  const all = (await s.call('GET', '/boards/chess.rapid?period=all')).body;
  assert.deepEqual(all.entries.map((e: any) => [e.name, e.value, e.rank]), [['Ada', 880, 1], ['Bob', 850, 2]]);
  const week = (await s.call('GET', `/boards/chess.rapid?period=week&me=${a.id}`)).body;
  assert.deepEqual(week.entries.map((e: any) => [e.name, e.change]), [['Ada', -20]]);
  assert.equal(week.me.rank, 1);
  assert.equal(week.week, '2026-12-14T00:00:00.000Z');
});

test('best-of boards: highest score, lowest time, wins added up, equal values share a place', async () => {
  const s = server();
  const a = await s.join('Ada');
  const b = await s.join('Bob');
  await s.send(a.auth, [res('1', 'mines.easy', 40000, '2026-12-15T10:00:00Z'), res('2', 'mines.easy', 30000, '2026-12-02T10:00:00Z'), res('3', 'five', 1, '2026-12-15T10:00:00Z'), res('4', 'five', 1, '2026-12-16T10:00:00Z')]);
  await s.send(b.auth, [res('1', 'mines.easy', 35000, '2026-12-15T11:00:00Z'), res('2', 'five', 2, '2026-12-15T09:00:00Z')]);
  const all = (await s.call('GET', '/boards/mines.easy')).body.entries;
  assert.deepEqual(all.map((e: any) => [e.name, e.value]), [['Ada', 30000], ['Bob', 35000]]);
  const week = (await s.call('GET', '/boards/mines.easy?period=week')).body.entries;
  assert.deepEqual(week.map((e: any) => [e.name, e.value]), [['Bob', 35000], ['Ada', 40000]]);
  const five = (await s.call('GET', '/boards/five?period=week')).body.entries;
  assert.deepEqual(five.map((e: any) => [e.name, e.value, e.rank]), [['Bob', 2, 1], ['Ada', 2, 1]]);
});

test('the whole-chess board takes each player\'s best speed', async () => {
  const s = server();
  const a = await s.join('Ada');
  const b = await s.join('Bob');
  await s.send(a.auth, [res('1', 'chess.rapid', 900, '2026-12-15T10:00:00Z'), res('2', 'chess.blitz', 1100, '2026-12-01T10:00:00Z')]);
  await s.send(b.auth, [res('1', 'chess.bullet', 1000, '2026-12-15T10:00:00Z')]);
  const all = (await s.call('GET', '/boards/chess')).body.entries;
  assert.deepEqual(all.map((e: any) => [e.name, e.value, e.speed]), [['Ada', 1100, 'blitz'], ['Bob', 1000, 'bullet']]);
  const week = (await s.call('GET', '/boards/chess?period=week')).body.entries;
  assert.deepEqual(week.map((e: any) => [e.name, e.value, e.speed]), [['Bob', 1000, 'bullet'], ['Ada', 900, 'rapid']]);
  assert.equal((await s.call('GET', '/boards/chess.blitz?period=week')).body.total, 0);
  assert.equal((await s.call('GET', '/boards/sudoku.daily')).status, 404);
});

test('a profile shows ratings, bests, stats, achievements and recent games; hiding and deleting work', async () => {
  const s = server();
  const a = await s.join('Ada');
  await s.send(a.auth, [
    res('seed', 'chess.rapid', 850, '2026-12-01T10:00:00Z'),
    res('g1', 'chess.rapid', 862, '2026-12-15T10:00:00Z', { bot: 'Pip', elo: 250, result: 'won', change: 12 }),
    res('m', 'mines.easy', 41000, '2025-01-01T00:00:00Z')
  ]);
  const patched = await s.call('PATCH', '/me', { bio: 'Hi there', color: '#3366AA', stats: { chess: { games: 3 } }, achievements: { 'first-win': '2026-12-15T10:00:00Z' } }, a.auth);
  assert.equal(patched.status, 200);
  assert.equal(patched.body.color, '#3366aa');
  assert.equal((await s.call('PATCH', '/me', { bio: 'what a bitch' }, a.auth)).body.error, 'bio_blocked');
  assert.equal((await s.call('PATCH', '/me', { stats: { chess: { games: -1 } } }, a.auth)).status, 400);
  const p = (await s.call('GET', `/players/${a.id}`)).body;
  assert.equal(p.ratings['chess.rapid'].value, 862);
  assert.equal(p.ratings['chess.rapid'].change, 12);
  assert.equal(p.bests['mines.easy'].value, 41000);
  assert.deepEqual(p.stats, { chess: { games: 3 } });
  assert.equal(p.recent.length, 1);
  assert.equal(p.recent[0].detail.bot, 'Pip');
  assert.equal((await s.call('GET', '/recent')).body.entries[0].player.name, 'Ada');
  // Hidden: off every board and the profile, but the results stay for when they come back.
  await s.call('PATCH', '/me', { hidden: true }, a.auth);
  assert.equal((await s.call('GET', '/boards/chess.rapid')).body.total, 0);
  assert.equal((await s.call('GET', `/players/${a.id}`)).status, 404);
  assert.equal((await s.call('GET', '/recent')).body.entries.length, 0);
  await s.call('PATCH', '/me', { hidden: false }, a.auth);
  assert.equal((await s.call('GET', '/boards/chess.rapid')).body.total, 1);
  // Renaming keeps the tag when it is free.
  const renamed = (await s.call('PATCH', '/me', { name: 'Ada L' }, a.auth)).body;
  assert.equal(renamed.name, 'Ada L');
  assert.equal(renamed.tag, a.tag);
  assert.equal((await s.call('PATCH', '/me', { name: 'ADA L' }, a.auth)).body.tag, a.tag);
  // A name taken with that tag gets a new tag.
  const b = await s.join('Bob');
  const taken = (await s.call('PATCH', '/me', { name: 'Bob' }, a.auth)).body;
  assert.notEqual(taken.tag, b.tag);
  assert.equal((await s.call('DELETE', '/me', undefined, a.auth)).body.deleted, true);
  assert.equal((await s.call('GET', '/boards/chess.rapid')).body.total, 0);
  assert.equal((await s.send(a.auth, [])).status, 401);
});

test('too many joins from one address are slowed down', async () => {
  const s = server();
  const statuses: number[] = [];
  for (let i = 0; i < 7; i++) statuses.push((await s.call('POST', '/players', { name: 'Same' + i, key: KEY }, undefined, { 'CF-Connecting-IP': '1.2.3.4' })).status);
  assert.deepEqual(statuses, [200, 200, 200, 200, 200, 429, 429]);
});

test('the browser may ask first (CORS)', async () => {
  const s = server();
  const r = await handle(new Request('https://lb.test/results', { method: 'OPTIONS', headers: { Origin: 'http://localhost:4173' } }), s.env, NOW);
  assert.equal(r.status, 204);
  assert.equal(r.headers.get('Access-Control-Allow-Origin'), 'http://localhost:4173');
  assert.match(r.headers.get('Access-Control-Allow-Methods')!, /PATCH/);
});

test('a player without a chosen colour gets one from the set, picked by id; a chosen colour is kept', async () => {
  const { join, call } = server();
  const plain = await join('Plain');
  assert.equal(plain.color, colorFor(plain.id));
  assert.notEqual(colorFor('aaaaaaaaaaaa'), colorFor('aaaaaaaaaaab'));
  const r = await call('POST', '/players', { name: 'Picked', key: 'p'.repeat(40), color: '#AA1122' });
  assert.equal(r.body.color, '#aa1122');
});

test('two accounts of one person become one: every result once, the other name gone', async () => {
  const s = server();
  const pc = await s.join('Muneeb');
  const phone = await s.join('Muneeb', 'p'.repeat(40));
  const other = await s.join('Ngg', 'o'.repeat(40));
  await s.send(pc.auth, [res('seed-2048', '2048', 6124, '2026-10-01T00:00:00Z'), res('g1', '2048', 6616, '2026-12-15T10:00:00Z'), res('seed-mines.easy', 'mines.easy', 90_000, '2026-10-01T00:00:00Z')]);
  await s.send(phone.auth, [res('seed-2048', '2048', 7000, '2026-10-01T00:00:00Z'), res('g1', '2048', 6616, '2026-12-15T10:00:00Z'), res('g2', 'mines.easy', 60_000, '2026-12-15T11:00:00Z'), res('seed-mines.easy', 'mines.easy', 95_000, '2026-10-01T00:00:00Z')]);
  await s.send(other.auth, [res('x', '2048', 1304, '2026-12-15T10:00:00Z')]);
  const merge = (auth: string, id: string, key: string) => s.call('POST', '/me/merge', { id, key }, auth);
  // Nobody can take over an account without its key.
  assert.equal((await merge(pc.auth, other.id, 'p'.repeat(40))).status, 403);
  assert.equal((await merge(pc.auth, pc.id, KEY)).status, 400);
  assert.deepEqual((await merge(pc.auth, phone.id, 'p'.repeat(40))).body, { merged: true });
  const board = (await s.call('GET', '/boards/2048')).body;
  assert.deepEqual(board.entries.map((e: any) => [e.name, e.tag, e.value]), [['Muneeb', pc.tag, 7000], ['Ngg', other.tag, 1304]]);
  assert.equal((await s.call('GET', '/boards/mines.easy')).body.entries[0].value, 60_000);
  assert.equal((await s.call('GET', `/players/${phone.id}`)).status, 404);
  // The second device asks for the same thing a little later.
  assert.deepEqual((await merge(pc.auth, phone.id, 'p'.repeat(40))).body, { merged: false });
  assert.equal((await s.send(phone.auth, [])).status, 401);
});

test('won words are not counted twice when two accounts become one', async () => {
  const s = server();
  const a = await s.join('Ada');
  const b = await s.join('Ada', 'b'.repeat(40));
  await s.send(a.auth, [res('seed-five', 'five', 5, '2026-10-01T00:00:00Z'), res('w9', 'five', 1, '2026-12-16T12:05:00Z')]);
  await s.send(b.auth, [res('seed-five', 'five', 3, '2026-10-01T00:00:00Z'), res('w4', 'five', 1, '2026-12-15T10:00:00Z'), res('w5', 'five', 1, '2026-12-15T11:00:00Z')]);
  await s.call('POST', '/me/merge', { id: b.id, key: 'b'.repeat(40) }, a.auth);
  assert.equal((await s.call('GET', '/boards/five')).body.entries[0].value, 6);
});
