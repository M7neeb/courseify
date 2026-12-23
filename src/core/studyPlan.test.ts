import { test } from 'node:test';
import assert from 'node:assert/strict';
import { dayMinutes, minutesFor, studyPlans, type StudyInput } from './studyPlan.ts';
import type { Block, Course, CourseProgress } from './types.ts';

const quiz = (id: string) => ({ id: `${id}-quiz`, type: 'quiz', questions: [1, 2, 3, 4].map((n) => ({ id: `${id}-q${n}`, kind: 'short-answer', prompt: '?', answer: ['x'] })) }) as unknown as Block;
const course = (id: string, lessons = 6): Course =>
  ({ id, title: id, modules: ['a', 'b'].map((m) => ({ id: m, title: m, lessons: Array.from({ length: lessons / 2 }, (_, i) => ({ id: `${m}${i + 1}`, title: `${m}${i + 1}`, blocks: [quiz(`${m}${i + 1}`)] })) })) }) as unknown as Course;
const goal = (key: string, c: Course, due: string, units = ['a', 'b']) => ({ key, course: c, due, scope: { courseId: c.id, moduleIds: units } });

// 2026-12-22 is a Tuesday.
const TODAY = '2026-12-22';
const plans = (more: Partial<StudyInput> & Pick<StudyInput, 'goals'>) =>
  studyPlans({ today: TODAY, progress: {}, mastery: {}, studyTime: [45, 45, 45, 45, 45, 45, 45], minutesOf: () => 15, trialMinutes: () => 20, ...more });
const learned = (p: ReturnType<typeof plans>, key: string) => p.get(key)!.days.map((d) => [d.day.slice(8), d.steps.filter((s) => s.kind === 'learn').length] as const);
const minutes = (p: ReturnType<typeof plans>, day: string) => [...p.values()].flatMap((x) => x.days).filter((d) => d.day === day).reduce((n, d) => n + dayMinutes(d), 0);

test('a later test is learned for on the days that still have room', () => {
  const near = goal('near', course('x', 8), '2026-12-24');
  const far = goal('far', course('y', 6), '2027-01-02');
  const alone = learned(plans({ goals: [far] }), 'far');
  assert.equal(alone[0]![1], 1);
  const both = plans({ goals: [far, near] });
  // Eight lessons for the near test fill today, so the far one starts later but is still finished.
  assert.equal(learned(both, 'far')[0]![1], 0);
  assert.equal(learned(both, 'far').reduce((n, [, l]) => n + l, 0), 6);
  assert.equal(learned(both, 'near').reduce((n, [, l]) => n + l, 0), 8);
});

test('weekdays with more time get more, and one without any stays free', () => {
  // Nothing on Wednesday, twice as much on Thursday.
  const p = plans({ goals: [goal('t', course('x', 12), '2027-01-01')], studyTime: [30, 30, 30, 0, 60, 30, 30] });
  const by = Object.fromEntries(learned(p, 't'));
  assert.equal(by['23'], undefined);
  assert.ok(by['24']! > by['22']!, JSON.stringify(by));
  assert.equal(Object.values(by).reduce((a, b) => a + b, 0), 12);
});

test('less time today moves the rest to the days that are left, and none at all empties the day', () => {
  const goals = [goal('t', course('x', 8), '2026-12-30')];
  const usual = plans({ goals });
  const some = plans({ goals, only: { day: TODAY, minutes: 15 } });
  const none = plans({ goals, only: { day: TODAY, minutes: 0 } });
  const all = (p: ReturnType<typeof plans>) => learned(p, 't').reduce((n, [, l]) => n + l, 0);
  assert.ok(minutes(some, TODAY) <= 15 && minutes(usual, TODAY) >= minutes(some, TODAY));
  assert.equal(minutes(none, TODAY), 0);
  assert.deepEqual([all(usual), all(some), all(none)], [8, 8, 8]);
  // The day before the test there is nowhere to go, so it stays.
  assert.ok(all(plans({ goals: [goal('t', course('x', 4), '2026-12-23')], only: { day: TODAY, minutes: 15 } })) === 4);
  // It is for one day only.
  assert.equal(minutesFor([45, 45, 45, 45, 45, 45, 45], '2026-12-29', { day: TODAY, minutes: 0 }), 45);
});

test('single days off stay free', () => {
  const p = plans({ goals: [goal('t', course('x'), '2026-12-29')], freeDays: new Set(['2026-12-24', '2026-12-25']) });
  assert.ok(!p.get('t')!.days.some((d) => ['2026-12-24', '2026-12-25'].includes(d.day)));
  assert.equal(learned(p, 't').reduce((n, [, l]) => n + l, 0), 6);
});

test('long lessons get more room than short ones', () => {
  const p = plans({ goals: [goal('t', course('x'), '2026-12-28')], minutesOf: (_, id) => (id === 'a1' ? 60 : 12) });
  const first = p.get('t')!.days[0]!.steps.filter((s) => s.kind === 'learn');
  assert.deepEqual(first.map((s) => s.minutes), [60]);
  const second = p.get('t')!.days[1]!.steps.filter((s) => s.kind === 'learn');
  assert.ok(second.length >= 1 && dayMinutes({ steps: second }) <= 24);
});

test('two tests in the same course do not list a lesson twice', () => {
  const c = course('x');
  const p = plans({ goals: [goal('unit', c, '2026-12-26', ['a']), goal('final', c, '2027-01-02')] });
  const lessons = (key: string) => p.get(key)!.days.flatMap((d) => d.steps.flatMap((s) => (s.kind === 'learn' ? [s.lessonId] : [])));
  assert.deepEqual(lessons('unit'), ['a1', 'a2', 'a3']);
  assert.deepEqual(lessons('final'), ['b1', 'b2', 'b3']);
  assert.equal(p.get('final')!.shared, 3);
  // No lesson is on two lists of the same day.
  for (const { day } of p.get('unit')!.days) {
    const ids = [...p.values()].flatMap((x) => x.days.filter((d) => d.day === day).flatMap((d) => d.steps.flatMap((s) => ('lessonId' in s ? [s.lessonId] : []))));
    assert.equal(new Set(ids).size, ids.length, day);
  }
  // What is learned for the first test comes back for the second one.
  assert.ok(p.get('final')!.days.some((d) => d.steps.some((s) => s.kind === 'practise' && s.lessonId === 'a1')));
});

test('today does not change for either test while it is worked through', () => {
  const c = course('x');
  const goals = [goal('unit', c, '2026-12-25', ['a']), goal('final', c, '2026-12-30'), goal('other', course('y'), '2026-12-29')];
  const today = (p: ReturnType<typeof plans>) => goals.map((g) => p.get(g.key)!.days[0]!.steps.map((s) => ('lessonId' in s ? `${s.kind} ${s.lessonId}` : s.kind)));
  const before = plans({ goals });
  const done = before.get('unit')!.days[0]!.steps.flatMap((s) => (s.kind === 'learn' ? [s.lessonId] : []));
  const progress = { x: { courseId: 'x', completedLessons: done, changed: Object.fromEntries(done.map((id) => [`completedLessons:${id}`, new Date(`${TODAY}T10:00:00`).toISOString()])) } as unknown as CourseProgress };
  assert.deepEqual(today(plans({ goals, progress })), today(before));
  assert.ok(minutes(before, TODAY) > 0);
});
