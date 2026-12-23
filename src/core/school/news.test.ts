import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readPrivate } from './merge.ts';
import { keepChanges, whatChanged } from './news.ts';
import type { CourseItem, SchoolData, SchoolLesson, SchoolTask } from './types.ts';

const TODAY = '2027-01-12';
const NOW = new Date('2027-01-12T15:00:00.000Z');
const lesson = (day: string, start: string, subject: string, more: Partial<SchoolLesson> = {}): SchoolLesson => ({ day, start, end: '09:00', subject, room: 'B12', ...more });
const task = (id: string, due: string, more: Partial<SchoolTask> = {}): SchoolTask => ({ id, kind: 'homework', subject: 'Maths', text: id, due, ...more });
const item = (name: string, more: Partial<CourseItem> = {}): CourseItem => ({ name, kind: 'file', link: `https://m/${name}`, ...more });
const data = (more: Partial<SchoolData> = {}): SchoolData => ({ lessons: [], tasks: [], events: [], ...more });
const told = (before: SchoolData | undefined, after: SchoolData) => whatChanged(before, after, TODAY, NOW).map((c) => [c.kind, c.subject, c.text, c.day ?? '']);

test('the first look tells nothing, and neither does one where nothing changed', () => {
  const full = data({ tasks: [task('a', '2027-01-14')], lessons: [lesson('2027-01-13', '07:30', 'Maths', { state: 'cancelled' })], events: [{ id: 'e', title: 'Trip', day: '2027-01-20' }], courses: [{ id: 'c', name: 'ET', link: 'https://m/c', items: [item('one')] }] });
  assert.deepEqual(told(undefined, full), []);
  assert.deepEqual(told(full, structuredClone(full)), []);
});

test('new and moved work is told, old and finished work is not', () => {
  const before = data({ tasks: [task('a', '2027-01-14'), task('t', '2027-01-20', { kind: 'test' }), task('past', '2027-01-05')] });
  const after = data({ tasks: [task('a', '2027-01-14'), task('t', '2027-01-22', { kind: 'test' }), task('past', '2027-01-06'), task('b', '2027-01-15'), task('done', '2027-01-15', { done: true }), task('late', '2027-01-02')] });
  assert.deepEqual(told(before, after), [['homework', 'Maths', 'b', '2027-01-15'], ['moved', 'Maths', 't', '2027-01-22']]);
  assert.equal(whatChanged(before, after, TODAY, NOW)[1]!.from, '2027-01-20');
});

test('a lesson that is off from now on is told once; a week that comes into reach is not', () => {
  const before = data({ lessons: [lesson('2027-01-13', '07:30', 'Maths'), lesson('2027-01-13', '09:20', 'English', { state: 'changed' }), lesson('2027-01-11', '07:30', 'Art')] });
  const after = data({ lessons: [lesson('2027-01-13', '07:30', 'Maths', { state: 'cancelled', note: 'Ill' }), lesson('2027-01-13', '09:20', 'English', { state: 'changed' }), lesson('2027-01-11', '07:30', 'Art', { state: 'cancelled' }), lesson('2027-01-21', '07:30', 'Maths', { state: 'cancelled' })] });
  assert.deepEqual(told(before, after), [['cancelled', 'Maths', 'Ill', '2027-01-13']]);
  // Half of a double lesson: it starts later, but is the same lesson.
  assert.deepEqual(told(before, data({ lessons: [lesson('2027-01-13', '08:15', 'Maths', { state: 'cancelled' })] })), [['cancelled', 'Maths', '', '2027-01-13']]);
  assert.deepEqual(told(before, data({ lessons: [lesson('2027-01-13', '08:15', 'Chess', { state: 'cancelled' })] })), []);
});

test('new material and marks are told by room, but not from a room that did not answer last time', () => {
  const room = (items: CourseItem[]) => data({ courses: [{ id: 'c', name: 'ET', link: 'https://m/c', items }] });
  const [material, mark] = whatChanged(room([item('one')]), room([item('one', { mark: '17 / 20' }), item('two'), item('three')]), TODAY, NOW);
  assert.deepEqual([material!.kind, material!.n, material!.text, material!.link], ['material', 2, 'two, three', 'https://m/c']);
  assert.deepEqual([mark!.kind, mark!.text], ['mark', 'one: 17 / 20']);
  assert.deepEqual(told(room([]), room([item('one')])), []);
});

test('a list that failed last time does not come back as news', () => {
  const many = Array.from({ length: 30 }, (_, i) => task(`x${i}`, '2027-01-20'));
  assert.deepEqual(told(data(), data({ tasks: many })), []);
  assert.deepEqual(told(data(), data({ tasks: many.slice(0, 1) })).length, 1);
  assert.deepEqual(told(data(), data({ events: [{ id: 'e', title: 'Trip', day: '2027-01-20' }] })), []);
});

test('changes are kept for a month, once each, and survive being saved', () => {
  const [one] = whatChanged(data(), data({ tasks: [task('a', '2027-01-14')] }), TODAY, NOW);
  const old = { ...one!, id: 'old', at: '2026-12-01T10:00:00.000Z' };
  const kept = keepChanges([one!, old], [{ ...one!, at: NOW.toISOString() }], NOW);
  assert.deepEqual(kept.map((x) => x.id), [one!.id]);
  assert.deepEqual(readPrivate(JSON.parse(JSON.stringify({ changes: [...kept, null, { id: 'x' }] }))).changes, kept);
});
