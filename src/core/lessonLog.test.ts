import { test } from 'node:test';
import assert from 'node:assert/strict';
import { guesses, pass, quiet, readPassed, toAsk } from './lessonLog.ts';
import type { SchoolLesson } from './school/types.ts';
import type { SubjectNote, Task } from './types.ts';

const at = '2027-01-12T10:00:00.000Z';
const DAY = '2027-01-12';
const lesson = (subject: string, start: string, end: string, more: Partial<SchoolLesson> = {}): SchoolLesson => ({ day: DAY, start, end, subject, room: '', ...more });
const note = (subject: string, text: string, date: string): SubjectNote => ({ id: `${subject}${date}`, subject, text, date, createdAt: at, changedAt: at });
const day = [lesson('Mathe', '09:20', '10:50'), lesson('ET', '07:30', '09:00'), lesson('Mathematik', '11:10', '12:40'), lesson('Sport', '13:00', '14:30', { state: 'cancelled' })];
const ask = (time: string, notes: SubjectNote[] = [], passed = readPassed([])) => toAsk({ day: DAY, time, lessons: day, notes, passed }).map((l) => l.subject);

test('after the last lesson that took place every subject is asked about once, in order', () => {
  assert.deepEqual(ask('12:39'), []);
  assert.deepEqual(ask('12:40'), ['ET', 'Mathe']);
  assert.deepEqual(toAsk({ day: DAY, time: '20:00', lessons: [], notes: [], passed: [] }), []);
});

test('what was written or passed over today is not asked again; an older note changes nothing', () => {
  assert.deepEqual(ask('13:00', [note('M', 'Ableitung', DAY)]), ['ET']);
  assert.deepEqual(ask('13:00', [note('M', 'Ableitung', '2027-01-11')]), ['ET', 'Mathe']);
  assert.deepEqual(ask('13:00', [], pass([], ['et'], DAY)), ['Mathe']);
  assert.deepEqual(ask('13:00', [], pass([], ['et'], '2027-01-11')), ['ET', 'Mathe']);
});

test('a subject passed over three times is left alone until there is a note about it', () => {
  let passed = readPassed([]);
  for (const d of ['2027-01-05', '2027-01-07', '2027-01-07', '2027-01-08']) passed = pass(passed, ['et'], d);
  assert.equal(passed.length, 3, 'the same day counts once');
  assert.ok(quiet('et', passed, []));
  assert.deepEqual(ask('13:00', [], passed), ['Mathe']);
  assert.deepEqual(ask('13:00', [note('ET', 'Spulen', '2027-01-09')], passed), ['ET', 'Mathe']);
});

test('suggestions: what the school wrote, homework from today, what came last and what follows it', () => {
  const file = (section: string) => ({ name: 'x', kind: 'file' as const, link: 'https://x', section });
  const rooms = [{ id: 'c', name: 'ET GET22', link: 'https://x', items: ['Allgemeines', 'Thema 1: Widerstand', 'Thema 2: Kondensatoren', 'Thema 3: Spulen', 'Thema 4: Drehstrom'].map(file) }];
  const task = (text: string, createdAt: string): Task => ({ id: text, kind: 'homework', subject: 'ET', text, due: '2027-01-14', createdAt, changedAt: createdAt });
  const base = { day: DAY, rooms, notes: [note('ET', 'Heute Kondensator', '2027-01-08'), note('Mathe', 'Ableitung', '2027-01-11')], tasks: [task('AB 5 Ladekurve', at), task('AB 1 Ohm', '2026-12-01T10:00:00.000Z')] };
  assert.deepEqual(guesses({ ...base, lesson: lesson('ET', '07:30', '09:00', { note: 'Zeitkonstante' }) }), ['Zeitkonstante', 'Ladekurve', 'Kondensator', 'Spulen']);
  assert.deepEqual(guesses({ ...base, notes: [], tasks: [], lesson: lesson('ET', '07:30', '09:00') }), ['Drehstrom', 'Spulen']);
  assert.deepEqual(guesses({ day: DAY, rooms: [], notes: [], tasks: [], lesson: lesson('ET', '07:30', '09:00') }), []);
});

test('who stands in, where it is and what to bring are no suggestions', () => {
  for (const said of ['Vertretung durch Frau Lenz, Raum A07', 'Aufgaben in Moodle', 'Herr Kaya krank', 'EVA', 'Raumwechsel: B12 statt A07', 'Klausur']) assert.deepEqual(guesses({ day: DAY, rooms: [], notes: [], tasks: [], lesson: lesson('ET', '07:30', '09:00', { note: said }) }), [], said);
});

test('what was kept is read back, rubbish is not', () => {
  assert.deepEqual(readPassed([{ key: 'et', day: DAY }, { key: '', day: DAY }, null, { key: 'm', day: 'x' }, 3]), [{ key: 'et', day: DAY }]);
  assert.deepEqual(readPassed('x'), []);
});
