import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dueNow, readPlan, REMINDER_PREFS, remindersFor, WORDS, type ReminderPlan, type Word } from './reminders.ts';

const words = Object.fromEntries(WORDS.map((w) => [w, w])) as Record<Word, string>;
Object.assign(words, { tomorrowSchool: 'Tomorrow {from}–{to}, {first}', tomorrowFree: 'Tomorrow no school', todaySchool: '{from} {first}{room}', todayOff: 'No school', starts: 'Starts {now}, not {usual}', cancelled: 'Off: {lessons}', test: 'Test: {tests}', due: 'Due: {tasks}', inDays: 'In {n}: {test}', toStudy: 'Still {n} min {what}', study: 'Study {what}', studyFor: '{n} min' });
const l = (day: string, start: string, end: string, subject: string, state?: 'cancelled') => ({ day, start, end, subject, room: 'B1', ...(state ? { state } : {}) });
const D = '2027-01-11';
const N = '2027-01-12';
const plan = (more: Partial<ReminderPlan> = {}): ReminderPlan => ({
  prefs: REMINDER_PREFS,
  days: [{ day: D, lessons: [l(D, '07:30', '09:00', 'M')], tests: [], homework: [], study: { at: '18:00', names: ['ET'], minutes: 20 } }, { day: N, lessons: [l(N, '07:30', '09:00', 'E'), l(N, '09:20', '10:50', 'D')], tests: ['D: Essay'], homework: ['a', 'b', 'c', 'd'] }],
  ahead: [{ name: 'D: Essay', day: N }, { name: 'ET: Circuits', day: '2027-01-14' }],
  words,
  ...more
});
const list = (p: ReminderPlan, fresh: (day: string) => ReturnType<typeof l>[] | null = () => null, days = 1) => remindersFor(p, fresh, new Date(`${D}T05:00:00`), days);

test('a school day: the morning, the time to study and the evening before the next one', () => {
  const all = list(plan());
  assert.deepEqual(all.map((r) => [r.id, new Date(r.at).toTimeString().slice(0, 5), r.title, r.body]), [
    [`m:${D}`, '06:30', '07:30 M (B1)', ''],
    [`s:${D}`, '18:00', 'Study ET', '20 min\nIn 3: ET: Circuits'],
    [`e:${N}`, '19:00', 'Tomorrow 07:30–10:50, E', 'Test: D: Essay\nDue: a, b, c +1\nIn 3: ET: Circuits']
  ]);
});

test('what is looked up at that moment counts: a first lesson that is off changes the words, not the time', () => {
  const fresh = (day: string) => (day === N ? [l(N, '07:30', '09:00', 'E', 'cancelled'), l(N, '09:20', '10:50', 'D')] : null);
  const evening = list(plan(), fresh).at(-1)!;
  assert.equal(evening.title, 'Tomorrow 09:20–10:50, D');
  assert.match(evening.body, /^Test: D: Essay\nStarts 09:20, not 07:30\nOff: E\n/);
  const morning = remindersFor(plan(), fresh, new Date(`${N}T05:00:00`), 1)[0]!;
  assert.deepEqual([morning.title, new Date(morning.at).getHours()], ['09:20 D (B1)', 6]);
  assert.equal(remindersFor(plan(), () => [l(N, '07:30', '09:00', 'E', 'cancelled')], new Date(`${N}T05:00:00`), 1)[0]!.title, 'No school');
});

test('holidays stay quiet, unless something is due; each kind can be left out', () => {
  assert.deepEqual(remindersFor(plan({ days: [], ahead: [] }), () => null, new Date(`${D}T05:00:00`), 7), []);
  const free = remindersFor(plan({ days: [{ day: N, lessons: [], tests: [], homework: ['a'] }], ahead: [] }), () => null, new Date(`${D}T05:00:00`), 2);
  assert.deepEqual(free.map((r) => [r.title, r.body]), [['Tomorrow no school', 'Due: a']]);
  assert.deepEqual(list(plan({ prefs: { evening: '', morning: 0, study: false } })), []);
});

test('late study shows in the evening line; a reminder is shown once and not hours late', () => {
  const late = plan();
  late.days[0]!.study!.at = '20:00';
  assert.match(list(late).find((r) => r.id.startsWith('e:'))!.body, /Still 20 min ET$/);
  const all = list(plan());
  const six = new Date(`${D}T18:00:30`).getTime();
  assert.deepEqual(dueNow(all, [], six).map((r) => r.id), [`s:${D}`]);
  assert.deepEqual(dueNow(all, [`s:${D}`], six), []);
  assert.deepEqual(dueNow(all, [], six + 59 * 60_000 + 30_000).map((r) => r.id), [`e:${N}`]);
});

test('the day before a test the study reminder says tomorrow, not "in 1 days"', () => {
  const p = plan({ ahead: [{ name: 'ET: Circuits', day: N }] });
  p.words = { ...words, oneDay: 'Tomorrow: {test}' };
  assert.equal(list(p).find((r) => r.id.startsWith('s:'))!.body, '20 min\nTomorrow: ET: Circuits');
});

test('on Sunday evening the week ahead comes in one line', () => {
  const S = '2027-01-10';
  const p = plan({ ahead: [{ name: 'D: Essay', day: N }, { name: 'ET: Circuits', day: '2027-01-14' }, { name: 'M: far', day: '2027-01-30' }] });
  p.words = { ...words, week: 'Week: {tests}, {h} h' };
  const evening = remindersFor(p, () => null, new Date(`${S}T05:00:00`), 1).find((r) => r.id.startsWith('e:'))!;
  assert.equal(evening.body, 'Week: D: Essay, ET: Circuits, 1 h');
});

test('a plan saved before an update, without the newest words, still reminds', () => {
  const old = JSON.parse(JSON.stringify(plan())) as ReminderPlan;
  delete (old.words as Partial<typeof old.words>).week;
  assert.ok(readPlan(old));
  assert.ok(remindersFor(readPlan(old)!, () => null, new Date('2027-01-10T05:00:00'), 1).every((r) => !r.body.includes('undefined')));
});
