import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addTask, addTrial, comingUp, editTask, groupTasks, logStudy, mergeTasks, pickTopics, rateUnit, readTasks, setDone, setTopics, tasksIcs, touchTasks, unlogStudy } from './homework.ts';
import type { Task } from './types.ts';

const at = '2026-12-01T10:00:00.000Z';
const task = (id: string, due: string, more: Partial<Task> = {}): Task => ({ id, subject: 'Maths', text: `Task ${id}`, kind: 'homework', due, createdAt: at, changedAt: at, ...more });

test('open tasks are grouped by day, late ones first, and done ones sit apart', () => {
  const list = [task('a', '2026-12-24'), task('b', '2026-12-20'), task('c', '2026-12-22'), task('d', '2026-12-22', { done: '2026-12-21T09:00:00.000Z' }), task('e', '2026-12-18'), task('f', '2026-12-10', { done: '2026-12-22T09:00:00.000Z' })];
  const groups = groupTasks(list, '2026-12-22');
  assert.deepEqual(groups.late.map((t) => t.id), ['e', 'b']);
  assert.deepEqual(groups.days.map((d) => [d.due, d.tasks.map((t) => t.id)]), [['2026-12-22', ['c']], ['2026-12-24', ['a']]]);
  assert.deepEqual(groups.done.map((t) => t.id), ['f', 'd']);
});

test('Home gets late tasks, what is due by tomorrow and tests of the coming week', () => {
  const list = [task('late', '2026-12-30'), task('today', '2026-12-31'), task('tomorrow', '2027-01-01'), task('later', '2027-01-02'), task('test', '2027-01-07', { kind: 'test' }), task('far', '2027-01-08', { kind: 'test' }), task('done', '2026-12-31', { done: at })];
  assert.deepEqual(comingUp(list, '2026-12-31').map((t) => t.id), ['late', 'today', 'tomorrow', 'test']);
});

test('adding, changing and ticking off keep the rest and move the change date', () => {
  const now = new Date('2026-12-22T12:00:00.000Z');
  let list = addTask([task('a', '2026-12-24')], { subject: ' Physics ', text: ' Page 43 ', kind: 'homework', due: '2026-12-23' }, now);
  assert.deepEqual([list[1]!.subject, list[1]!.text, list[1]!.changedAt], ['Physics', 'Page 43', now.toISOString()]);
  list = setDone(list, 'a', true, now);
  assert.equal(list[0]!.done, now.toISOString());
  list = editTask(list, 'a', { subject: 'Maths', text: 'New', kind: 'test', due: '2026-12-25' }, now);
  assert.deepEqual([list[0]!.text, list[0]!.kind, list[0]!.done], ['New', 'test', now.toISOString()]);
  list = setDone(list, 'a', false, now);
  assert.ok(!('done' in list[0]!));
});

test('broken entries are dropped and the newer change wins', () => {
  assert.deepEqual(readTasks([null, 3, { id: 'x' }, { ...task('y', 'soon') }, { ...task('z', '2026-12-24'), text: ' ' }, { ...task('k', '2026-12-24'), kind: 'party' }]), []);
  assert.deepEqual(readTasks([{ ...task('a', '2026-12-24'), done: 'nonsense', extra: 1 }]), [task('a', '2026-12-24')]);
  const newer = { ...task('a', '2026-12-26'), changedAt: '2026-12-05T10:00:00.000Z' };
  assert.deepEqual(mergeTasks([task('a', '2026-12-24')], [newer], {}), [newer]);
  assert.deepEqual(mergeTasks([newer], [task('a', '2026-12-24')], {}), [newer]);
  const tomb = { 'task:a': '2026-12-06T10:00:00.000Z' };
  assert.deepEqual(mergeTasks([newer], [], tomb), []);
  assert.equal(mergeTasks(touchTasks([newer], new Date('2026-12-07T10:00:00.000Z')), [], tomb).length, 1);
});

