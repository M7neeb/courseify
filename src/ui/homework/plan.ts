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
import { homeworkDays } from '../../core/homeworkPlan.ts';
import { dayMinutes, minutesFor, studyPlans, type CourseGoal, type StudyGoal } from '../../core/studyPlan.ts';
import { testCourse, type PlanStep, type TestPlan } from '../../core/testPlan.ts';
import { grades } from '../../core/gradesStore.svelte.ts';
import { schoolCourses } from '../../core/schoolStore.svelte.ts';
import { subjectIn, subjectKey } from '../../core/subjects.ts';
import { average } from '../../core/grades.ts';
import { hardFrom, topicsIn } from '../../core/topicPlan.ts';
import type { CourseItem } from '../../core/school/types.ts';
import type { Course, Hard, Topic } from '../../core/types.ts';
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

function trialMinutes(goal: CourseGoal): number {
  const part = testCourse(goal.course, goal.scope);
  const questions = part ? courseSkills(part).reduce((n, s) => n + s.questionIds.length, 0) : 0;
  return Math.max(5, Math.round(Math.min(EXAM_SIZES[1], questions) * 1.25));
}

/** A test, or the exam a course was given a date for, with the way there. */
export interface Planned {
  key: string;
  /** Missing for the exam of a course. */
  task?: Task;
  /** Missing for a test that is learned for by topics. */
  course?: Course;
  due: string;
  plan: TestPlan;
}

/** How hard a subject is likely to be, going by its latest scale of marks. */
export function subjectHard(subject: string): Hard {
  const marks = subject ? grades.marks.filter((m) => subjectKey(m.subject) === subjectKey(subject)) : [];
  const scale = marks[0]?.scale;
  return scale ? hardFrom(average(marks.filter((m) => m.scale === scale)), scale) : 2;
}

/** What a test covers. Until the learner says, it is what the teacher wrote, or the subject as a whole. */
export function topicsOf(task: Task): Topic[] {
  if (task.topics) return task.topics;
  const hard = subjectHard(task.subject);
  const names = topicsIn(task.text);
  return (names.length > 0 ? names : [task.text || task.subject]).map((name) => ({ id: `auto:${name}`, name, hard, known: 1 }));
}

const goalOf = (task: Task): StudyGoal | null => {
  if (!task.study) return { key: task.id, due: task.due, topics: topicsOf(task), log: task.log };
  const course = getCourse(task.study.courseId);
  return course ? { key: task.id, course, scope: task.study, due: task.due } : null;
};

/** The Moodle room of a subject. */
const roomOf = (subject: string) => (subject ? schoolCourses().filter((c) => subjectIn(c.name, [{ key: subjectKey(subject), name: subject }])) : []);

/** Section names that say nothing about what is in them. */
const PLAIN = /^(allgemein(es)?|general|start|willkommen.*|organisatorisches|ank[üu]ndigungen|announcements|(thema|topic|woche|week|abschnitt|section)\s*\d+|\d.*\d)$/i;
/** Topics to pick from: the sections of the course room. */
export const topicIdeas = (task: Task): string[] => {
  const has = new Set(topicsOf(task).map((x) => x.name.toLocaleLowerCase('de')));
  return [...new Set(roomOf(task.subject).flatMap((c) => c.items.map((x) => (x.section ?? '').trim())))].filter((x) => x.length > 2 && x.length < 80 && !PLAIN.test(x) && !has.has(x.toLocaleLowerCase('de'))).slice(0, 12);
};

const words = (text: string) => (text.toLocaleLowerCase('de').match(/[\p{L}\d]{4,}/gu) ?? []).map((w) => w.slice(0, 7));
/** Files and links from the course room that belong to a topic. */
export function materialFor(subject: string, topic: string): CourseItem[] {
  const wanted = words(topic);
  if (wanted.length === 0) return [];
  const hits = (text: string) => { const has = words(text); return wanted.filter((w) => has.includes(w)).length; };
  return roomOf(subject)
    .flatMap((c) => c.items)
    .map((item) => ({ item, score: hits(item.name) * 2 + hits(item.section ?? '') }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, 4)
    .map((x) => x.item);
}

/** The days homework is planned for, next to the plans it was fitted around. */
const homeworkOf = new WeakMap<readonly Planned[], Map<string, string>>();
export const homeworkOn = (plans: readonly Planned[], day: string): string[] => [...(homeworkOf.get(plans) ?? [])].flatMap(([id, on]) => (on === day ? [id] : []));

/** Everything that is being learned for, the nearest first, and the homework. One plan for all of it, so the days share the work. */
export function allPlans(tasks: readonly Task[], today: string): Planned[] {
  const plans = testPlans(tasks, today);
  const free = freeDays(calendar.events, today, 60);
  homeworkOf.set(plans, homeworkDays({
    tasks,
    today,
    room: (day) => minutesFor(app.settings.studyTime, day) - studyOn(plans, day).reduce((n, s) => n + s.minutes, 0),
    isFree: (day) => free.has(day) || app.settings.restDays.includes(new Date(`${day}T12:00:00`).getDay())
  }));
  return plans;
}

function testPlans(tasks: readonly Task[], today: string): Planned[] {
  const tests = tasks.filter((x) => x.kind === 'test' && !x.done && x.due >= today);
  const goals = tests.flatMap((task) => goalOf(task) ?? []).filter((g) => !('course' in g) || !app.meta[g.course.id]?.archived);
  for (const course of activeCourses()) {
    const due = app.meta[course.id]?.examDate;
    if (!due || !isDay(due) || due < today || goals.some((g) => 'course' in g && g.course.id === course.id && g.due === due)) continue;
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
  return goals.flatMap((goal) => {
    const { key, due } = goal;
    const plan = plans.get(key);
    return plan ? [{ key, task: tests.find((x) => x.id === key), ...('course' in goal ? { course: goal.course } : {}), due, plan }] : [];
  });
}

/** The plan for a test, from what the learner has done up to now. */
export function planOf(task: Task, today: string): { course?: Course; plan: TestPlan } | null {
  // One whose course is archived is planned as well, once it is opened.
  const goal = goalOf(task);
  if (!goal) return null;
  const found = allPlans(homework.tasks, today).find((p) => p.key === task.id);
  if (found) return found;
  const plan = studyPlans({ goals: [goal], today, progress: app.progress, mastery: app.mastery, restDays: app.settings.restDays, studyTime: app.settings.studyTime, minutesOf: lessonMinutes, trialMinutes }).get(task.id);
  return plan ? { ...('course' in goal ? { course: goal.course } : {}), plan } : null;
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

export function stepHref(step: PlanStep, courseId = '', taskId?: string): string {
  if (step.kind === 'topic' || step.kind === 'check') return `#/homework/plan/${encodeURIComponent(taskId ?? '')}`;
  const id = encodeURIComponent(courseId);
  if (step.kind === 'trial') return taskId ? `#/exam/${id}/${encodeURIComponent(taskId)}` : `#/exam/${id}`;
  return `#/${step.kind === 'learn' ? 'course' : 'exercise'}/${id}/${encodeURIComponent(step.lessonId)}`;
}

/** True when today's next lesson cannot be opened because of a lesson that is not on today's list. */
export function isBlocked(steps: readonly PlanStep[], course: Course): boolean {
  const next = steps.find((s) => s.kind === 'learn' && !s.done);
  if (!next || !('lessonId' in next)) return false;
  return skillGate(course, app.mastery[course.id], next.lessonId, courseSettings(course.id).gatingMode).locked;
}
