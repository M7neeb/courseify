import { test } from 'node:test';
import assert from 'node:assert/strict';
import { milestonesToAnnounce, nextMoment, parseSeen } from './bigMoments.ts';

test('the first run only notes what is already reached', () => {
  const r = nextMoment(null, 40, ['a']);
  assert.equal(r.moment, null);
  assert.deepEqual(r.seen, { streak: [7, 30], courses: ['a'] });
});

test('day 7 is celebrated once, and nothing between milestones', () => {
  let seen = nextMoment(null, 5, []).seen;
  assert.equal(nextMoment(seen, 6, []).moment, null);
  const r = nextMoment(seen, 7, []);
  assert.deepEqual(r.moment, { kind: 'streak', days: 7 });
  seen = r.seen;
  assert.equal(nextMoment(seen, 7, []).moment, null);
  assert.equal(nextMoment(seen, 29, []).moment, null);
  assert.deepEqual(nextMoment(seen, 30, []).moment, { kind: 'streak', days: 30 });
});

test('a broken streak can reach day 7 again', () => {
  const seen = nextMoment({ streak: [], courses: [] }, 7, []).seen;
  const broken = nextMoment(seen, 1, []).seen;
  assert.deepEqual(broken.streak, []);
  assert.deepEqual(nextMoment(broken, 7, []).moment, { kind: 'streak', days: 7 });
});

test('after a long absence only the highest new milestone shows', () => {
  const r = nextMoment({ streak: [], courses: [] }, 120, []);
  assert.deepEqual(r.moment, { kind: 'streak', days: 100 });
  assert.equal(nextMoment(r.seen, 120, []).moment, null);
});

test('a finished course is celebrated once, one moment at a time', () => {
  const seen = { streak: [], courses: [] };
  const first = nextMoment(seen, 7, ['c1']);
  assert.deepEqual(first.moment, { kind: 'course', courseId: 'c1' });
  const second = nextMoment(first.seen, 7, ['c1']);
  assert.deepEqual(second.moment, { kind: 'streak', days: 7 });
  assert.equal(nextMoment(second.seen, 7, ['c1']).moment, null);
});

test('stored data that is broken counts as nothing stored', () => {
  assert.equal(parseSeen(null), null);
  assert.equal(parseSeen('{'), null);
  assert.equal(parseSeen('{"streak":3}'), null);
  assert.deepEqual(parseSeen('{"streak":[7,"x"],"courses":["a",1]}'), { streak: [7], courses: ['a'] });
});

test('a streak milestone is not toasted when the big moment shows it', () => {
  assert.deepEqual(milestonesToAnnounce(['streak-7', 'lessons-10'], true), ['lessons-10']);
  assert.deepEqual(milestonesToAnnounce(['streak-30'], true), []);
  assert.deepEqual(milestonesToAnnounce(['streak-7', 'course-done'], false), ['streak-7', 'course-done']);
});