test('the calendar file has every open task as a whole day with a reminder the evening before', () => {
  const now = new Date('2026-12-22T12:00:00.000Z');
  const list = [task('a', '2026-12-31', { text: 'Page 43, 2; 5' }), task('b', '2026-12-28', { kind: 'test', text: '', changedAt: '2026-12-01T10:01:00.000Z' }), task('done', '2026-12-28', { done: at }), task('late', '2026-12-21')];
  const ics = tasksIcs(list, '2026-12-22', (t) => [t.subject, t.text].filter(Boolean).join(': '), now)!;
  assert.equal(ics.match(/BEGIN:VEVENT/g)!.length, 2);
  assert.ok(ics.includes('DTSTART;VALUE=DATE:20261231\r\nDTEND;VALUE=DATE:20270101\r\n'));
  assert.ok(ics.includes('SUMMARY:Maths: Page 43\\, 2\\; 5\r\n'));
  // The same id each time, and a higher number after a change, so a second import moves the event.
  assert.ok(ics.includes('UID:task-b@courseify\r\n') && ics.includes('SEQUENCE:60\r\n'));
  // Homework reminds once, a test also three days before.
  assert.equal(ics.match(/TRIGGER:-PT7H/g)!.length, 2);
  assert.equal(ics.match(/TRIGGER:-P2DT7H/g)!.length, 1);
  assert.equal(tasksIcs([task('late', '2026-12-21')], '2026-12-22', (t) => t.text, now), null);
});

test('long calendar lines are folded at 75 bytes and stay whole', () => {
  const text = 'Übung für die Prüfung '.repeat(8).trim();
  const ics = tasksIcs([task('a', '2026-12-31', { text })], '2026-12-22', (t) => t.text)!;
  for (const line of ics.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75, line);
  assert.ok(ics.replace(/\r\n /g, '').includes(`SUMMARY:${text}`));
});

test('what a test covers is kept, checked on reading and dropped from homework', () => {
  const study = { courseId: 'c', moduleIds: ['m1', 'm2'] };
  let list = addTask([], { subject: 'Physics', text: '', kind: 'test', due: '2026-12-30', study });
  const id = list[0]!.id;
  assert.deepEqual(list[0]!.study, study);
  list = addTrial(list, id, 14, 20, new Date('2026-12-22T12:00:00.000Z'));
  const trials = [{ at: '2026-12-22T12:00:00.000Z', right: 14, total: 20 }];
  assert.deepEqual(readTasks(JSON.parse(JSON.stringify(list)))[0]!.study, { ...study, trials });
  // Other units keep the trial tests, another course does not.
  const change = (next: Task['study'], kind: Task['kind'] = 'test') => editTask(list, id, { subject: 'Physics', text: 'x', kind, due: '2026-12-30', study: next })[0]!;
  assert.deepEqual(change({ courseId: 'c', moduleIds: ['m1'] }).study, { courseId: 'c', moduleIds: ['m1'], trials });
  assert.deepEqual(change({ courseId: 'd', moduleIds: ['m1'] }).study, { courseId: 'd', moduleIds: ['m1'] });
  for (const gone of [change(undefined), change(study, 'homework'), change({ courseId: 'c', moduleIds: [] })]) assert.ok(!('study' in gone));
  const broken = (s: unknown) => readTasks([{ ...task('a', '2026-12-24', { kind: 'test' }), study: s }])[0]!.study;
  for (const s of [null, 3, {}, { courseId: 'c' }, { courseId: 'c', moduleIds: [] }, { courseId: 'c', moduleIds: [4] }]) assert.equal(broken(s), undefined);
  assert.deepEqual(broken({ ...study, trials: [null, { at: 'x', right: 1, total: 2 }, { at, right: 3, total: 2 }, { at, right: 0, total: 0 }] }), study);
});

test('trial tests of two devices are both kept', () => {
  const one = (time: string, right: number) => ({ at: `2026-12-2${time}T10:00:00.000Z`, right, total: 20 });
  const on = (changed: string, trials: ReturnType<typeof one>[]) => task('a', '2026-12-30', { kind: 'test', changedAt: `2026-12-2${changed}T10:00:00.000Z`, study: { courseId: 'c', moduleIds: ['m1'], trials } });
  const mine = on('1', [one('0', 5), one('1', 9)]);
  const theirs = on('2', [one('0', 5), one('2', 12)]);
  const both = [one('0', 5), one('1', 9), one('2', 12)];
  assert.deepEqual(mergeTasks([mine], [theirs], {})[0]!.study!.trials, both);
  assert.deepEqual(mergeTasks([theirs], [mine], {}), mergeTasks([mine], [theirs], {}));
});

