import { test } from 'node:test';
import assert from 'node:assert/strict';
import { REMINDER_PREFS, WORDS, type ReminderPlan, type Word } from '../core/reminders.ts';
import { SchoolError, type SchoolData } from '../core/school/types.ts';
import { wake, type Store } from './wake.ts';

const words = { ...Object.fromEntries(WORDS.map((w) => [w, w])), tomorrowSchool: '{from} {first}', starts: 'Starts {now}', new: 'New: {tasks}' } as Record<Word, string>;
const D = '2027-01-11';
const N = '2027-01-12';
const l = (start: string, subject: string, state?: 'cancelled') => ({ day: N, start, end: start.replace(':30', ':59'), subject, room: '', ...(state ? { state } : {}) });
const plan: ReminderPlan = { prefs: { ...REMINDER_PREFS, morning: 60 }, days: [{ day: N, lessons: [l('07:30', 'M'), l('09:30', 'E')], tests: [], homework: [] }], ahead: [], words };
const login = { id: 'u', app: 'untis', name: 'x', server: 's', school: 's', user: 'u', key: 'k' };
const task = (id: string) => ({ id, kind: 'test' as const, subject: 'D', text: id, due: '2027-01-20' });
const store = (more: Record<string, unknown> = {}): Store & { all: Record<string, any> } => {
  const all: Record<string, any> = { reminders: plan, schoolLogins: [login], schoolData: { u: { at: 'x', data: { lessons: plan.days[0]!.lessons, tasks: [task('old')], events: [] } } }, ...more };
  return { all, get: async (k) => all[k], put: async (k, v) => void (all[k] = v) };
};
const evening = new Date(`${D}T19:00:05`);
const answer = (data: Partial<SchoolData>) => async () => ({ lessons: [], tasks: [], events: [], ...data });

test('woken in the evening it looks at school first and tells what is new', async () => {
  const s = store();
  const { notes, wakes } = await wake(s, evening, answer({ lessons: [l('07:30', 'M', 'cancelled'), l('09:30', 'E')], tasks: [task('old'), task('Essay')] }));
  assert.deepEqual(notes.map((n) => [n.title, n.body]), [['09:30 E', 'Starts 09:30\ncancelled\nNew: D: Essay']]);
  assert.equal(wakes[0], new Date(`${N}T06:30:00`).getTime());
  // The app itself still finds out by itself: what the school said is not saved over its copy.
  assert.equal(s.all.schoolData.u.data.tasks.length, 1);
  // Woken twice, it says nothing twice.
  assert.deepEqual((await wake(s, new Date(evening.getTime() + 60_000), answer({ lessons: [l('07:30', 'M')], tasks: [task('Essay')] }))).notes, []);
});

test('no internet, a slow school or a refused sign-in: the reminder comes all the same', async () => {
  const down = await wake(store(), evening, async () => { throw new SchoolError('unreachable'); });
  assert.equal(down.notes[0]!.title, '07:30 M');
  const slow = await wake(store(), evening, () => new Promise(() => {}), 20);
  assert.equal(slow.notes[0]!.title, '07:30 M');
  const s = store();
  let asked = 0;
  const refuse = async () => { asked += 1; throw new SchoolError('login'); };
  await wake(s, evening, refuse);
  await wake(s, evening, refuse);
  assert.equal(asked, 1);
});

test('without a plan nothing happens', async () => {
  assert.deepEqual(await wake(store({ reminders: undefined }), evening), { notes: [], wakes: [] });
  assert.deepEqual(await wake(store({ reminders: { days: 1 } }), evening), { notes: [], wakes: [] });
});

test('study time and the evening on the same minute are one reminder, not two', async () => {
  const both = { ...plan, words: { ...words, toStudy: 'Still {n} min' }, days: [{ day: D, lessons: [], tests: [], homework: [], study: { at: '19:00', names: ['ET'], minutes: 25 } }, ...plan.days] };
  const s = store({ reminders: both, schoolLogins: [] });
  const { notes } = await wake(s, evening);
  assert.deepEqual(notes.map((n) => n.id), [`e:${N}`]);
  assert.match(notes[0]!.body, /Still 25 min/);
  assert.deepEqual((await wake(s, new Date(evening.getTime() + 60_000))).notes, []);
});

test('the end of a timer is told at once, without asking school first, and a coming one is kept as a wake-up', async () => {
  const at = new Date(`${D}T16:00:00`).getTime();
  const s = store({ reminderTimer: { at, kind: 'work', title: 'ET: Ohm' }, reminders: { ...plan, words: { ...words, timerOver: 'Time is up', timerAsk: 'How did it go?' } } });
  let asked = 0;
  const look = async () => { asked += 1; return { lessons: [], tasks: [], events: [] }; };
  const before = await wake(s, new Date(at - 10 * 60_000), look);
  assert.ok(before.wakes.includes(at));
  asked = 0;
  const { notes } = await wake(s, new Date(at + 20_000), look);
  assert.deepEqual(notes.map((n) => [n.title, n.body, n.href]), [['Time is up', 'ET: Ohm. How did it go?', '#/focus']]);
  assert.equal(asked, 0);
  assert.deepEqual((await wake(s, new Date(at + 60_000), look)).notes, []);
});
