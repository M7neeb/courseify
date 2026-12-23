// The plans of all tests together. The nearest test comes first; the ones after it use the days
// that still have room, and leave out what is learned for an earlier test anyway.

import { dayAfter } from './homework.ts';
import { testPlan, type PlanDay, type TestPlan } from './testPlan.ts';
import { topicPlan } from './topicPlan.ts';
import type { Course, CourseMastery, CourseProgress, StudyLog, TestScope, Topic } from './types.ts';

export interface CourseGoal {
  key: string;
  course: Course;
  scope: TestScope;
  due: string;
}

/** A test without a course. */
export interface TopicGoal {
  key: string;
  due: string;
  topics: readonly Topic[];
  log?: readonly StudyLog[];
}

export type StudyGoal = CourseGoal | TopicGoal;

export interface StudyInput {
  goals: readonly StudyGoal[];
  today: string;
  progress: Record<string, CourseProgress | undefined>;
  mastery: Record<string, CourseMastery | undefined>;
  restDays?: readonly number[];
  /** Minutes for each weekday, Sunday first; 0 is a day off. */
  studyTime: readonly number[];
  /** One day with its own time. */
  only?: OneDay | null;
  freeDays?: ReadonlySet<string>;
  minutesOf: (course: Course, lessonId: string) => number;
  trialMinutes: (goal: CourseGoal) => number;
}

/** Topics are not started earlier than this before the test: by then the first ones would be forgotten again. */
const AHEAD = 14;

export const dayMinutes = (day: Pick<PlanDay, 'steps'>): number => day.steps.reduce((n, s) => n + s.minutes, 0);
export interface OneDay {
  day: string;
  minutes: number;
}
/** The time for studying on a day: its own, or what its weekday has. */
export const minutesFor = (studyTime: readonly number[], day: string, only?: OneDay | null): number => (only?.day === day ? only.minutes : (studyTime[new Date(`${day}T12:00:00`).getDay()] ?? 0));

/** The plan of every goal that has one, by its key. */
export function studyPlans({ goals, today, progress, mastery, restDays = [], studyTime, only, freeDays: taken, minutesOf, trialMinutes }: StudyInput): Map<string, TestPlan> {
  const out = new Map<string, TestPlan>();
  const busy = new Map<string, number>();
  const learn = new Map<string, Map<string, string>>();
  const days = new Map<string, Set<string>>();
  // A day without any time is as good as a day off.
  const freeDays = only?.minutes === 0 ? new Set([...(taken ?? []), only.day]) : taken;
  const off = [...new Set([...restDays, ...studyTime.flatMap((n, day) => (n === 0 ? [day] : []))])];
  for (const goal of [...goals].sort((a, b) => a.due.localeCompare(b.due))) {
    const room = (day: string) => minutesFor(studyTime, day, only) - (busy.get(day) ?? 0);
    if (!('course' in goal)) {
      const plan = topicPlan({ topics: goal.topics, log: goal.log, due: goal.due, today, restDays: off, freeDays, room, from: dayAfter(goal.due, -AHEAD) });
      if (!plan) continue;
      out.set(goal.key, plan);
      for (const { day, steps } of plan.days) busy.set(day, (busy.get(day) ?? 0) + dayMinutes({ steps }));
      continue;
    }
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
      room,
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
