// Homework and tests with the day they are due.

import { dayKey } from './activity.ts';
import { escapeText, icsStamp } from './habit.ts';
import { byId, dated, isDay, isTime, mergeList, touch } from './listRecords.ts';
import { withPhotos } from './photos.ts';
import type { Hard, Known, Paper, Rating, StudyLog, Task, TestScope, Topic, TrialResult } from './types.ts';
export type { Task } from './types.ts';

export type NewTask = Pick<Task, 'subject' | 'text' | 'kind' | 'due' | 'study' | 'hard' | 'photos'>;

/** Tests show on Home this many days ahead, homework from the day before. */
const TEST_DAYS = 7;

export function dayAfter(day: string, days = 1): string {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + days);
  return dayKey(date);
}

const byDue = (a: Task, b: Task) => a.due.localeCompare(b.due) || a.createdAt.localeCompare(b.createdAt);
const tidy = (task: NewTask): NewTask => ({
  subject: task.subject.trim(),
  text: task.text.trim(),
  kind: task.kind,
  due: task.due,
  ...(task.kind === 'test' && task.study && task.study.moduleIds.length > 0 ? { study: task.study } : {}),
  ...(task.kind === 'homework' && task.hard ? { hard: task.hard } : {}),
  ...withPhotos(task.photos)
});

export const addTask = (tasks: readonly Task[], task: NewTask, now: Date = new Date()): Task[] => [...tasks, { ...tidy(task), ...dated(now) }];

export function editTask(tasks: readonly Task[], id: string, task: NewTask, now: Date = new Date()): Task[] {
  return tasks.map((t) => {
    if (t.id !== id) return t;
    const { study: before, hard: _, ...rest } = t;
    const next = { ...rest, ...tidy(task), changedAt: now.toISOString() };
    // Trial tests stay with their course, whatever units are picked now.
    if (next.study && before && before.courseId === next.study.courseId) next.study = { ...next.study, ...(before.trials ? { trials: before.trials } : {}), ...(before.rate ? { rate: before.rate } : {}) };
    return next;
  });
}

export function addTrial(tasks: readonly Task[], id: string, right: number, total: number, now: Date = new Date()): Task[] {
  const at = now.toISOString();
  return tasks.map((t) => (t.id === id && t.study ? { ...t, study: { ...t.study, trials: [...(t.study.trials ?? []), { at, right, total }] }, changedAt: at } : t));
}

/** Gives a test a course to learn from. */
export const setStudy = (tasks: readonly Task[], id: string, study: TestScope, now: Date = new Date()): Task[] => tasks.map((t) => (t.id === id && t.kind === 'test' ? { ...t, study, changedAt: now.toISOString() } : t));

const changeTest = (tasks: readonly Task[], id: string, now: Date, change: (t: Task) => Task): Task[] => tasks.map((t) => (t.id === id && t.kind === 'test' ? { ...change(t), changedAt: now.toISOString() } : t));

export const setTopics = (tasks: readonly Task[], id: string, topics: Topic[] | undefined, now: Date = new Date()): Task[] => changeTest(tasks, id, now, ({ topics: _, ...t }) => (topics ? { ...t, topics } : t));
/** The topics picked from what was found for a test, and the ones left out. */
export const pickTopics = (tasks: readonly Task[], id: string, topics: Topic[], skipped: readonly string[], now: Date = new Date()): Task[] =>
  changeTest(tasks, id, now, ({ skipped: _, ...t }) => ({ ...t, topics, ...(skipped.length > 0 ? { skipped: [...new Set(skipped)].slice(0, 60) } : {}) }));
/** Back to learning without a course. */
export const dropStudy = (tasks: readonly Task[], id: string, now: Date = new Date()): Task[] => changeTest(tasks, id, now, ({ study: _, ...t }) => t);
export const rateUnit = (tasks: readonly Task[], id: string, unit: string, rating: Rating, now: Date = new Date()): Task[] =>
  changeTest(tasks, id, now, (t) => (t.study ? { ...t, study: { ...t.study, rate: { ...t.study.rate, [unit]: rating } } } : t));
