import { test } from 'node:test';
import assert from 'node:assert/strict';
import { addMark, average, defaultTarget, mergeMarks, neededMark, overallAverages, parseMark, readMarks, subjectList, type Mark, type NewMark } from './grades.ts';

const NOW = new Date('2026-12-22T10:00:00.000Z');
const mark = (over: Partial<NewMark> = {}): NewMark => ({ subject: 'Maths', name: 'Test', value: 2, scale: 'marks', weight: 1, date: '2026-12-01', ...over });
const marks = (...list: Partial<NewMark>[]): Mark[] => list.reduce<Mark[]>((all, m) => addMark(all, mark(m), NOW), []);

test('marks are read the way they are written', () => {
  const ok: [string, 'marks' | 'points' | 'percent', number][] = [['2', 'marks', 2], ['2,5', 'marks', 2.5], ['1.7', 'marks', 1.7], ['2+', 'marks', 1.7], ['2-', 'marks', 2.3], ['1+', 'marks', 1], ['6-', 'marks', 6], ['12', 'points', 12], ['0', 'points', 0], ['87,5 %', 'percent', 87.5]];
  for (const [text, scale, want] of ok) assert.equal(parseMark(text, scale), want, text);
  for (const [text, scale] of [['', 'marks'], ['0', 'marks'], ['7', 'marks'], ['16', 'points'], ['7+', 'points'], ['101', 'percent'], ['-3', 'percent'], ['zwei', 'marks']] as const) assert.equal(parseMark(text, scale), null, text);
});

test('the average counts the weights', () => {
  assert.equal(average(marks({ value: 1 }, { value: 4, weight: 2 })), 3);
  assert.equal(average([]), null);
});

test('subjects are kept apart by scale and spelled as first written', () => {
  const list = subjectList(marks({ subject: 'Physik', value: 3 }, { subject: 'maths ', value: 1 }, { subject: 'Maths', value: 2 }, { subject: 'Maths', scale: 'points', value: 10 }));
  assert.deepEqual(list.map((s) => [s.subject, s.scale, s.average]), [['maths', 'marks', 1.5], ['Maths', 'points', 10], ['Physik', 'marks', 3]]);
  // Every subject counts the same overall, however many marks it has.
  assert.deepEqual(overallAverages(list), [{ scale: 'marks', average: 2.25, subjects: 2 }]);
});

test('the mark needed next really brings the average to the target', () => {
  const have = marks({ value: 3 }, { value: 4 }, { value: 2, weight: 2 });
  for (const target of [1.8, 2.4, 2.5, 3]) {
    for (const weight of [0.5, 1, 2]) {
      const need = neededMark(have, weight, target);
      if (typeof need !== 'number') continue;
      assert.ok(average([...have, ...marks({ value: need, weight })])! <= target + 1e-9);
      if (need < 6) assert.ok(average([...have, ...marks({ value: need + 0.1, weight })])! > target);
    }
  }
  assert.equal(neededMark(marks({ value: 5 }, { value: 5 }), 1, 1.4), 'impossible');
  assert.equal(neededMark(marks({ value: 1 }, { value: 1 }, { value: 1 }, { value: 1 }), 0.5, 2.4), 'any');
  const points = marks({ value: 8, scale: 'points' }, { value: 9, scale: 'points' });
  assert.equal(neededMark(points, 1, 9.5), 12);
  assert.equal(neededMark(points, 1, 13), 'impossible');
  assert.equal(neededMark(marks({ value: 80, scale: 'percent' }), 1, 85), 90);
});

test('the suggested target is the next better grade', () => {
  assert.equal(defaultTarget(2.8, 'marks'), 2.4);
  assert.equal(defaultTarget(1.2, 'marks'), 1.4);
  assert.equal(defaultTarget(9.1, 'points'), 9.5);
  assert.equal(defaultTarget(15, 'points'), 15);
  assert.equal(defaultTarget(82, 'percent'), 90);
  assert.equal(defaultTarget(99, 'percent'), 100);
});

test('only whole marks are read, and two devices keep both sides', () => {
  const [a] = marks({});
  assert.deepEqual(readMarks([a, { ...a, id: 'x', value: 9 }, { ...a, id: 'y', weight: 0 }, { ...a, id: 'z', date: 'soon' }, null]), [a]);
  const other = marks({ subject: 'Physik' });
  const edited = { ...a!, value: 1, changedAt: '2026-12-23T10:00:00.000Z' };
  assert.deepEqual(new Set(mergeMarks([a!], [edited, ...other], {})), new Set([edited, ...other]));
  assert.deepEqual(mergeMarks([a!], [], { [`mark:${a!.id}`]: '2026-12-23T00:00:00.000Z' }), []);
});
