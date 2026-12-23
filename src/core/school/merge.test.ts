import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeImport } from '../import.ts';
import { readTasks } from '../homework.ts';
import { USERDATA_SCHEMA_VERSION } from '../types.ts';
import { fetchSchool, findSchools, untisKey, type SchoolLogin } from './connect.ts';
import { lessonsAt, readData, readPrivate, takeMarks, takeTasks } from './merge.ts';
import { readShared } from './share.ts';
import { SchoolError, type SchoolTask } from './types.ts';

const TODAY = '2026-12-22';
const now = new Date('2026-12-22T12:00:00.000Z');
const later = new Date('2026-12-23T12:00:00.000Z');
const hw = (id: string, more: Partial<SchoolTask> = {}): SchoolTask => ({ id, kind: 'homework', subject: 'Mathe', text: 'S. 43', due: '2026-12-24', ...more });

test('new homework comes in once; old and deleted ones stay away', () => {
  const first = takeTasks([], [hw('a'), hw('old', { due: '2026-12-21' }), hw('gone'), hw('a')], [], 'untis', { 'task:gone': '2026-12-20T00:00:00.000Z' }, TODAY, now);
  assert.deepEqual(first.map((t) => [t.id, t.from]), [['a', 'untis']]);
  assert.deepEqual(takeTasks(first, [hw('a')], [hw('a')], 'untis', {}, TODAY, later), first);
});

test('what the school moves is moved, what the learner changed or planned stays', () => {
  const [task] = takeTasks([], [hw('a', { kind: 'test' })], [], 'untis', {}, TODAY, now);
  const mine = { ...task!, text: 'My own words', study: { courseId: 'c', moduleIds: ['m'] } };
  // Nothing new at school: the learner's words stay.
  assert.deepEqual(takeTasks([mine], [hw('a', { kind: 'test' })], [hw('a', { kind: 'test' })], 'untis', {}, TODAY, later), [mine]);
  const [moved] = takeTasks([mine], [hw('a', { kind: 'test', due: '2027-01-15' })], [hw('a', { kind: 'test' })], 'untis', {}, TODAY, later);
  assert.deepEqual([moved!.due, moved!.text, moved!.study, moved!.changedAt], ['2027-01-15', 'My own words', mine.study, later.toISOString()]);
});

test('ticked off at school ticks it here, but opening it again here stays', () => {
  const open = takeTasks([], [hw('a')], [], 'untis', {}, TODAY, now);
  const [done] = takeTasks(open, [hw('a', { done: true })], [hw('a')], 'untis', {}, TODAY, later);
  assert.ok(done!.done);
  const { done: _, ...again } = done!;
  assert.deepEqual(takeTasks([again], [hw('a', { done: true })], [hw('a', { done: true })], 'untis', {}, TODAY, later), [again]);
});

test('where a task came from survives saving and a backup, and the sign-in is never in one', () => {
  const [task] = takeTasks([], [hw('a')], [], 'moodle', {}, TODAY, now);
  assert.deepEqual(readTasks([task]), [task]);
  assert.equal(readTasks([{ ...task, from: 'elsewhere' }])[0]!.from, undefined);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], tasks: [task], schoolLogins: [{ id: 'x', password: 'p' }] }));
  assert.ok(backup.kind === 'backup');
  assert.deepEqual(backup.backup.tasks, [task]);
  assert.ok(!JSON.stringify(backup.backup).includes('password'));
});

test('a day off inside the timetable is free, a day beyond it is unknown', () => {
  const l = (day: string) => ({ day, start: '08:00', end: '09:30', subject: 'M', room: '' });
  const all = [l('2026-12-21'), l('2027-01-07')];
  assert.equal(lessonsAt(all, '2026-12-21')!.length, 1);
  assert.deepEqual(lessonsAt(all, '2026-12-24'), []);
  assert.deepEqual(lessonsAt(all, '2027-01-08'), []);
  assert.equal(lessonsAt(all, '2027-01-11'), null);
  assert.equal(lessonsAt([], '2026-12-21'), null);
});

test('damaged saved data is dropped piece by piece', () => {
  assert.equal(readData(null), null);
  assert.equal(readData({ lessons: [] }), null);
  assert.deepEqual(readData({ lessons: [null, { day: 'x' }], tasks: [hw('a'), 3], events: [{ id: 'e', title: 't', day: TODAY }] }), { lessons: [], tasks: [hw('a')], events: [{ id: 'e', title: 't', day: TODAY }] });
});

test('Untis is sent a code and never the key; problems keep their name', async () => {
  const login: SchoolLogin = { id: '1', name: 'BK', app: 'untis', server: 'a.webuntis.com', school: 's', user: 'max', key: 'GEZDGNBVGY3TQOJQ' };
  let sent = '';
  const go = ((_: string, init: RequestInit) => { sent = String(init.body); return Promise.resolve(new Response('{"lessons":[],"tasks":[],"events":[]}')); }) as unknown as typeof fetch;
  await fetchSchool(login, now, TODAY, go);
  assert.match(JSON.parse(sent).code, /^\d{6}$/);
  assert.ok(!sent.includes(login.key));
  const failing = (status: number, body: string) => (() => Promise.resolve(new Response(body, { status }))) as unknown as typeof fetch;
  const code = (p: Promise<unknown>) => p.then(() => '', (e: SchoolError) => e.code);
  assert.equal(await code(untisKey('a', 's', 'u', 'p', failing(401, '{"error":"login"}'))), 'login');
  assert.equal(await code(untisKey('a', 's', 'u', 'p', failing(404, '<html>'))), 'relay');
  assert.equal(await code(untisKey('a', 's', 'u', 'p', (() => Promise.reject(new TypeError())) as unknown as typeof fetch)), 'unreachable');
});

