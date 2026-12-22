import { activeCourses, app, courseSettings, getCourse } from '../../core/state.svelte.ts';
import { skillGate } from '../../core/gating.ts';
import { daysBetween } from '../../core/goals.ts';
import { isDay } from '../../core/listRecords.ts';
import type { Task } from '../../core/homework.ts';
import { calendar } from '../../core/eventsStore.svelte.ts';
import { freeDays } from '../../core/events.ts';
import { courseSkills } from '../../core/mastery.ts';
import { EXAM_SIZES } from '../../core/exercise.ts';
import { homework } from '../../core/homeworkStore.svelte.ts';
import { lessonQuestionCount, readingMinutes } from '../../core/layout.ts';
import { dayMinutes, studyPlans, type StudyGoal } from '../../core/studyPlan.ts';
import { testCourse, type PlanStep, type TestPlan } from '../../core/testPlan.ts';
import type { Course } from '../../core/types.ts';
import { t } from '../../i18n/i18n.ts';

export const taskName = (task: Pick<Task, 'subject' | 'text'>): string => [task.subject, task.text].filter(Boolean).join(': ');

export function whenText(due: string, today: string): string {
  const days = daysBetween(today, due);
  if (days <= 0) return t('testplan.today');
  return days === 1 ? t('testplan.tomorrow') : t('testplan.inDays', { n: days });
}

/** Minutes for a question with its feedback. */
const QUESTION_MINUTES = 0.75;

function lessonMinutes(course: Course, lessonId: string): number {
  const lesson = course.modules.flatMap((m) => m.lessons).find((l) => l.id === lessonId);
  if (!lesson) return 1;
  const settings = courseSettings(course.id);
  return Math.round(readingMinutes(lesson, settings.explanationLanguage, settings.explanationLevel) + lessonQuestionCount(lesson) * QUESTION_MINUTES);
}

function trialMinutes(goal: StudyGoal): number {
  const part = testCourse(goal.course, goal.scope);
  const questions = part ? courseSkills(part).reduce((n, s) => n + s.questionIds.length, 0) : 0;
  return Math.max(5, Math.round(Math.min(EXAM_SIZES[1], questions) * 1.25));
}

/** A test, or the exam a course was given a date for, with the way there. */
export interface Planned {
  key: string;
  /** Missing for the exam of a course. */
  task?: Task;
  course: Course;
  due: string;
  plan: TestPlan;
}

const goalOf = (task: Task): StudyGoal | null => {
  const course = task.study && getCourse(task.study.courseId);
  return task.study && course ? { key: task.id, course, scope: task.study, due: task.due } : null;
};

/** Everything that is being learned for, the nearest first. One plan for all of it, so the days share the work. */
export function allPlans(tasks: readonly Task[], today: string): Planned[] {
  const tests = tasks.filter((x) => x.kind === 'test' && !x.done && x.due >= today);
  const goals = tests.flatMap((task) => goalOf(task) ?? []).filter((g) => !app.meta[g.course.id]?.archived);
  for (const course of activeCourses()) {
    const due = app.meta[course.id]?.examDate;
    if (!due || !isDay(due) || due < today || goals.some((g) => g.course.id === course.id && g.due === due)) continue;
    goals.push({ key: `exam:${course.id}`, course, due, scope: { courseId: course.id, moduleIds: course.modules.map((m) => m.id) } });
  }
  if (goals.length === 0) return [];
  goals.sort((a, b) => a.due.localeCompare(b.due));
  const plans = studyPlans({
    goals,
    today,
    progress: app.progress,
    mastery: app.mastery,
    restDays: app.settings.restDays,
    studyTime: app.settings.studyTime,
    freeDays: freeDays(calendar.events, today, daysBetween(today, goals.at(-1)!.due)),
    minutesOf: lessonMinutes,
    trialMinutes
  });
  return goals.flatMap(({ key, course, due }) => {
    const plan = plans.get(key);
    return plan ? [{ key, task: tests.find((x) => x.id === key), course, due, plan }] : [];
  });
}

/** The plan for a test, from what the learner has done up to now. */
export function planOf(task: Task, today: string): { course: Course; plan: TestPlan } | null {
  // One whose course is archived is planned as well, once it is opened.
  const goal = goalOf(task);
  if (!goal) return null;
  const found = allPlans(homework.tasks, today).find((p) => p.key === task.id);
  if (found) return found;
  const plan = studyPlans({ goals: [goal], today, progress: app.progress, mastery: app.mastery, restDays: app.settings.restDays, studyTime: app.settings.studyTime, minutesOf: lessonMinutes, trialMinutes }).get(task.id);
  return plan ? { course: goal.course, plan } : null;
}

/** Tests still to come that have something to learn from a course, the nearest first. */
export const plannedTests = (tasks: readonly Task[], today: string): (Planned & { task: Task })[] =>
  allPlans(tasks, today).filter((p): p is Planned & { task: Task } => !!p.task && p.due > today);

export interface StudyOn {
  planned: Planned;
  steps: PlanStep[];
  minutes: number;
}

/** What to learn on a day, and for which test. */
export const studyOn = (plans: readonly Planned[], day: string): StudyOn[] =>
  plans.flatMap((planned) => {
    const steps = planned.plan.days.find((d) => d.day === day)?.steps ?? [];
    return steps.length > 0 ? [{ planned, steps, minutes: dayMinutes({ steps }) }] : [];
  });

export function stepHref(step: PlanStep, courseId: string, taskId?: string): string {
  const id = encodeURIComponent(courseId);
  if (step.kind === 'trial') return taskId ? `#/exam/${id}/${encodeURIComponent(taskId)}` : `#/exam/${id}`;
  return `#/${step.kind === 'learn' ? 'course' : 'exercise'}/${id}/${encodeURIComponent(step.lessonId)}`;
}

/** True when today's next lesson cannot be opened because of a lesson that is not on today's list. */
export function isBlocked(steps: readonly PlanStep[], course: Course): boolean {
  const next = steps.find((s) => s.kind === 'learn' && !s.done);
  if (!next || next.kind === 'trial') return false;
  return skillGate(course, app.mastery[course.id], next.lessonId, courseSettings(course.id).gatingMode).locked;
}
