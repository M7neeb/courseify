// A test that has no course: what it covers, how hard that is and how well it is known decide how often
// each topic comes up. Like testPlan.ts it is worked out new every day from what was done before that day.

import { dayKey } from './activity.ts';
import { daysBetween } from './goals.ts';
import { dayAfter } from './homework.ts';
import type { TestPlan, TopicStep } from './testPlan.ts';
import type { Hard, Known, StudyLog, Topic } from './types.ts';

/** Minutes to learn a topic from nothing. */
const LEARN: Record<Hard, number> = { 1: 25, 2: 50, 3: 80 };
/** The part of it that is left when some is known. Nothing left still means going over it. */
const LEFT: Record<Known, number> = { 0: 1, 1: 0.7, 2: 0.35, 3: 0 };
const START: Record<Known, number> = { 0: 0, 1: 0.25, 2: 0.55, 3: 0.8 };
/** Longer than this is split over two days: that sticks better. */
const SESSION = 30;
/** Days until a learned topic comes back, by how well it sits. */
const GAPS = [1, 2, 3, 5];
const REPEATS = 2;
const five = (n: number) => Math.max(5, Math.round(n / 5) * 5);

export interface TopicPlanInput {
  topics: readonly Topic[];
  log?: readonly StudyLog[];
  due: string;
  today: string;
  restDays?: readonly number[];
  freeDays?: ReadonlySet<string>;
  room?: (day: string) => number;
  /** A test that is far off does not have to be started yet: the first day that counts. */
  from?: string;
}

interface State {
  topic: Topic;
  /** Sessions still to go, and how long each is. */
  open: number;
  minutes: number;
  /** 0-3: how well it sits once it is learned. */
  strength: number;
  last: string;
  progress: number;
}

function stateOf(topic: Topic, log: readonly StudyLog[], dayOf: (at: string) => string): State {
  const total = LEARN[topic.hard] * LEFT[topic.known];
  const needed = total > 0 ? Math.ceil(total / SESSION) : 0;
  const mine = log.filter((x) => x.topic === topic.id);
  // A session that went badly has to be done again.
  const good = mine.filter((x) => x.went !== 'bad').length;
  const open = Math.max(0, needed - good);
  const after = mine.slice(-3);
  const strength = Math.max(0, Math.min(3, topic.known + after.filter((x) => x.went === 'good').length - 2 * after.filter((x) => x.went === 'bad').length));
  const start = START[topic.known];
  const learned = needed > 0 ? start + (0.85 - start) * Math.min(1, good / needed) : start;
  const extra = 0.05 * Math.max(0, mine.filter((x) => x.went === 'good').length - needed);
  const slip = mine.at(-1)?.went === 'bad' ? 0.15 : 0;
  return { topic, open, minutes: needed > 0 ? five(total / needed) : 0, strength, last: mine.length > 0 ? dayOf(mine.at(-1)!.at) : '', progress: Math.max(0, Math.min(1, learned + extra - slip)) };
}

export const repeatMinutes = (hard: Hard): number => (hard === 3 ? 15 : 10);

