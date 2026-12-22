import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addLesson, editLesson, mergeTimetable, nextLessonDay, readTimetable, schoolDay, weekPlan } from './timetable.ts';
import type { ClassHour } from './timetable.ts';

const at = '2026-12-01T10:00:00.000Z';
const lesson = (id: string, day: number, start: string, end: string, subject: string): ClassHour => ({ id, day, start, end, subject, room: '', createdAt: at, changedAt: at });
const plan = [lesson('b', 1, '09:45', '11:15', 'Physics'), lesson('a', 1, '08:00', '09:30', 'Maths'), lesson('c', 4, '08:00', '09:30', 'maths '), lesson('d', 5, '10:00', '11:30', 'English')];

test('the week lists its days in order, each by time', () => {
  assert.deepEqual(weekPlan(plan).map((d) => [d.day, d.lessons.map((l) => l.id)]), [[1, ['a', 'b']], [4, ['c']], [5, ['d']]]);
  assert.deepEqual(weekPlan([]), []);
});

test('the next lesson of a subject is after today, over the weekend and the year', () => {
  // 21 December 2026 is a Monday.
  assert.equal(nextLessonDay(plan, 'Maths', '2026-12-21'), '2026-12-24');
  assert.equal(nextLessonDay(plan, ' MATHS', '2026-12-24'), '2026-12-28');
  assert.equal(nextLessonDay(plan, 'Physics', '2026-12-28'), '2027-01-04');
  assert.equal(nextLessonDay(plan, 'Art', '2026-12-21'), null);
  assert.equal(nextLessonDay(plan, '', '2026-12-21'), null);
});

test('today shows until its last lesson ends, then the next school day', () => {
  const on = (day: number, h: number, m: number) => schoolDay(plan, new Date(2026, 11, day, h, m));
  assert.deepEqual([on(21, 7, 0)?.date, on(21, 11, 14)?.date, on(21, 11, 15)?.date, on(26, 12, 0)?.date], ['2026-12-21', '2026-12-21', '2026-12-24', '2026-12-28']);
  assert.deepEqual(on(21, 7, 0)?.lessons.map((l) => l.id), ['a', 'b']);
  assert.equal(schoolDay([], new Date(2026, 11, 21)), null);
});

test('adding and changing tidy the text; a lesson has to end after it starts', () => {
  const now = new Date('2026-12-22T12:00:00.000Z');
  const list = addLesson(plan, { day: 2, start: '08:00', end: '08:45', subject: ' Art ', room: ' B12 ' }, now);
  assert.deepEqual([list.at(-1)!.subject, list.at(-1)!.room], ['Art', 'B12']);
  assert.equal(editLesson(plan, 'a', { day: 3, start: '08:00', end: '08:45', subject: 'Maths', room: '' }, now).find((l) => l.id === 'a')!.changedAt, now.toISOString());
  assert.equal(readTimetable([lesson('x', 1, '09:00', '09:00', 'A'), lesson('y', 1, '10:00', '09:00', 'A')]).length, 0);
});

test('broken lessons are dropped and the newer change wins', () => {
  assert.deepEqual(readTimetable([null, { id: 'x' }, lesson('d0', 0, '08:00', '09:00', 'A'), lesson('t', 1, '8:00', '09:00', 'A'), lesson('h', 1, '24:00', '24:30', 'A'), lesson('s', 1, '08:00', '09:00', ' ')]), []);
  const newer = { ...lesson('a', 2, '08:00', '09:30', 'Maths'), changedAt: '2026-12-05T10:00:00.000Z' };
  assert.deepEqual(mergeTimetable([plan[1]!], [newer], {}), [newer]);
  assert.deepEqual(mergeTimetable([newer], [], { 'lesson:a': '2026-12-06T10:00:00.000Z' }), []);
});

test('nothing is announced or due during the holidays', () => {
  const back = '2027-01-07';
  // 22 December 2026 is a Tuesday, 7 January 2027 a Thursday.
  assert.equal(schoolDay(plan, new Date(2026, 11, 22, 12), back)?.date, back);
  assert.equal(nextLessonDay(plan, 'Physics', '2026-12-22', back), '2027-01-11');
  assert.equal(nextLessonDay(plan, 'Maths', '2026-12-22', back), back);
  // Over once the day is reached: today counts by its lessons again, homework for the next one.
  assert.equal(schoolDay(plan, new Date(2027, 0, 7, 12), back)?.date, '2027-01-08');
  assert.equal(nextLessonDay(plan, 'Maths', back, back), '2027-01-11');
  assert.equal(schoolDay(plan, new Date(2026, 11, 22, 12), '')?.date, '2026-12-24');
});
