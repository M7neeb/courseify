import { test } from 'node:test';
import assert from 'node:assert/strict';
import { testCourse, testPlan, type PlanInput, type TestPlan } from './testPlan.ts';
import type { Block, Course, CourseMastery, CourseProgress } from './types.ts';

const quiz = (id: string) => ({ id: `${id}-quiz`, type: 'quiz', questions: [1, 2, 3, 4].map((n) => ({ id: `${id}-q${n}`, kind: 'short-answer', prompt: '?', answer: ['x'] })) }) as unknown as Block;
const lesson = (id: string) => ({ id, title: `Lesson ${id}`, blocks: [quiz(id)] });
const course = (perUnit = 3): Course =>
  ({ id: 'c', title: 'C', modules: ['a', 'b', 'x'].map((m) => ({ id: m, title: m, lessons: Array.from({ length: perUnit }, (_, i) => lesson(`${m}${i + 1}`)) })) }) as unknown as Course;

// 2026-12-22 is a Tuesday.
const TODAY = '2026-12-22';
const iso = (day: string, hour = 12) => new Date(`${day}T${String(hour).padStart(2, '0')}:00:00`).toISOString();
const progress = (done: Record<string, string>): CourseProgress =>
  ({ courseId: 'c', completedLessons: Object.keys(done), changed: Object.fromEntries(Object.entries(done).map(([id, day]) => [`completedLessons:${id}`, iso(day)])) }) as unknown as CourseProgress;
/** Points of a lesson, and how often it was answered on which days. */
const mastery = (skills: Record<string, { points: number; answers: Record<string, number> }>): CourseMastery =>
  ({
    courseId: 'c',
    skills: Object.fromEntries(Object.entries(skills).map(([id, s]) => [id, { skillId: id, points: s.points, firstTry: {}, lastPracticedAt: iso(Object.keys(s.answers).sort().at(-1)!), updatedAt: '' }])),
    mistakes: Object.entries(skills).flatMap(([id, s]) => Object.entries(s.answers).flatMap(([day, n]) => Array.from({ length: n }, () => ({ questionId: `${id}-q1`, skillId: id, moduleId: null, given: '', correct: true, at: iso(day) })))),
    updatedAt: ''
  }) as unknown as CourseMastery;
const plan = (more: Partial<PlanInput> = {}): TestPlan => testPlan({ course: course(), scope: { courseId: 'c', moduleIds: ['a', 'b'] }, due: '2026-12-30', today: TODAY, ...more })!;
const show = (p: TestPlan, day: number) => p.days[day]!.steps.map((s) => `${s.done ? '+' : ''}${s.kind}${'lessonId' in s ? ` ${s.lessonId}` : ''}`);

test('only the units of the test count, in course order, and every lesson comes up once', () => {
  const p = plan();
  const learned = p.days.flatMap((d) => d.steps).flatMap((s) => (s.kind === 'learn' ? [s.lessonId] : []));
  assert.deepEqual(learned, ['a1', 'a2', 'a3', 'b1', 'b2', 'b3']);
  assert.deepEqual([p.daysLeft, p.lessonsDone, p.lessonsTotal, p.ready], [8, 0, 6, 0]);
  assert.equal(p.days[0]!.day, TODAY);
  assert.ok(p.days.every((d) => d.day < '2026-12-30'));
});

test('the last day has a trial test and nothing new, and lessons come back on a later day', () => {
  const p = plan();
  const last = p.days.at(-1)!;
  assert.equal(last.day, '2026-12-29');
  assert.ok(last.steps.some((s) => s.kind === 'trial'));
  assert.ok(!last.steps.some((s) => s.kind === 'learn'));
  const dayOf = (kind: string, id: string) => p.days.find((d) => d.steps.some((s) => s.kind === kind && 'lessonId' in s && s.lessonId === id))?.day;
  for (const id of ['a1', 'a2', 'a3', 'b1']) assert.ok(dayOf('practise', id)! > dayOf('learn', id)!, id);
});

test('today keeps its list while it is worked through', () => {
  const before = progress({ a1: '2026-12-20', a2: '2026-12-21' });
  const m = (today: number) => mastery({ a1: { points: 50, answers: { '2026-12-20': 4, ...(today ? { [TODAY]: today } : {}) } }, a2: { points: 50, answers: { '2026-12-21': 4 } } });
  assert.deepEqual(show(plan({ progress: before, mastery: m(0) }), 0), ['learn a3', 'practise a1']);
  assert.deepEqual(show(plan({ progress: before, mastery: m(1) }), 0), ['learn a3', 'practise a1']);
  assert.deepEqual(show(plan({ progress: before, mastery: m(4) }), 0), ['learn a3', '+practise a1']);
  const after = progress({ a1: '2026-12-20', a2: '2026-12-21', a3: TODAY });
  const p = plan({ progress: after, mastery: m(4) });
  assert.deepEqual(show(p, 0), ['+learn a3', '+practise a1']);
  assert.equal(p.lessonsDone, 3);
  // The next day goes on with the next lesson.
  assert.ok(show(plan({ progress: after, mastery: m(4), today: '2026-12-23' }), 0).includes('learn b1'));
});

test('a missed day is made up for, and more lessons than planned are all ticked', () => {
  const late = plan({ due: '2026-12-24' });
  assert.deepEqual(show(late, 0).filter((s) => s.startsWith('learn')).length, 6);
  assert.deepEqual(show(late, 1).filter((s) => s.startsWith('learn')), []);
  const keen = plan({ progress: progress({ a1: TODAY, a2: TODAY, a3: TODAY }) });
  assert.deepEqual(show(keen, 0).filter((s) => s.includes('learn')), ['+learn a1', '+learn a2', '+learn a3']);
});

