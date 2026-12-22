// The plans of all tests together. The nearest test comes first; the ones after it use the days
// that still have room, and leave out what is learned for an earlier test anyway.

import { dayAfter } from './homework.ts';
import { testPlan, type PlanDay, type TestPlan } from './testPlan.ts';
import type { Course, CourseMastery, CourseProgress, TestScope } from './types.ts';

export interface StudyGoal {
  key: string;
  course: Course;
  scope: TestScope;
  due: string;
}

export interface StudyInput {
  goals: readonly StudyGoal[];
  today: string;
  progress: Record<string, CourseProgress | undefined>;
  mastery: Record<string, CourseMastery | undefined>;
  restDays?: readonly number[];
  /** Minutes for each weekday, Sunday first; 0 is a day off. */
  studyTime: readonly number[];
  freeDays?: ReadonlySet<string>;
  minutesOf: (course: Course, lessonId: string) => number;
  trialMinutes: (goal: StudyGoal) => number;
}

export const dayMinutes = (day: Pick<PlanDay, 'steps'>): number => day.steps.reduce((n, s) => n + s.minutes, 0);
export const minutesFor = (studyTime: readonly number[], day: string): number => studyTime[new Date(`${day}T12:00:00`).getDay()] ?? 0;

/** The plan of every goal that has one, by its key. */
export function studyPlans({ goals, today, progress, mastery, restDays = [], studyTime, freeDays, minutesOf, trialMinutes }: StudyInput): Map<string, TestPlan> {
  const out = new Map<string, TestPlan>();
  const busy = new Map<string, number>();
  const learn = new Map<string, Map<string, string>>();
  const days = new Map<string, Set<string>>();
  const off = [...new Set([...restDays, ...studyTime.flatMap((n, day) => (n === 0 ? [day] : []))])];
  for (const goal of [...goals].sort((a, b) => a.due.localeCompare(b.due))) {
    const id = goal.course.id;
    const mine = { learn: learn.get(id) ?? new Map<string, string>(), days: days.get(id) ?? new Set<string>() };
    const plan = testPlan({
      course: goal.course,
      scope: goal.scope,
      due: goal.due,
      today,
      progress: progress[id],
      mastery: mastery[id],
      restDays: off,
      freeDays,
      minutesOf: (lessonId) => minutesOf(goal.course, lessonId),
      trialMinutes: trialMinutes(goal),
      room: (day) => minutesFor(studyTime, day) - (busy.get(day) ?? 0),
      taken: mine
    });
    if (!plan) continue;
    out.set(goal.key, plan);
    for (const { day, steps } of plan.days) {
      busy.set(day, (busy.get(day) ?? 0) + dayMinutes({ steps }));
      for (const step of steps) {
        if (step.kind === 'trial') continue;
        mine.days.add(`${day}:${step.lessonId}`);
        if (step.kind === 'learn') mine.learn.set(step.lessonId, day);
      }
    }
    learn.set(id, mine.learn);
    days.set(id, mine.days);
  }
  return out;
}