export const logStudy = (tasks: readonly Task[], id: string, topic: string, went: StudyLog['went'], now: Date = new Date()): Task[] => changeTest(tasks, id, now, (t) => ({ ...t, log: [...(t.log ?? []), { topic, at: now.toISOString(), went }] }));
/** Takes back what was ticked last for a topic on that day. */
export const unlogStudy = (tasks: readonly Task[], id: string, topic: string, day: string, now: Date = new Date()): Task[] =>
  changeTest(tasks, id, now, (t) => {
    const at = (t.log ?? []).filter((x) => x.topic === topic && dayKey(new Date(x.at)) === day).at(-1)?.at;
    // The other device may still know it, so it is struck off rather than left out.
    return at ? { ...t, log: t.log!.filter((x) => x.at !== at), unlogged: [...(t.unlogged ?? []), at].slice(-50) } : t;
  });

export function setDone(tasks: readonly Task[], id: string, done: boolean, now: Date = new Date()): Task[] {
  return tasks.map((t) => {
    if (t.id !== id) return t;
    const { done: _, ...open } = t;
    const at = now.toISOString();
    return done ? { ...open, done: at, changedAt: at } : { ...open, changedAt: at };
  });
}

export interface TaskGroups {
  late: Task[];
  days: { due: string; tasks: Task[] }[];
  /** Newest first. */
  done: Task[];
}

export function groupTasks(tasks: readonly Task[], today: string): TaskGroups {
  const open = tasks.filter((t) => !t.done).sort(byDue);
  const days: TaskGroups['days'] = [];
  for (const task of open.filter((t) => t.due >= today)) {
    const last = days.at(-1);
    if (last?.due === task.due) last.tasks.push(task);
    else days.push({ due: task.due, tasks: [task] });
  }
  // A test is over after its day, ticked off or not; homework is late.
  const over = (t: Task) => t.done ?? (t.kind === 'test' && t.due < today ? `${t.due}T23:59` : '');
  return { late: open.filter((t) => t.due < today && t.kind === 'homework'), days, done: tasks.filter(over).sort((a, b) => over(b).localeCompare(over(a))) };
}

export function comingUp(tasks: readonly Task[], today: string): Task[] {
  const tomorrow = dayAfter(today);
  const week = dayAfter(today, TEST_DAYS);
  return tasks.filter((t) => !t.done && (t.kind === 'test' ? t.due >= today && t.due <= week : t.due <= tomorrow)).sort(byDue);
}

// ---------- calendar ----------

/** Calendar lines may be 75 bytes long; the rest goes on, after a space, in the next line. */
function fold(line: string): string {
  const bytes = new TextEncoder();
  const parts: string[] = [];
  let part = '';
  for (const char of line) {
    if (bytes.encode(part + char).length > 75) {
      parts.push(part);
      part = ' ';
    }
    part += char;
  }
  return [...parts, part].join('\r\n');
}

export const icsFile = (lines: readonly string[]): string => ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Courseify//Homework//EN', 'CALSCALE:GREGORIAN', ...lines, 'END:VCALENDAR', ''].map(fold).join('\r\n');

