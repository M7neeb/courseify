import { test } from 'node:test';
import assert from 'node:assert/strict';
import { missedLessons } from './missed.ts';
import type { SchoolAbsence, SchoolLesson } from './school/types.ts';

const TODAY = '2027-01-14';
const away = (day: string, start = '07:30', endTime = '14:30', end?: string): SchoolAbsence => ({ id: day, day, start, endTime, reason: '', excused: true, ...(end ? { end } : {}) });
const l = (start: string, end: string, subject: string, state?: 'cancelled'): SchoolLesson => ({ day: '', start, end, subject, room: '', ...(state ? { state } : {}) });
const every = (...lessons: SchoolLesson[]) => () => lessons;
const names = (x: ReturnType<typeof missedLessons>) => x.map((m) => [m.subject, m.days]);

test('a day away means its lessons, but not the cancelled ones and none from long ago', () => {
  const lessons = every(l('07:30', '09:00', 'Maths'), l('09:20', '10:50', 'English', 'cancelled'), l('11:10', '12:40', 'Physics'));
  assert.deepEqual(names(missedLessons([away('2027-01-12'), away('2026-11-10')], lessons, TODAY)), [['Maths', ['2027-01-12']], ['Physics', ['2027-01-12']]]);
  assert.deepEqual(missedLessons([], lessons, TODAY), []);
});

test('coming late is nothing to catch up on, half a lesson is', () => {
  const lessons = every(l('07:30', '09:00', 'Maths'), l('09:20', '10:50', 'English'));
  assert.deepEqual(missedLessons([away('2027-01-12', '07:30', '07:45')], lessons, TODAY), []);
  assert.deepEqual(names(missedLessons([away('2027-01-12', '08:10', '09:30')], lessons, TODAY)), [['Maths', ['2027-01-12']]]);
});

test('several days in a row are one entry a subject, and a later absence is a new one', () => {
  const lessons = every(l('07:30', '09:00', 'Maths'));
  const [one] = missedLessons([away('2027-01-11', '09:00', '14:30', '2027-01-13')], lessons, TODAY);
  // On the first day the absence began after Maths.
  assert.deepEqual(one!.days, ['2027-01-12', '2027-01-13']);
  const [later] = missedLessons([away('2027-01-11', '07:30', '14:30', '2027-01-13'), away('2027-01-14')], lessons, TODAY);
  assert.notEqual(later!.id, one!.id);
});
