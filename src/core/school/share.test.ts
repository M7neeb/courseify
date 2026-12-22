import { test } from 'node:test';
import assert from 'node:assert/strict';
import type { SchoolLogin } from './connect.ts';
import { joinLogins, lockLogins, mergeLocked, mergeShared, newCode, oneHoliday, readCode, readLocked, readShared, unique, unlockLogins } from './share.ts';

const now = new Date('2026-12-22T12:00:00.000Z');
const untis: SchoolLogin = { id: 'a', app: 'untis', name: 'BK Nord', server: 'erato.webuntis.com', school: 'bk-nord', user: 'max.mustermann', key: 'GEZDGNBVGY3TQOJQ' };
const link: SchoolLogin = { id: 'b', app: 'link', name: 'x', url: 'https://x.de/a.ics', lessons: true };
const data = (day: string) => ({ lessons: [{ day, start: '07:45', end: '09:15', subject: 'ET', room: '1' }], tasks: [], events: [] });

test('codes are long, different each time and survive being typed by hand', () => {
  const codes = new Set(Array.from({ length: 200 }, newCode));
  assert.equal(codes.size, 200);
  for (const c of codes) assert.match(c, /^([A-HJKMNP-TV-Z2-9]{4}-){3}[A-HJKMNP-TV-Z2-9]{4}$/);
  assert.equal(readCode(' abcd efgh-jkmn pqrs '), 'ABCDEFGHJKMNPQRS');
  for (const bad of ['', 'ABCD', 'ABCD-EFGH-JKMN-PQR0', 'ABCD-EFGH-JKMN-PQRS-2']) assert.equal(readCode(bad), null);
});

test('only the right code opens the box, and nothing in it can be read or changed without it', async () => {
  const code = newCode();
  const box = await lockLogins([untis, link], code, now);
  const seen = JSON.stringify(box) + atob(box.box);
  for (const secret of [untis.key, 'max.mustermann', 'bk-nord', 'x.de/a.ics', code, readCode(code)!]) assert.ok(!seen.includes(secret as string));
  assert.deepEqual(await unlockLogins(box, code.toLowerCase()), [untis, link]);
  assert.equal(await unlockLogins(box, newCode()), null);
  assert.equal(await unlockLogins(box, 'nonsense'), null);
  const bytes = atob(box.box);
  assert.equal(await unlockLogins({ ...box, box: btoa(String.fromCharCode(bytes.charCodeAt(0) ^ 1) + bytes.slice(1)) }, code), null);
  const again = await lockLogins([untis, link], code, now);
  assert.notEqual(again.box, box.box);
});

test('the newer box counts, also an empty one', () => {
  const box = (at: string, text = 'x') => ({ at, salt: '', iv: '', box: text });
  const old = box('2026-12-20');
  const taken = box('2026-12-21', '');
  assert.equal(mergeLocked(old, taken), taken);
  assert.equal(mergeLocked(taken, old), taken);
  assert.equal(mergeLocked(null, old), old);
  assert.equal(mergeLocked(old, null), old);
  assert.equal(readLocked({ at: 'x', box: 1 }), null);
});

test('lessons: the last fetch counts, and a disconnected app does not come back', () => {
  const a = { one: { at: '2026-12-20', data: data('2026-12-20') }, gone: { at: '2026-12-20', data: data('2026-12-20') } };
  const b = { one: { at: '2026-12-21', data: data('2026-12-21') }, two: { at: '2026-12-21', data: data('2026-12-21') } };
  const merged = mergeShared(a, b, { 'school:gone': '2026-12-21' });
  assert.deepEqual(Object.keys(merged).sort(), ['one', 'two']);
  assert.equal(merged.one!.at, '2026-12-21');
  assert.deepEqual(mergeShared(b, a, { 'school:gone': '2026-12-21' }), merged);
  assert.deepEqual(readShared({ x: null, y: { at: 1 }, one: { ...a.one, problem: 'login' } }), { one: a.one });
});

test('the same school connected on both devices is there once', () => {
  assert.deepEqual(joinLogins([{ ...untis, id: 'mine', user: 'Max.Mustermann' }, link], [untis]).map((l) => l.id), ['a', 'b']);
  assert.equal(unique([...data('d').lessons, ...data('d').lessons], (l) => l.day + l.start).length, 1);
});

test('holidays that two apps know are there once', () => {
  const h = (id: string, title: string, day: string, end?: string) => ({ id, title, day, ...(end ? { end } : {}), free: true });
  const all = [h('untis-1', 'Weihnachtsferien', '2026-12-23', '2027-01-06'), h('iserv-1', 'Weihnachtsferien NRW', '2026-12-23', '2027-01-06'), h('iserv-2', 'Neujahr', '2027-01-01'), h('untis-3', 'Rosenmontag', '2027-02-08'), h('iserv-3', 'Beweglicher Ferientag', '2027-02-08'), { id: 'x', title: 'Elternabend', day: '2027-01-01' }];
  assert.deepEqual(oneHoliday(all).map((e) => e.id), ['untis-1', 'iserv-2', 'untis-3', 'x']);
  assert.deepEqual(oneHoliday([h('iserv-1', 'Weihnachtsferien', '2026-12-24', '2027-01-06'), h('untis-1', 'Weihnachtsferien', '2026-12-23', '2027-01-06')]).map((e) => e.id), ['untis-1']);
});
