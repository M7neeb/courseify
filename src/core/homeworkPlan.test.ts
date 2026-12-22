import { test } from 'node:test';
import assert from 'node:assert/strict';
import { homeworkDays, homeworkMinutes } from './homeworkPlan.ts';
import type { Hard, Task } from './types.ts';

const T = '2027-01-11';
const hw = (id: string, due: string, hard?: Hard): Task => ({ id, subject: 'M', text: id, kind: 'homework', due, ...(hard ? { hard } : {}), createdAt: 'x', changedAt: 'x' });
const days = (tasks: Task[], room: (d: string) => number = () => 60, free: string[] = []) => Object.fromEntries(homeworkDays({ tasks, today: T, room, isFree: (d) => free.includes(d) }));

test('the evening before, but earlier when it is full or free', () => {
  assert.deepEqual(days([hw('a', '2027-01-14')]), { a: '2027-01-13' });
  assert.deepEqual(days([hw('a', '2027-01-14')], (d) => (d === '2027-01-13' ? 0 : 60)), { a: '2027-01-12' });
  assert.deepEqual(days([hw('a', '2027-01-18')], undefined, ['2027-01-17', '2027-01-16']), { a: '2027-01-15' });
});

test('several pieces share the evenings, a big one keeps an evening in hand', () => {
  const all = days([hw('a', '2027-01-14', 2), hw('b', '2027-01-14', 2), hw('c', '2027-01-14', 2)], () => 50);
  assert.equal(Object.values(all).filter((d) => d === '2027-01-13').length, 2);
  assert.deepEqual(days([hw('big', '2027-01-15', 3)]), { big: '2027-01-13' });
});

test('due today or tomorrow is planned today, and nothing gets lost when there is no room at all', () => {
  assert.deepEqual(days([hw('a', T), hw('b', '2027-01-12')]), { a: T, b: T });
  assert.deepEqual(days([hw('a', '2027-01-13')], () => 0), { a: '2027-01-12' });
  assert.deepEqual(days([hw('a', '2027-01-12')], undefined, [T]), { a: T });
  assert.deepEqual([homeworkMinutes({}), homeworkMinutes({ hard: 3 })], [20, 50]);
});
