import { test } from 'node:test';
import assert from 'node:assert/strict';
import { breakAfter, drop, newSession, openItems, orderItems, putOff, readSession, sessionMinutes, withNew, workedSince, type SessionItem } from './session.ts';

const item = (key: string, over: Partial<SessionItem> = {}): SessionItem => ({ key, kind: 'homework', title: key, subject: '', minutes: 20, hard: 2, due: '2027-01-13', ...over });
const keys = (list: readonly SessionItem[]) => list.map((x) => x.key).join(' ');

test('cards warm up, what is needed first comes first, the hardest while fresh, reviews end it', () => {
  const list = [item('review', { kind: 'review', due: '' }), item('late', { due: '2027-01-20', hard: 3 }), item('easy', { hard: 1 }), item('hard', { hard: 3 }), item('cards', { kind: 'cards', due: '' })];
  assert.equal(keys(orderItems(list)), 'cards hard easy late review');
});

test('two things in one subject are kept apart, but not at the price of a deadline', () => {
  assert.equal(keys(orderItems([item('m1', { subject: 'Mathe', hard: 3 }), item('m2', { subject: 'M', hard: 3 }), item('d', { subject: 'Deutsch' })])), 'm1 d m2');
  assert.equal(keys(orderItems([item('m1', { subject: 'Mathe', hard: 3 }), item('m2', { subject: 'M' }), item('d', { subject: 'Deutsch', due: '2027-01-15' })])), 'm1 m2 d');
  // No subject is not a subject.
  assert.equal(keys(orderItems([item('a', { hard: 3 }), item('b')])), 'a b');
  assert.deepEqual(orderItems([]), []);
});

test('breaks come after enough work and are part of the time it takes', () => {
  assert.deepEqual([20, 25, 49, 50].map(breakAfter), [0, 5, 5, 10]);
  assert.equal(sessionMinutes([item('a'), item('b'), item('c')]), 20 + 20 + 5 + 20);
  // Nobody needs a break after the last one.
  assert.equal(sessionMinutes([item('a', { minutes: 60 })]), 60);
  assert.equal(sessionMinutes([item('a'), item('b')], 10), 20 + 5 + 20);
  assert.equal(sessionMinutes([]), 0);
});

test('what is put off comes last, what is dropped or done not at all', () => {
  let s = newSession([item('a'), item('b'), item('c'), item('d')], '2027-01-12', 1);
  s = putOff(putOff(s, 'a'), 'b');
  assert.equal(keys(openItems(s, () => true)), 'c d a b');
  // Put off again: behind the others.
  s = putOff(s, 'a');
  assert.equal(keys(openItems(s, () => true)), 'c d b a');
  s = drop(s, 'd');
  assert.equal(keys(openItems(s, (key) => key !== 'c')), 'b a');
});

test('new homework joins at the end, and known things are not taken twice', () => {
  const s = newSession([item('a')], '2027-01-12', 1);
  assert.equal(keys(withNew(s, [item('a'), item('x')]).items), 'a x');
  assert.equal(withNew(s, [item('a')]), s);
});

test('work is counted from the last break', () => {
  const s = newSession([item('a'), item('b'), item('c')], '2027-01-12', 1);
  const done = (key: string) => key !== 'c';
  assert.equal(workedSince(s, done), 40);
  assert.equal(workedSince({ ...s, rested: 1 }, done), 20);
  assert.equal(workedSince({ ...s, rested: 2 }, done), 0);
});

test('a session is only good for its day, and broken entries are left out', () => {
  const s = putOff(newSession([item('a'), item('b')], '2027-01-12', 5), 'a');
  assert.deepEqual(readSession(JSON.parse(JSON.stringify(s)), '2027-01-12'), s);
  assert.equal(readSession(s, '2027-01-13'), null);
  assert.equal(readSession({ ...s, items: [{ key: 'x' }, null] }, '2027-01-12'), null);
  assert.equal(readSession('x', '2027-01-12'), null);
  assert.equal(readSession(null, '2027-01-12'), null);
});