/** Null when nothing is to be planned or the test is over. */
export function topicPlan({ topics, log = [], due, today, restDays = [], freeDays, room = () => 1, from = today }: TopicPlanInput): TestPlan<TopicStep> | null {
  const daysLeft = daysBetween(today, due);
  if (topics.length === 0 || daysLeft < 0) return null;
  const dayOf = (at: string) => dayKey(new Date(at));
  const sorted = [...log].sort((a, b) => a.at.localeCompare(b.at));
  const before = sorted.filter((x) => dayOf(x.at) < today);
  const now = sorted.filter((x) => dayOf(x.at) >= today);
  const states = topics.map((x) => stateOf(x, before, dayOf));
  const current = topics.map((x) => stateOf(x, sorted, dayOf));
  const weight = topics.reduce((n, x) => n + LEARN[x.hard], 0);

  const all = Array.from({ length: daysLeft }, (_, i) => dayAfter(today, i)).filter((d) => d >= from);
  const working = all.filter((d) => !freeDays?.has(d) && !restDays.includes(new Date(`${d}T12:00:00`).getDay()));
  const days = working.length > 0 ? working : all;
  const learnDays = days.length >= 5 ? Math.ceil((days.length - 1) * 0.75) : Math.max(1, days.length - 1);
  const gap = (s: State) => Math.max(1, GAPS[s.strength]! - (s.topic.hard === 3 ? 1 : 0));

  const planDay = (day: string, index: number): TopicStep[] => {
    const steps: TopicStep[] = [];
    const used = new Set<State>();
    if (index < learnDays) {
      const rooms = days.slice(index, learnDays).map((d) => Math.max(0, room(d)));
      const sum = rooms.reduce((a, b) => a + b, 0);
      const total = states.reduce((n, s) => n + s.open * s.minutes, 0);
      const share = sum > 0 ? (total * rooms[0]!) / sum : total / rooms.length;
      let minutes = 0;
      while (minutes < share - 1e-9) {
        // Another topic each time; the one with the most work left first. Twice a day only when time is short.
        const open = states.filter((s) => s.open > 0);
        const next = (open.some((s) => !used.has(s)) ? open.filter((s) => !used.has(s)) : open).sort((a, b) => b.open * b.minutes - a.open * a.minutes || b.topic.hard - a.topic.hard)[0];
        if (!next) break;
        // Most of a session has to fall into this day's share, unless it is the first.
        if (minutes > 0 && share - minutes < next.minutes / 2 && index < learnDays - 1) break;
        const same = steps.find((s) => s.kind === 'topic' && s.topicId === next.topic.id);
        if (same) same.minutes += next.minutes;
        else steps.push({ kind: 'topic', topicId: next.topic.id, title: next.topic.name, repeat: false, done: false, minutes: next.minutes });
        minutes += next.minutes;
        next.open -= 1;
        used.add(next);
      }
    }
    const lastDay = index === days.length - 1;
    const ripe = states
      .filter((s) => !used.has(s) && s.open === 0 && (!s.last || daysBetween(s.last, day) >= gap(s)))
      .sort((a, b) => a.strength - b.strength || b.topic.hard - a.topic.hard || a.last.localeCompare(b.last))
      // What is known already is looked at once in between, not every few days.
      .slice(0, lastDay ? 0 : Math.max(0, REPEATS - used.size));
    for (const s of ripe) {
      steps.push({ kind: 'topic', topicId: s.topic.id, title: s.topic.name, repeat: true, done: false, minutes: repeatMinutes(s.topic.hard) });
      s.strength = Math.min(3, s.strength + 1);
    }
    for (const s of [...used, ...ripe]) s.last = day;
    if (lastDay) steps.push({ kind: 'check', done: false, minutes: Math.min(30, 10 + 5 * topics.length) });
    return steps;
  };

  const plan: TestPlan<TopicStep> = {
    daysLeft,
    ready: Math.round((current.reduce((n, s) => n + s.progress * LEARN[s.topic.hard], 0) / weight) * 100),
    lessonsDone: current.filter((s) => s.open === 0).length,
    lessonsTotal: topics.length,
    shared: 0,
    days: []
  };
  days.forEach((day, index) => {
    const steps = planDay(day, index);
    if (steps.length > 0) plan.days.push({ day, steps });
  });
  if (plan.days[0]?.day !== today) plan.days.unshift({ day: today, steps: [] });
  // What was done today is ticked, and shows even when it was not on the list.
  const list = plan.days[0]!.steps;
  for (const x of now) {
    const step = list.find((s) => !s.done && (s.kind === 'check' ? x.topic === '' : s.kind === 'topic' && s.topicId === x.topic));
    if (step) step.done = true;
    else {
      const topic = topics.find((y) => y.id === x.topic);
      if (topic && !list.some((s) => s.kind === 'topic' && s.topicId === topic.id)) list.push({ kind: 'topic', topicId: topic.id, title: topic.name, repeat: true, done: true, minutes: repeatMinutes(topic.hard) });
    }
  }
  return plan;
}

/** How hard a subject probably is, by the marks in it. */
export function hardFrom(average: number | null | undefined, scale: 'marks' | 'points' | 'percent' = 'marks'): Hard {
  if (average === null || average === undefined) return 2;
  const bad = { marks: average >= 3.5, points: average <= 6, percent: average < 60 }[scale];
  const good = { marks: average <= 2, points: average >= 11, percent: average >= 85 }[scale];
  return bad ? 3 : good ? 1 : 2;
}

/** The topics in what a teacher wrote: "Ohm, Reihenschaltung und Kirchhoff". */
export function topicsIn(text: string): string[] {
  const parts = text
    .replace(/^\s*(klausur|klassenarbeit|arbeit|test|exam|vokabeltest|ka|kl)\b[\s.:\d-]*/i, '')
    .replace(/^(über|zu|zum|zur|about|on)\s+/i, '')
    .split(/[,;\n•]|\s(?:und|and|sowie)\s|\s[/+&]\s/)
    .map((x) => x.trim())
    .filter((x) => x.length > 1);
  // "Reihen- und Parallelschaltung" is one topic.
  if (/-\s+(und|and)\s/i.test(text)) return [text.trim()];
  return [...new Set(parts)].slice(0, 12);
}
