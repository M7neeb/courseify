// The way to a school test: the lessons, practice and trial tests of the units it covers, spread
// over the days that are left. Worked out new each day from what was done before that day, so a
// missed day moves on by itself and today's list stays the same while it is worked through.
// studyPlan.ts puts the plans of several tests next to each other.

import { dayKey } from './activity.ts';
import { daysBetween, readiness } from './goals.ts';
import { dayAfter } from './homework.ts';
import { courseSkills, isMasterable, MASTERY, skillPoints } from './mastery.ts';
import type { Course, CourseMastery, CourseProgress, Hard, Known, TestScope } from './types.ts';

/** Steps in a day besides the lessons that have to be learned. */
const STEPS = 3;
/** Days between two trial tests; the day before the test always has one. */
const TRIAL_GAP = 7;
/** Answers in a day that count as having practised a lesson. */
const PRACTICE_ANSWERS = 3;

/** A step in a course: its lessons and trial tests. */
export type CourseStep = { kind: 'learn' | 'practise'; lessonId: string; title: string; done: boolean; minutes: number } | { kind: 'trial'; done: boolean; minutes: number };
/** A step without one (topicPlan.ts): a topic, or the look over everything on the last day. */
export type TopicStep = { kind: 'topic'; topicId: string; title: string; repeat: boolean; done: boolean; minutes: number } | { kind: 'check'; done: boolean; minutes: number };
export type PlanStep = CourseStep | TopicStep;

export interface PlanDay<S = PlanStep> {
  day: string;
  steps: S[];
}

export interface TestPlan<S = PlanStep> {
  /** 0 on the day of the test. */
  daysLeft: number;
  /** 0-100, for the units of the test only. */
  ready: number;
  lessonsDone: number;
  lessonsTotal: number;
  /** Lessons that a nearer test has already put on its own list. */
  shared: number;
  /** Today first, also when there is nothing to do; later days only when they have steps. */
  days: PlanDay<S>[];
}

/** The course with only the units of the test, or null when none of them exist any more. */
export function testCourse(course: Course, scope: Pick<TestScope, 'moduleIds'>): Course | null {
  const modules = course.modules.filter((m) => scope.moduleIds.includes(m.id));
  return modules.length > 0 ? { ...course, modules, finalExam: undefined } : null;
}

/** Days to wait before a lesson is practised again: the better it is known, the longer. */
function gapFor(points: number): number {
  if (points < MASTERY.points.familiar) return 1;
  if (points < MASTERY.points.proficient) return 2;
  return points < MASTERY.points.mastered ? 3 : 5;
}

/** Hard units take longer; what is mostly known already is gone through faster. */
const SLOWER: Record<Hard, number> = { 1: 0.8, 2: 1, 3: 1.4 };
const QUICKER: Record<Known, number> = { 0: 1, 1: 0.9, 2: 0.6, 3: 1 };

function raised(points: number): number {
  if (points < MASTERY.points.familiar) return MASTERY.points.familiar;
  return points < MASTERY.points.proficient ? MASTERY.points.proficient : MASTERY.points.mastered;
}

interface LessonState {
  id: string;
  title: string;
  hasQuestions: boolean;
  minutes: number;
  /** The day a nearer test has it down for. */
  ahead: string;
  learned: boolean;
  /** The last day it was worked on, before the day being planned. */
  last: string | null;
  points: number;
  answersToday: number;
  hard: Hard;
}

export interface PlanInput {
  course: Course;
  scope: TestScope;
  due: string;
  today: string;
  progress?: CourseProgress;
  mastery?: CourseMastery;
  /** Weekdays off, 0 for Sunday. */
  restDays?: readonly number[];
  /** Single days off. */
  freeDays?: ReadonlySet<string>;
  /** Minutes each lesson takes; without it all count the same. */
  minutesOf?: (lessonId: string) => number;
  trialMinutes?: number;
  /** Minutes left on a day next to everything else that is planned; without it every day is alike. */
  room?: (day: string) => number;
  /** What nearer tests in the same course have planned already. */
  taken?: Taken;
}