test('one day left holds everything, the day of the test holds nothing, afterwards there is no plan', () => {
  const tight = plan({ due: '2026-12-23' });
  assert.equal(tight.days.length, 1);
  assert.equal(show(tight, 0).filter((s) => s.startsWith('learn')).length, 6);
  assert.ok(show(tight, 0).includes('trial'));
  assert.deepEqual(plan({ due: TODAY }).days, [{ day: TODAY, steps: [] }]);
  assert.equal(testPlan({ course: course(), scope: { courseId: 'c', moduleIds: ['a'] }, due: '2026-12-21', today: TODAY }), null);
});

test('days off stay free, unless there is no other day', () => {
  const p = plan({ restDays: [2] });
  assert.deepEqual(p.days[0], { day: TODAY, steps: [] });
  assert.ok(p.days.every((d) => d.day === TODAY || new Date(`${d.day}T12:00:00`).getDay() !== 2));
  assert.deepEqual(show(plan({ restDays: [2], progress: progress({ a1: TODAY }) }), 0), ['+learn a1']);
  assert.ok(show(plan({ restDays: [2], due: '2026-12-23' }), 0).length > 0);
});

test('with everything learned a trial test comes at once, then again after a week and on the last day', () => {
  const done = progress(Object.fromEntries(['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].map((id) => [id, '2026-12-01'])));
  const trials = (p: TestPlan) => p.days.filter((d) => d.steps.some((s) => s.kind === 'trial')).map((d) => d.day);
  const long = { progress: done, due: '2027-01-05' };
  assert.deepEqual(trials(plan(long)), ['2026-12-22', '2026-12-29', '2027-01-04']);
  const scope = { courseId: 'c', moduleIds: ['a', 'b'], trials: [{ at: iso(TODAY), right: 8, total: 10 }] };
  assert.ok(show(plan({ ...long, scope }), 0).includes('+trial'));
  assert.deepEqual(trials(plan({ ...long, scope, today: '2026-12-23' })), ['2026-12-29', '2027-01-04']);
});

test('the weakest lesson is practised first, and never more than three steps besides new lessons', () => {
  const done = progress(Object.fromEntries(['a1', 'a2', 'a3', 'b1', 'b2', 'b3'].map((id) => [id, '2026-12-01'])));
  const day = { '2026-12-10': 4 };
  const p = plan({ progress: done, mastery: mastery({ a1: { points: 80, answers: day }, a2: { points: 10, answers: day }, a3: { points: 50, answers: day }, b1: { points: 80, answers: day }, b2: { points: 80, answers: day }, b3: { points: 80, answers: day } }) });
  assert.deepEqual(show(p, 0), ['practise a2', 'practise a3', 'trial']);
  assert.ok(p.days.every((d) => d.steps.length <= 3));
});

test('a trial test that touches every lesson does not flood the list', () => {
  const ids = ['a1', 'a2', 'a3', 'b1', 'b2', 'b3'];
  const p = plan({
    progress: progress(Object.fromEntries(ids.map((id) => [id, '2026-12-01']))),
    mastery: mastery(Object.fromEntries(ids.map((id) => [id, { points: 50, answers: { [TODAY]: 3 } }]))),
    scope: { courseId: 'c', moduleIds: ['a', 'b'], trials: [{ at: iso(TODAY), right: 9, total: 18 }] }
  });
  assert.equal(p.days[0]!.steps.length, 3);
  assert.ok(p.days[0]!.steps.every((s) => s.done));
});

test('units that are gone are left out; with none left there is no plan', () => {
  assert.equal(plan({ scope: { courseId: 'c', moduleIds: ['a', 'gone'] } }).lessonsTotal, 3);
  assert.equal(testCourse(course(), { moduleIds: ['gone'] }), null);
  assert.equal(testPlan({ course: course(), scope: { courseId: 'c', moduleIds: ['gone'] }, due: '2026-12-30', today: TODAY }), null);
});

test('lessons without questions are learned but never practised, and need no trial test', () => {
  const reading = { id: 'c', title: 'C', modules: [{ id: 'a', title: 'a', lessons: [{ id: 'a1', title: 'Read', blocks: [{ id: 'b', type: 'text' }] }, { id: 'a2', title: 'Empty', blocks: [] }] }] } as unknown as Course;
  const p = plan({ course: reading, scope: { courseId: 'c', moduleIds: ['a'] } });
  assert.deepEqual(p.days.flatMap((d) => d.steps), [{ kind: 'learn', lessonId: 'a1', title: 'Read', done: false, minutes: 1 }]);
});

test('a hard unit takes longer, and one that is known well is only practised', () => {
  const at = (rate = {}) => plan({ scope: { courseId: 'c', moduleIds: ['a', 'b'], rate }, minutesOf: () => 10 });
  const steps = (p: TestPlan) => p.days.flatMap((d) => d.steps).filter((s) => 'lessonId' in s && s.lessonId.startsWith('a'));
  assert.ok(steps(at()).some((s) => s.kind === 'learn' && s.minutes === 10));
  assert.ok(steps(at({ a: { hard: 3, known: 0 } })).filter((s) => s.kind === 'learn').every((s) => s.minutes === 14));
  const known = steps(at({ a: { hard: 2, known: 3 } }));
  assert.ok(known.length > 0 && known.every((s) => s.kind === 'practise'));
});
