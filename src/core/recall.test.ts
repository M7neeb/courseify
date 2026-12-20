import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lessonRecall } from './recall.ts';
import { scheduleCard } from './srs.ts';
import type { Course, CourseMastery, Question, ReviewCard } from './types.ts';

const NOW = new Date('2026-12-20T10:00:00.000Z');
const DAY = 86_400_000;
const at = (days: number) => new Date(NOW.getTime() + days * DAY);

const tf = (id: string, extra: Partial<Question> = {}): Question => ({ id, kind: 'true-false', prompt: id, answer: true, ...extra });
const course: Course = {
  schemaVersion: 2,
  id: 'c',
  title: 'C',
  modules: [
    {
      id: 'm1',
      title: 'M1',
      lessons: [
        { id: 'l1', title: 'L1', blocks: [{ id: 'b1', type: 'quiz', questions: [tf('a1', { variantGroup: 'g' }), tf('a2', { variantGroup: 'g' }), tf('a3')] }] },
        { id: 'l2', title: 'L2', blocks: [{ id: 'b2', type: 'quiz', questions: [tf('b1'), { id: 'b2', kind: 'code', prompt: 'code', language: 'python', answer: 'x', tests: [] } as unknown as Question] }] }
      ]
    },
    { id: 'm2', title: 'M2', lessons: [{ id: 'l3', title: 'L3', blocks: [{ id: 'b3', type: 'quiz', questions: [tf('c1')] }] }] }
  ]
};

/** Every listed question answered right long ago, so all of them are due now. */
function masteryWith(ids: [string, string][]): CourseMastery {
  const cards: Record<string, ReviewCard> = {};
  for (const [qid, skill] of ids) cards[qid] = scheduleCard(undefined, qid, skill, { correct: true, usedHint: false }, at(-60));
  return { courseId: 'c', skills: {}, mistakes: [], updatedAt: NOW.toISOString(), cards };
}

test('a lesson opens with due questions from earlier lessons only, one per idea, quick kinds only', () => {
  const mastery = masteryWith([['a1', 'l1'], ['a2', 'l1'], ['a3', 'l1'], ['b1', 'l2'], ['b2', 'l2'], ['c1', 'l3']]);
  const ids = lessonRecall(course, mastery, 'l3', NOW, 10).map((q) => q.id);
  assert.ok(!ids.includes('c1'), 'not the lesson itself');
  assert.ok(!ids.includes('b2'), 'no coding task at the start of a lesson');
  assert.equal(ids.filter((id) => id === 'a1' || id === 'a2').length, 1, 'one question per variant group');
  assert.ok(ids.includes('a3') && ids.includes('b1'));
  // Only lessons before this one: lesson 2 gets lesson 1, never lesson 3.
  assert.ok(lessonRecall(course, mastery, 'l2', NOW, 10).every((q) => q.id.startsWith('a')));
  // Capped at two by default.
  assert.equal(lessonRecall(course, mastery, 'l3', NOW).length, 2);
});

test('nothing to recall in the first lesson, without history, or when nothing is due', () => {
  const mastery = masteryWith([['a1', 'l1']]);
  assert.deepEqual(lessonRecall(course, mastery, 'l1', NOW), []);
  assert.deepEqual(lessonRecall(course, undefined, 'l3', NOW), []);
  assert.deepEqual(lessonRecall(course, mastery, 'missing', NOW), []);
  const fresh: CourseMastery = { ...mastery, cards: { a1: scheduleCard(undefined, 'a1', 'l1', { correct: true, usedHint: false }, NOW) } };
  assert.deepEqual(lessonRecall(course, fresh, 'l2', NOW), [], 'just answered, not due');
});
