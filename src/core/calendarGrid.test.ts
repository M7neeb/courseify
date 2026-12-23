import { test } from 'node:test';
import assert from 'node:assert/strict';
import { barsIn } from './calendarGrid.ts';
import { dayAfter } from './homework.ts';

const week = (first: string) => Array.from({ length: 7 }, (_, i) => dayAfter(first, i));
const span = (id: string, first: string, last: string) => ({ id, title: id, first, last });
const short = (days: string[], ...spans: ReturnType<typeof span>[]) => barsIn(days, spans).map((b) => [b.id, b.from, b.size, b.lane, b.before, b.after]);

test('holidays run through every week they touch', () => {
  const holidays = span('h', '2026-12-23', '2027-01-06');
  assert.deepEqual(short(week('2026-12-14'), holidays), []);
  assert.deepEqual(short(week('2026-12-21'), holidays), [['h', 2, 5, 0, false, true]]);
  assert.deepEqual(short(week('2026-12-28'), holidays), [['h', 0, 7, 0, true, true]]);
  assert.deepEqual(short(week('2027-01-04'), holidays), [['h', 0, 3, 0, true, false]]);
});

test('two at once lie under each other, and a free row is used again', () => {
  const days = week('2027-01-11');
  assert.deepEqual(short(days, span('b', '2027-01-13', '2027-01-14'), span('a', '2027-01-11', '2027-01-13'), span('c', '2027-01-15', '2027-01-16')), [
    ['a', 0, 3, 0, false, false],
    ['b', 2, 2, 1, false, false],
    ['c', 4, 2, 0, false, false]
  ]);
  assert.equal(barsIn(days, Array.from({ length: 5 }, (_, i) => span(`x${i}`, days[0]!, days[2]!))).length, 3);
});

test('a week without its weekend cuts what goes on over it', () => {
  assert.deepEqual(short(week('2027-01-11').slice(0, 5), span('trip', '2027-01-14', '2027-01-17')), [['trip', 3, 2, 0, false, true]]);
  assert.deepEqual(barsIn([], [span('a', '2027-01-11', '2027-01-12')]), []);
});