export interface Taken {
  /** Lesson id -> the day it will be learned. */
  learn: ReadonlyMap<string, string>;
  /** "day:lessonId" of everything that is learned or practised. */
  days: ReadonlySet<string>;
}

/** Minutes to go over a lesson again. */
export const PRACTISE_MINUTES = 8;

/** Null when the units are gone or the test is over. */
export function testPlan({ course, scope, due, today, progress, mastery, restDays = [], freeDays, minutesOf = () => 1, trialMinutes = 20, room: roomOn = () => 1, taken }: PlanInput): TestPlan<CourseStep> | null {
  const part = testCourse(course, scope);
  const daysLeft = daysBetween(today, due);
  if (!part || daysLeft < 0) return null;
  const now = new Date(`${today}T12:00:00`);
  const dayOf = (iso: string | undefined) => (iso ? dayKey(new Date(iso)) : '');

  const skills = new Map(courseSkills(part).filter(isMasterable).map((s) => [s.id, s]));
  const completed = new Set(progress?.completedLessons ?? []);
  const answersToday = new Map<string, number>();
  const lastBefore = new Map<string, string>();
  for (const entry of mastery?.mistakes ?? []) {
    const day = dayOf(entry.at);
    if (day === today) answersToday.set(entry.skillId, (answersToday.get(entry.skillId) ?? 0) + 1);
    else if (day < today && day > (lastBefore.get(entry.skillId) ?? '')) lastBefore.set(entry.skillId, day);
  }
  const doneToday = new Set<string>();
  const lessons: LessonState[] = part.modules.flatMap((m) => {
    const { hard, known: before } = scope.rate?.[m.id] ?? { hard: 2, known: 0 };
    return m.lessons.filter((l) => l.blocks.length > 0).map((l) => {
      const at = dayOf(progress?.changed?.[`completedLessons:${l.id}`]);
      if (completed.has(l.id) && at === today) doneToday.add(l.id);
      const practised = dayOf(mastery?.skills[l.id]?.lastPracticedAt);
      const last = [lastBefore.get(l.id) ?? '', at < today ? at : '', practised < today ? practised : ''].sort().at(-1);
      return {
        id: l.id,
        title: l.title,
        hasQuestions: skills.has(l.id),
        hard,
        minutes: Math.max(1, Math.round(minutesOf(l.id) * SLOWER[hard] * QUICKER[before])),
        ahead: completed.has(l.id) ? '' : (taken?.learn.get(l.id) ?? ''),
        // A unit that is known well is only practised, as long as its lessons have questions.
        learned: (completed.has(l.id) && !doneToday.has(l.id)) || (before === 3 && skills.has(l.id) && !doneToday.has(l.id)),
        last: last || null,
        points: skillPoints(mastery, l.id, now),
        answersToday: answersToday.get(l.id) ?? 0
      };
    });
  });
  const plan: TestPlan<CourseStep> = {
    daysLeft,
    ready: readiness(part, progress, mastery, now),
    lessonsDone: lessons.filter((l) => completed.has(l.id)).length,
    lessonsTotal: lessons.length,
    shared: lessons.filter((l) => l.ahead).length,
    days: []
  };

  const all = Array.from({ length: daysLeft }, (_, i) => dayAfter(today, i));
  const working = all.filter((d) => !freeDays?.has(d) && !restDays.includes(new Date(`${d}T12:00:00`).getDay()));
  const days = working.length > 0 ? working : all;
  const trialDays = (scope.trials ?? []).map((x) => dayOf(x.at));
  const trialToday = trialDays.includes(today);
  let lastTrial = trialDays.filter((d) => d < today).sort().at(-1) ?? '';

  const planDay = (day: string, index: number): CourseStep[] => {
    const isToday = day === today;
    const lastDay = index === days.length - 1;
    const steps: CourseStep[] = [];
    for (const l of lessons) if (!l.learned && l.ahead && l.ahead < day) Object.assign(l, { learned: true, last: l.ahead, points: Math.max(l.points, MASTERY.points.familiar) });
    const free = (l: LessonState) => !taken?.days.has(`${day}:${l.id}`);
    const known = lessons.filter((l) => l.learned && l.hasQuestions);

    const open = lessons.filter((l) => !l.learned && !l.ahead);
    // The last day stays free of new lessons, and with more time so do the days before it.
    const learnDays = days.length >= 5 ? Math.ceil((days.length - 1) * 0.75) : Math.max(1, days.length - 1);
    const finished = isToday ? open.filter((l) => doneToday.has(l.id)) : [];
    const learn = [...finished];
    if (index < learnDays) {
      // Each day takes its share of the minutes that are left, by how much room it has.
      const rooms = days.slice(index, learnDays).map((d) => Math.max(0, roomOn(d)));
      const sum = rooms.reduce((a, b) => a + b, 0);
      const total = open.reduce((n, l) => n + l.minutes, 0);
      const share = sum > 0 ? (total * rooms[0]!) / sum : total / rooms.length;
      let minutes = learn.reduce((n, l) => n + l.minutes, 0);
      for (const l of open) {
        if (minutes >= share - 1e-9) break;
        if (learn.includes(l)) continue;
        learn.push(l);
        minutes += l.minutes;
      }
    }
    for (const l of learn) if (!isToday || free(l)) steps.push({ kind: 'learn', lessonId: l.id, title: l.title, done: isToday && doneToday.has(l.id), minutes: l.minutes });

    const trialDue = skills.size > 0 && (lastDay || (open.length === 0 && lessons.every((l) => l.learned) && index <= days.length - 4 && (!lastTrial || daysBetween(lastTrial, day) >= TRIAL_GAP)));
    const trial = trialDue || (isToday && trialToday);

    const room = Math.max(1, STEPS - learn.length - (trial ? 1 : 0));
    const practised = isToday ? known.filter((l) => free(l) && l.answersToday >= PRACTICE_ANSWERS).slice(0, room) : [];
    const ripe = known
      .filter((l) => free(l) && (!isToday || l.answersToday < PRACTICE_ANSWERS) && (!l.last || daysBetween(l.last, day) >= Math.max(1, gapFor(l.points) - (l.hard === 3 ? 1 : 0))))
      // One that was begun today keeps its place, although its points have moved.
      .sort((a, b) => (isToday ? Math.sign(b.answersToday) - Math.sign(a.answersToday) : 0) || a.points - b.points || b.hard - a.hard || (a.last ?? '').localeCompare(b.last ?? ''));
    const practise = [...practised, ...ripe.slice(0, room - practised.length)];
    for (const l of practise) steps.push({ kind: 'practise', lessonId: l.id, title: l.title, done: practised.includes(l), minutes: PRACTISE_MINUTES });
    if (trial) steps.push({ kind: 'trial', done: isToday && trialToday, minutes: trialMinutes });

    for (const l of learn) Object.assign(l, { learned: true, last: day, points: Math.max(l.points, MASTERY.points.familiar) });
    for (const l of practise) Object.assign(l, { last: day, points: raised(l.points) });
    if (isToday) for (const l of known) if (l.answersToday >= PRACTICE_ANSWERS) l.last = day;
    if (trial) lastTrial = day;
    return steps;
  };

  // On a day off, or the day of the test, what was done anyway still shows.
  if (days[0] !== today) {
    const extra = lessons.filter((l) => doneToday.has(l.id) && !taken?.days.has(`${today}:${l.id}`));
    plan.days.push({ day: today, steps: extra.map((l) => ({ kind: 'learn', lessonId: l.id, title: l.title, done: true, minutes: l.minutes })) });
    for (const l of extra) Object.assign(l, { learned: true, last: today });
  }
  days.forEach((day, index) => {
    const steps = planDay(day, index);
    if (steps.length > 0 || day === today) plan.days.push({ day, steps });
  });
  return plan;
}
