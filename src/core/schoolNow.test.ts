import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hoursAround, justNow, place, placeIn, schoolNow, nextBreak } from './schoolNow.ts';

const l = (start: string, end: string, subject = 'M', state?: 'cancelled') => ({ day: '2026-12-22', start, end, subject, room: '', ...(state ? { state } : {}) });
const day = [l('09:20', '10:50', 'E'), l('07:30', '09:00'), l('11:00', '12:30', 'D', 'cancelled'), l('13:00', '14:30', 'ET')];
const next = { day: '2027-01-07', lessons: [l('07:30', '09:00')] };
const at = (time: string, lessons = day) => schoolNow({ time, lessons, next });

test('before, during, between and after the lessons of a day; a cancelled one is skipped', () => {
  assert.deepEqual([at('06:45').kind, (at('06:45') as any).wait, (at('06:45') as any).first], ['next', 45, true]);
  const now = at('08:00') as any;
  assert.deepEqual([now.kind, now.lesson.subject, now.left, now.then.subject], ['lesson', 'M', 60, 'E']);
  const pause = at('10:55') as any;
  assert.deepEqual([pause.kind, pause.lesson.subject, pause.first], ['next', 'ET', false]);
  // The bell: one lesson is over, the next has begun.
  assert.equal((at('09:00') as any).lesson.subject, 'E');
  assert.equal((at('13:30') as any).then, undefined);
  assert.deepEqual(at('14:30'), { kind: 'over', next });
});

test('what to write down is from the lesson that is on, or the last one for a while', () => {
  const from = (time: string, lessons = day) => justNow(time, lessons)?.subject;
  assert.deepEqual(['07:29', '07:30', '09:00', '09:19', '09:20'].map((x) => from(x)), [undefined, 'M', 'M', 'M', 'E']);
  // The cancelled one at 11:00 leaves nothing to write down.
  assert.deepEqual(['11:20', '11:35', '14:40', '15:14', '15:15'].map((x) => from(x)), ['E', undefined, 'ET', 'ET', undefined]);
  assert.equal(from('10:00', []), undefined);
});

test('no school: holidays by name, else simply free', () => {
  const holiday = { id: 'f', title: 'Weihnachtsferien', day: '2026-12-23', end: '2027-01-06', free: true };
  assert.deepEqual(schoolNow({ time: '10:00', lessons: [], next, holiday }), { kind: 'holiday', holiday, next });
  assert.deepEqual(schoolNow({ time: '10:00', lessons: [l('08:00', '09:00', 'M', 'cancelled')], next: null }), { kind: 'free', next: null });
});

test('blocks take the room their time takes, and share it when two are at once', () => {
  assert.deepEqual(hoursAround([l('07:30', '14:30')]), [7, 15]);
  assert.deepEqual(hoursAround([]), [8, 14]);
  assert.equal(placeIn('10:00', [8, 12]), 50);
  assert.equal(placeIn('06:00', [8, 12]), 0);
  const placed = place([l('08:00', '10:00'), l('09:00', '10:00', 'E'), l('10:00', '12:00', 'D')], [8, 12]);
  assert.deepEqual(placed.map((p) => [p.item.subject, p.from, p.size, p.lane, p.lanes]), [['M', 0, 50, 0, 2], ['E', 25, 25, 1, 2], ['D', 50, 50, 0, 1]]);
  assert.deepEqual(place([], [8, 12]), []);
});

test('school days until the next holidays, without weekends and single days off', () => {
  const free = [{ id: 'a', title: 'Easter', day: '2027-03-22', end: '2027-04-03' }, { id: 'b', title: 'Carnival', day: '2027-03-15' }];
  // Wed to Fri, Mon off, Tue to Fri.
  assert.deepEqual(nextBreak(free, '2027-03-10'), { holiday: free[0], days: 7 });
  assert.equal(nextBreak(free, '2027-03-25'), null);
  assert.equal(nextBreak([free[1]!], '2027-03-10'), null);
  assert.equal(nextBreak(free, '2027-03-20')!.days, 0);
});
