import { test } from 'node:test';
import assert from 'node:assert/strict';
import { MISSED_CAP, focusOrder, isWeak, noteResult, weakLessons, type Focus } from './termFocus.ts';
import { seededRng } from './studyGames.ts';
import type { Course, CourseMastery, CourseProgress, ReviewCard } from './types.ts';

const quiz = (id: string, qid: string) => ({ id, type: 'quiz', questions: [{ id: qid, kind: 'mc', prompt: 'P', options: ['a', 'b'], answer: 0 }] });

const course = {
  schemaVersion: 2,
  id: 'c',
  title: 'C',
  modules: [
    {
      id: 'm1',
      title: 'One',
      lessons: [
        { id: 'l1', title: 'L1', blocks: [quiz('b1', 'q1')] },
        { id: 'l2', title: 'L2', blocks: [quiz('b2', 'q2')] },
        { id: 'l3', title: 'L3', blocks: [quiz('b3', 'q3')] }
      ]
    }
  ]
} as unknown as Course;

const now = new Date('2026-12-15T10:00:00Z');

const card = (questionId: string, skillId: string, due: string, extra: Partial<ReviewCard> = {}): ReviewCard => ({
  questionId,
  skillId,
  due,
  stability: 30,
  difficulty: 5,
  scheduledDays: 30,
  reps: 2,
  lapses: 0,
  state: 2,
  lastReview: '2026-12-14T10:00:00Z',
  ...extra
});

const mastery = (cards: ReviewCard[]): CourseMastery =>
  ({ courseId: 'c', skills: {}, attempts: [], cards: Object.fromEntries(cards.map((c) => [c.questionId, c])), updatedAt: now.toISOString() }) as unknown as CourseMastery;

const progress = (answers: Record<string, boolean>): CourseProgress =>
  ({
    courseId: 'c',
    courseVersion: 1,
    completedLessons: [],
    answers: Object.fromEntries(Object.entries(answers).map(([qid, correct]) => [qid, { given: 0, correct, at: now.toISOString(), attempts: 1 }])),
    videoOverrides: {}
  }) as unknown as CourseProgress;

test('a lesson with a review due today is weak, one due next month is not', () => {
  const weak = weakLessons(course, mastery([card('q1', 'l1', '2026-12-15T08:00:00Z'), card('q2', 'l2', '2027-01-14T10:00:00Z')]), undefined, now);
  assert.deepEqual([...weak], ['l1']);
});

test('a lesson whose last answer was wrong is weak', () => {
  const weak = weakLessons(course, undefined, progress({ q1: true, q3: false }), now);
  assert.deepEqual([...weak], ['l3']);
});

test('a fading lesson is weak even before its card is due', () => {
  // Reviewed long ago with a short memory: well under the fade mark, though the due date is later.
  const old = card('q2', 'l2', '2026-12-20T10:00:00Z', { stability: 2, lastReview: '2026-11-01T10:00:00Z' });
  assert.deepEqual([...weakLessons(course, mastery([old]), undefined, now)], ['l2']);
});

test('nothing studied yet means nothing is weak', () => {
  assert.equal(weakLessons(course, undefined, undefined, now).size, 0);
  assert.equal(weakLessons(course, mastery([]), progress({}), now).size, 0);
});

const terms = ['alpha', 'beta', 'gamma', 'delta', 'omega', 'sigma'].map((id, i) => ({ id, lessonId: `l${(i % 3) + 1}` }));

test('weak terms come first, whatever the shuffle', () => {
  const focus: Focus = { lessons: new Set(['l2']), missed: new Set(['alpha']) };
  for (let seed = 1; seed <= 50; seed++) {
    const order = focusOrder(terms, focus, seededRng(seed)).map((t) => t.id);
    assert.deepEqual(new Set(order.slice(0, 3)), new Set(['alpha', 'beta', 'omega']));
    assert.equal(order.length, terms.length);
  }
});

test('without weak terms the order is just a shuffle of all of them', () => {
  const order = focusOrder(terms, { lessons: new Set(), missed: new Set() }, seededRng(7)).map((t) => t.id);
  assert.deepEqual([...order].sort(), terms.map((t) => t.id).sort());
});

test('a term without a lesson is weak only when it was lost', () => {
  const focus: Focus = { lessons: new Set(['l1']), missed: new Set(['x']) };
  assert.equal(isWeak({ id: 'x' }, focus), true);
  assert.equal(isWeak({ id: 'y' }, focus), false);
});

test('losing remembers a term, winning without help forgets it, winning with help keeps it', () => {
  let missed = noteResult(undefined, 'ohm', false, false);
  assert.deepEqual(missed, ['ohm']);
  missed = noteResult(missed, 'ohm', false, false);
  assert.deepEqual(missed, ['ohm'], 'losing twice keeps one entry');
  assert.deepEqual(noteResult(missed, 'ohm', true, true), ['ohm']);
  assert.deepEqual(noteResult(missed, 'ohm', true, false), []);
});

test('the lost list stays small, dropping the oldest', () => {
  let missed: string[] = [];
  for (let i = 0; i < MISSED_CAP + 5; i++) missed = noteResult(missed, `t${i}`, false, false);
  assert.equal(missed.length, MISSED_CAP);
  assert.equal(missed[0], 't5');
  assert.equal(missed.at(-1), `t${MISSED_CAP + 4}`);
});

test('lost words survive saving, reading back and merging two devices', async () => {
  const { emptyStudy, mergeStudy, readStudy } = await import('./studyRecord.ts');
  const phone = { ...emptyStudy(), missed: { c: ['ohm', 'volt'] } };
  const back = readStudy(JSON.parse(JSON.stringify(phone)));
  assert.deepEqual(back?.missed, { c: ['ohm', 'volt'] });
  const pc = { ...emptyStudy(), missed: { c: ['volt', 'watt'], d: ['bit'] } };
  assert.deepEqual(mergeStudy(phone, pc)?.missed, { c: ['ohm', 'volt', 'watt'], d: ['bit'] });
  assert.equal(mergeStudy(emptyStudy(), emptyStudy())?.missed, undefined);
  // Junk from an old or hand-edited backup is dropped, not fatal.
  assert.equal(readStudy({ ...emptyStudy(), missed: { c: [1, 2], d: 'x' } })?.missed, undefined);
});
