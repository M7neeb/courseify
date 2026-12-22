import { activeCourses, app, courseSettings, getCourse } from '../../core/state.svelte.ts';
import { skillGate } from '../../core/gating.ts';
import { daysBetween } from '../../core/goals.ts';
import type { Task } from '../../core/homework.ts';
import { testPlan, type PlanStep, type TestPlan } from '../../core/testPlan.ts';
import type { Course } from '../../core/types.ts';
import { t } from '../../i18n/i18n.ts';

export const taskName = (task: Pick<Task, 'subject' | 'text'>): string => [task.subject, task.text].filter(Boolean).join(': ');

export function whenText(due: string, today: string): string {
  const days = daysBetween(today, due);
  if (days <= 0) return t('testplan.today');
  return days === 1 ? t('testplan.tomorrow') : t('testplan.inDays', { n: days });
}

/** The plan for a test, from what the learner has done up to now. */
export function planOf(task: Task, today: string): { course: Course; plan: TestPlan } | null {
  const course = task.study && getCourse(task.study.courseId);
  if (!task.study || !course) return null;
  const plan = testPlan({ course, scope: task.study, due: task.due, today, progress: app.progress[course.id], mastery: app.mastery[course.id], restDays: app.settings.restDays });
  return plan && { course, plan };
}

/** Tests still to come that have something to learn from a course, the nearest first. */
export function plannedTests(tasks: readonly Task[], today: string): { task: Task; course: Course; plan: TestPlan }[] {
  const active = new Set(activeCourses().map((c) => c.id));
  return tasks
    .filter((x) => x.kind === 'test' && !x.done && x.due > today && x.study && active.has(x.study.courseId))
    .sort((a, b) => a.due.localeCompare(b.due))
    .flatMap((task) => {
      const found = planOf(task, today);
      return found ? [{ task, ...found }] : [];
    });
}

export function stepHref(step: PlanStep, courseId: string, taskId: string): string {
  const id = encodeURIComponent(courseId);
  if (step.kind === 'trial') return `#/exam/${id}/${encodeURIComponent(taskId)}`;
  return `#/${step.kind === 'learn' ? 'course' : 'exercise'}/${id}/${encodeURIComponent(step.lessonId)}`;
}

/** True when today's next lesson cannot be opened because of a lesson that is not on today's list. */
export function isBlocked(steps: readonly PlanStep[], course: Course): boolean {
  const next = steps.find((s) => s.kind === 'learn' && !s.done);
  if (!next || next.kind === 'trial') return false;
  return skillGate(course, app.mastery[course.id], next.lessonId, courseSettings(course.id).gatingMode).locked;
}