test('a mark the school has entered comes in once, and stays away when it was deleted or typed in before', () => {
  const back = [hw('t', { kind: 'test', mark: '2+' }), hw('p', { kind: 'test', subject: 'IT', mark: '11' }), hw('none', { kind: 'test' }), hw('odd', { kind: 'test', subject: 'Bio', mark: 'ill' })];
  const first = takeMarks([], back, {}, now);
  assert.deepEqual(first.map((m) => [m.id, m.value, m.scale, m.test]), [['t-mark', 1.7, 'marks', 't'], ['p-mark', 11, 'points', 'p']]);
  assert.deepEqual(takeMarks(first, back, {}, later), first);
  assert.deepEqual(takeMarks([], back, { 'mark:t-mark': 'x', 'mark:p-mark': 'x' }, now), []);
  assert.deepEqual(takeMarks([{ ...first[0]!, id: 'mine', test: undefined, subject: 'M' }], back.slice(0, 1), {}, now).length, 1);
});

test('when the school does not answer, the server is asked once more', async () => {
  const answers = (list: [number, string][]) => { let calls = 0; return { go: (async () => { const [status, body] = list[Math.min(calls++, list.length - 1)]; return new Response(body, { status }); }) as unknown as typeof fetch, calls: () => calls }; };
  const once = answers([[502, '{"error":"unreachable"}'], [200, '{"schools":[],"more":false}']]);
  assert.deepEqual(await findSchools('abc', once.go), { schools: [], more: false });
  const dead = answers([[502, '{"error":"unreachable"}']]);
  await assert.rejects(findSchools('abc', dead.go), { code: 'unreachable' });
  assert.equal(dead.calls(), 2);
  const wrong = answers([[401, '{"error":"login"}']]);
  await assert.rejects(findSchools('abc', wrong.go), { code: 'login' });
  assert.equal(wrong.calls(), 1);
});

test('a task from Moodle or IServ finds its subject, and a test told by two apps is there once', () => {
  const subjects = [{ key: 'mathematik', name: 'Mathematik' }, { key: 'elektrotechnik', name: 'Elektrotechnik' }];
  const take = (tasks: ReturnType<typeof takeTasks>, incoming: SchoolTask[], app: 'untis' | 'moodle' | 'iserv') => takeTasks(tasks, incoming, [], app, {}, TODAY, now, subjects);
  const fromUntis = take([], [hw('u1', { kind: 'test', subject: 'Mathematik', text: 'Klausur 1', due: '2027-01-10' })], 'untis');
  const all = take(take(fromUntis, [hw('i1', { kind: 'test', subject: '', text: 'Klausur Mathe', due: '2027-01-10' }), hw('i2', { subject: '', text: 'Elektrotechnik Blatt 3' })], 'iserv'), [hw('m1', { subject: 'Mathe LK FIA24', detail: 'Two pages', link: 'https://m.de/1' })], 'moodle');
  assert.deepEqual(all.map((x) => [x.id, x.subject]), [['u1', 'Mathematik'], ['i2', 'Elektrotechnik'], ['m1', 'Mathematik']]);
  assert.deepEqual([all[2]!.detail, all[2]!.link], ['Two pages', 'https://m.de/1']);
});

test('letters and absences stay on the device, the rest may travel', () => {
  const data = { lessons: [], tasks: [], events: [], courses: [{ id: 'c', name: 'ET', link: 'https://m.de', items: [{ name: 'Skript', kind: 'file' as const, link: 'https://m.de/1' }, null as never] }], news: [{ id: 'n', kind: 'message' as const, title: 'Hi', text: '', day: TODAY }], absences: [], parts: [{ part: 'mail', state: 'ok' as const, n: 1 }] };
  assert.deepEqual(Object.keys(readData(data)!), ['lessons', 'tasks', 'events', 'courses']);
  assert.equal(readData(data)!.courses![0]!.items.length, 1);
  assert.equal(readPrivate(data).news!.length, 1);
  assert.deepEqual(readPrivate(null), { news: [], absences: [], parts: [], changes: [] });
  assert.ok(!JSON.stringify(readShared({ a: { at: TODAY, data } })).includes('news'));
});

test('a test found in the timetable first is not taken again from the list of exams', () => {
  const first = takeTasks([], [hw('untis-t5-20270110', { kind: 'test', subject: 'Mathe', text: 'KA 1', due: '2027-01-10' })], [], 'untis', {}, TODAY, now);
  assert.equal(takeTasks(first, [hw('untis-e9', { kind: 'test', subject: 'Mathematik', text: 'Klausur', due: '2027-01-10' })], [], 'untis', {}, TODAY, now).length, 1);
  assert.equal(takeTasks(first, [hw('untis-e9', { kind: 'test', subject: 'Deutsch', text: 'Klausur', due: '2027-01-10' })], [], 'untis', {}, TODAY, now).length, 2);
});