/** Open tasks as whole-day events, with a reminder at 17:00 the day before. */
export function taskLines(tasks: readonly Task[], today: string, title: (task: Task) => string, now: Date = new Date()): string[] {
  const open = tasks.filter((t) => !t.done && t.due >= today).sort(byDue);
  const alarm = (before: string, text: string) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text}`, `TRIGGER:-${before}`, 'END:VALARM'];
  return open.flatMap((task) => {
    const text = escapeText(title(task));
    return [
      'BEGIN:VEVENT',
      `UID:task-${task.id}@courseify`,
      `SEQUENCE:${Math.max(0, Math.round((Date.parse(task.changedAt) - Date.parse(task.createdAt)) / 1000))}`,
      `DTSTAMP:${icsStamp(now)}`,
      `DTSTART;VALUE=DATE:${task.due.replace(/-/g, '')}`,
      `DTEND;VALUE=DATE:${dayAfter(task.due).replace(/-/g, '')}`,
      `SUMMARY:${text}`,
      'TRANSP:TRANSPARENT',
      ...alarm('PT7H', text),
      ...(task.kind === 'test' ? alarm('P2DT7H', text) : []),
      'END:VEVENT'
    ];
  });
}

/** The open tasks as a calendar file, or null when there are none. */
export function tasksIcs(tasks: readonly Task[], today: string, title: (task: Task) => string, now: Date = new Date()): string | null {
  const lines = taskLines(tasks, today, title, now);
  return lines.length > 0 ? icsFile(lines) : null;
}

// ---------- reading and merging ----------

const SCHOOL_APPS = ['untis', 'moodle', 'iserv', 'link'] as const;
const count = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0;

function readTrials(raw: unknown): TrialResult[] {
  return (Array.isArray(raw) ? (raw as (Partial<TrialResult> | null)[]) : []).flatMap((x) =>
    x && isTime(x.at) && count(x.right) && count(x.total) && x.total > 0 && x.right <= x.total ? [{ at: x.at, right: x.right, total: x.total }] : []
  );
}

function readStudy(raw: unknown): TestScope | undefined {
  const s = raw as Partial<TestScope> | null | undefined;
  if (!s || typeof s.courseId !== 'string' || !s.courseId || !Array.isArray(s.moduleIds)) return undefined;
  const moduleIds = [...new Set(s.moduleIds.filter((x): x is string => typeof x === 'string' && x !== ''))];
  const trials = readTrials(s.trials);
  const rate = Object.fromEntries(Object.entries(typeof s.rate === 'object' && s.rate ? s.rate : {}).filter(([, r]) => isRating(r)).map(([k, r]) => [k, { hard: r.hard, known: r.known }]));
  return moduleIds.length > 0 ? { courseId: s.courseId, moduleIds, ...(trials.length > 0 ? { trials } : {}), ...(Object.keys(rate).length > 0 ? { rate } : {}) } : undefined;
}

const isHard = (v: unknown): v is Hard => v === 1 || v === 2 || v === 3;
const isRating = (v: unknown): v is Rating => {
  const r = v as Partial<Rating> | null | undefined;
  return !!r && isHard(r.hard) && [0, 1, 2, 3].includes(r.known as Known);
};
const isTopic = (v: unknown): v is Topic => isRating(v) && typeof (v as Topic).id === 'string' && !!(v as Topic).id && typeof (v as Topic).name === 'string' && !!(v as Topic).name.trim();
const readTopics = (raw: unknown[]): Topic[] =>
  [...new Map(raw.filter(isTopic).map((x) => [x.id, { id: x.id, name: x.name.slice(0, 120), hard: x.hard, known: x.known }])).values()].slice(0, 40);
const readLog = (raw: unknown): StudyLog[] =>
  (Array.isArray(raw) ? (raw as (Partial<StudyLog> | null)[]) : []).flatMap((x) => (x && typeof x.topic === 'string' && isTime(x.at) && (x.went === 'bad' || x.went === 'ok' || x.went === 'good') ? [{ topic: x.topic, at: x.at, went: x.went }] : []));

const half = (v: unknown): v is number => typeof v === 'number' && v >= 0 && Number.isInteger(v * 2);
const isScore = (x: { right?: unknown; total?: unknown }): boolean => half(x.right) && count(x.total) && x.total > 0 && x.right <= x.total;
const readPapers = (raw: unknown): Paper[] =>
  (Array.isArray(raw) ? (raw as (Partial<Paper> | null)[]) : []).flatMap((x) =>
    x && isTime(x.at) && isScore(x)
      ? [{ at: x.at, right: x.right!, total: x.total!, parts: (Array.isArray(x.parts) ? x.parts : []).filter((p) => p && typeof p.topic === 'string' && isScore(p)).map(({ topic, right, total }) => ({ topic, right, total })) }]
      : []);

function readPlanning(item: Partial<Task>): Partial<Task> {
  if (item.kind === 'homework') return isHard(item.hard) ? { hard: item.hard } : {};
  const log = readLog(item.log);
  const papers = readPapers(item.papers);
  const unlogged = Array.isArray(item.unlogged) ? item.unlogged.filter(isTime) : [];
  const skipped = Array.isArray(item.skipped) ? item.skipped.filter((x): x is string => typeof x === 'string' && !!x.trim()).slice(0, 60) : [];
  return { ...(Array.isArray(item.topics) ? { topics: readTopics(item.topics) } : {}), ...(skipped.length > 0 ? { skipped } : {}), ...(log.length > 0 ? { log } : {}), ...(papers.length > 0 ? { papers } : {}), ...(unlogged.length > 0 ? { unlogged } : {}) };
}

export function readTasks(raw: unknown): Task[] {
  const out = new Map<string, Task>();
  for (const item of Array.isArray(raw) ? (raw as (Partial<Task> | null)[]) : []) {
    if (!item || typeof item.id !== 'string' || typeof item.subject !== 'string' || typeof item.text !== 'string') continue;
    const { id, subject, text, kind, due, done, createdAt, changedAt } = item;
    if (!text.trim() && !subject.trim()) continue;
    if (!text.trim() && kind === 'homework') continue;
    if ((kind !== 'homework' && kind !== 'test') || !isDay(due)) continue;
    if (!isTime(createdAt) || !isTime(changedAt)) continue;
    const study = kind === 'test' ? readStudy(item.study) : undefined;
    const from = SCHOOL_APPS.find((a) => a === item.from);
    out.set(id, { id, subject, text, kind, due, ...(from ? { from } : {}), ...(typeof item.detail === 'string' && item.detail ? { detail: item.detail } : {}), ...(typeof item.link === 'string' && /^https:\/\//.test(item.link) ? { link: item.link } : {}), ...(item.noMark === true && kind === 'test' ? { noMark: true } : {}), ...(isTime(done) ? { done } : {}), ...withPhotos(item.photos), ...(study ? { study } : {}), ...readPlanning(item), createdAt, changedAt });
  }
  return byId([...out.values()]);
}

/** The newer change of each task, with the trial tests and study sessions of both devices. */
export function mergeTasks(mine: readonly Task[], theirs: readonly Task[], tombstones: Record<string, string>): Task[] {
  return mergeList(mine, theirs, tombstones, 'task').map((newer) => {
    const task = withLogs(newer, [...mine, ...theirs]);
    const study = task.study;
    if (!study) return task;
    const trials = new Map<string, TrialResult>();
    for (const other of [...mine, ...theirs]) {
      if (other.id === task.id && other.study?.courseId === study.courseId) for (const trial of other.study.trials ?? []) trials.set(trial.at, trial);
    }
    if (trials.size === (study.trials?.length ?? 0)) return task;
    return { ...task, study: { ...study, trials: [...trials.values()].sort((a, b) => a.at.localeCompare(b.at)) } };
  });
}

function withLogs(task: Task, all: readonly Task[]): Task {
  const same = all.filter((x) => x.id === task.id);
  const gone = [...new Set(same.flatMap((x) => x.unlogged ?? []))].sort();
  const log = [...new Map(same.flatMap((x) => x.log ?? []).filter((x) => !gone.includes(x.at)).map((x) => [`${x.at} ${x.topic}`, x])).values()].sort((a, b) => a.at.localeCompare(b.at));
  const papers = [...new Map(same.flatMap((x) => x.papers ?? []).map((x) => [x.at, x])).values()].sort((a, b) => a.at.localeCompare(b.at));
  const { log: _, unlogged: __, papers: ___, ...rest } = task;
  return { ...rest, ...(log.length > 0 ? { log } : {}), ...(papers.length > 0 ? { papers } : {}), ...(gone.length > 0 ? { unlogged: gone } : {}) };
}

export const touchTasks: (tasks: readonly Task[], now?: Date) => Task[] = touch;
