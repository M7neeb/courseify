import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BOSS_HEARTS, BOSS_SIZE, bossQuestions, bossesBeaten, hit, lost, mergeBoss, readBoss, recordWin, startFight, trouble, won } from './boss.ts';
import type { Course, CourseMastery, CourseProgress } from './types.ts';

const questions = Array.from({ length: 12 }, (_, i) => ({ id: `q${i}`, kind: 'multiple-choice', prompt: `Q${i}`, options: ['a', 'b'], answer: 0 }));
const course = {
  schemaVersion: 2,
  id: 'c',
  title: 'C',
  modules: [{ id: 'm', title: 'M', lessons: [{ id: 'l', title: 'L', blocks: [{ id: 'b', type: 'quiz', questions }] }] }]
} as unknown as Course;
const now = new Date('2026-12-15T10:00:00Z');

const progress = (answers: Record<string, { correct: boolean; attempts: number }>) =>
  ({ courseId: 'c', courseVersion: 1, completedLessons: [], videoOverrides: {}, answers: Object.fromEntries(Object.entries(answers).map(([k, v]) => [k, { given: 0, at: now.toISOString(), ...v }])) }) as unknown as CourseProgress;

const mastery = (lapses: Record<string, number>, sure: string[] = []) =>
  ({
    courseId: 'c',
    skills: {},
    updatedAt: now.toISOString(),
    cards: Object.fromEntries(
      Object.entries(lapses).map(([id, n]) => [id, { questionId: id, skillId: 'l', due: '2027-01-01T00:00:00Z', stability: 30, difficulty: 5, scheduledDays: 30, reps: 3, lapses: n, state: 2, lastReview: '2026-12-14T00:00:00Z', ...(sure.includes(id) ? { confidentMiss: true } : {}) }])
    )
  }) as unknown as CourseMastery;

test('a question never answered is not boss material', () => {
  assert.equal(trouble('q0', undefined, undefined, now), -1);
});

test('wrong answers, lapses and confident misses make a question harder', () => {
  const p = progress({ q0: { correct: true, attempts: 1 }, q1: { correct: false, attempts: 1 } });
  const m = mastery({ q0: 0, q1: 0, q2: 3 }, ['q2']);
  assert.ok(trouble('q1', m, p, now) > trouble('q0', m, p, now));
  assert.ok(trouble('q2', m, p, now) > trouble('q1', m, p, now));
});

test('the boss takes the most missed questions, at most eight, and needs at least four', () => {
  const answers: Record<string, { correct: boolean; attempts: number }> = {};
  for (let i = 0; i < 12; i++) answers[`q${i}`] = { correct: i >= 3, attempts: 1 };
  const picked = bossQuestions(course, mastery({}), progress(answers), 1, now).map((q) => q.id);
  assert.equal(picked.length, BOSS_SIZE);
  for (const id of ['q0', 'q1', 'q2']) assert.ok(picked.includes(id), id);
  assert.deepEqual(bossQuestions(course, undefined, progress({ q0: { correct: false, attempts: 1 } }), 1, now), []);
  assert.deepEqual(bossQuestions(course, undefined, undefined, 1, now), []);
});

test('right answers take hit points, wrong ones cost hearts, and the fight ends either way', () => {
  let f = startFight(2);
  f = hit(f, 'a', false);
  assert.equal(f.hearts, BOSS_HEARTS - 1);
  f = hit(f, 'a', true);
  f = hit(f, 'a', true);
  assert.equal(f.hp, 1, 'the same question cannot be hit twice');
  f = hit(f, 'b', true);
  assert.ok(won(f));
  assert.deepEqual(hit(f, 'c', false), f, 'nothing changes after the end');

  let g = startFight(4);
  for (let i = 0; i < BOSS_HEARTS; i++) g = hit(g, 'x', false);
  assert.ok(lost(g));
  assert.ok(!won(g));
});

test('wins are kept per week and course, merged from two devices and read back safely', () => {
  let r = recordWin(undefined, '2026-12-14', 'c');
  r = recordWin(r, '2026-12-14', 'c');
  r = recordWin(r, '2026-12-14', 'd');
  assert.deepEqual(r, { '2026-12-14': ['c', 'd'] });
  assert.equal(bossesBeaten(r), 2);
  assert.deepEqual(mergeBoss(r, { '2026-12-07': ['c'], '2026-12-14': ['e'] }), { '2026-12-14': ['c', 'd', 'e'], '2026-12-07': ['c'] });
  assert.deepEqual(readBoss({ '2026-12-14': ['c'], bad: ['x'], '2026-12-07': [1] }), { '2026-12-14': ['c'] });
});