test('topics, ratings and study sessions survive saving, editing and two devices', () => {
  const at = (h: number) => new Date(Date.UTC(2027, 0, 11, h));
  const [task] = addTask([], { subject: 'ET', text: 'Ohm', kind: 'test', due: '2027-01-20' }, at(8));
  const topics = [{ id: 'a', name: 'Ohm', hard: 3 as const, known: 1 as const }];
  let mine = setTopics([task!], task!.id, topics, at(9));
  mine = logStudy(mine, task!.id, 'a', 'good', at(10));
  const theirs = logStudy(setTopics([task!], task!.id, topics, at(9)), task!.id, 'a', 'bad', at(11));
  const both = mergeTasks(mine, theirs, {});
  assert.deepEqual(both[0]!.log!.map((x) => x.went), ['good', 'bad']);
  assert.deepEqual(readTasks(JSON.parse(JSON.stringify(both))), both);
  assert.deepEqual(editTask(both, task!.id, { subject: 'ET', text: 'Ohm 2', kind: 'test', due: '2027-01-21' })[0]!.topics, topics);
  // Ticked by mistake on one device: a sync doesn't bring it back.
  const undone = unlogStudy(both, task!.id, 'a', '2027-01-11', at(12));
  assert.deepEqual(mergeTasks(undone, theirs, {})[0]!.log!.map((x) => x.went), ['good']);
  assert.deepEqual(mergeTasks(theirs, undone, {})[0]!.log!.map((x) => x.went), ['good']);
  // Nothing to plan is an answer as well.
  assert.deepEqual(readTasks(setTopics([task!], task!.id, []))[0]!.topics, []);
  assert.deepEqual(readTasks([{ ...task, topics: [{ id: 'x', name: 'y', hard: 9, known: 0 }, null], log: [{ topic: 1 }] }])[0]!.topics, []);
});

test('how hard a unit is stays with the test when it is edited, and homework keeps how much work it is', () => {
  const study = { courseId: 'c', moduleIds: ['m'] };
  const [t1] = addTask([], { subject: '', text: 'x', kind: 'test', due: '2027-01-20', study });
  const rated = rateUnit([t1!], t1!.id, 'm', { hard: 3, known: 2 });
  assert.deepEqual(readTasks(editTask(rated, t1!.id, { subject: '', text: 'x', kind: 'test', due: '2027-01-22', study }))[0]!.study!.rate, { m: { hard: 3, known: 2 } });
  const [h] = addTask([], { subject: '', text: 'x', kind: 'homework', due: '2027-01-20', hard: 3 });
  assert.equal(readTasks([h])[0]!.hard, 3);
  assert.equal(readTasks(editTask([h!], h!.id, { subject: '', text: 'x', kind: 'homework', due: '2027-01-20' }))[0]!.hard, undefined);
});

test('picked topics and the ones left out are kept, and a second pick replaces both', () => {
  const at = '2027-01-01T10:00:00.000Z';
  const task: Task = { id: 't', kind: 'test', subject: 'ET', text: 'Klausur', due: '2027-01-20', createdAt: at, changedAt: at };
  const topic = { id: 'a', name: 'Ohm', hard: 2 as const, known: 0 as const };
  const [one] = readTasks(JSON.parse(JSON.stringify(pickTopics([task], 't', [topic], ['Spulen', 'Spulen'], new Date('2027-01-02T10:00:00Z')))));
  assert.deepEqual([one!.topics, one!.skipped, one!.changedAt], [[topic], ['Spulen'], '2027-01-02T10:00:00.000Z']);
  const [two] = pickTopics([one!], 't', [topic], []);
  assert.ok(!('skipped' in two!));
  assert.ok(!('skipped' in readTasks([{ ...task, skipped: [3, ' ', null] }])[0]!));
});
