// Homework and tests with the day they are due.

import { dayKey } from './activity.ts';
import { escapeText, icsStamp } from './habit.ts';
import type { Task } from './types.ts';
export type { Task } from './types.ts';

export type NewTask = Pick<Task, 'subject' | 'text' | 'kind' | 'due'>;

/** Tests show on Home this many days ahead, homework from the day before. */
const TEST_DAYS = 7;

export function dayAfter(day: string, days = 1): string {
  const date = new Date(`${day}T12:00:00`);
  date.setDate(date.getDate() + days);
  return dayKey(date);
}

const byDue = (a: Task, b: Task) => a.due.localeCompare(b.due) || a.createdAt.localeCompare(b.createdAt);
const tidy = (task: NewTask): NewTask => ({ subject: task.subject.trim(), text: task.text.trim(), kind: task.kind, due: task.due });

export function addTask(tasks: readonly Task[], task: NewTask, now: Date = new Date()): Task[] {
  const at = now.toISOString();
  const id = `${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  return [...tasks, { ...tidy(task), id, createdAt: at, changedAt: at }];
}

export function editTask(tasks: readonly Task[], id: string, task: NewTask, now: Date = new Date()): Task[] {
  return tasks.map((t) => (t.id === id ? { ...t, ...tidy(task), changedAt: now.toISOString() } : t));
}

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
  return { late: open.filter((t) => t.due < today), days, done: tasks.filter((t) => t.done).sort((a, b) => b.done!.localeCompare(a.done!)) };
}

export function comingUp(tasks: readonly Task[], today: string): Task[] {
  const tomorrow = dayAfter(today);
  const week = dayAfter(today, TEST_DAYS);
  return tasks.filter((t) => !t.done && t.due <= (t.kind === 'test' ? week : tomorrow)).sort(byDue);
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

/** Open tasks as whole-day events, with a reminder at 17:00 the day before. Null when there are none. */
export function tasksIcs(tasks: readonly Task[], today: string, title: (task: Task) => string, now: Date = new Date()): string | null {
  const open = tasks.filter((t) => !t.done && t.due >= today).sort(byDue);
  if (open.length === 0) return null;
  const alarm = (before: string, text: string) => ['BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${text}`, `TRIGGER:-${before}`, 'END:VALARM'];
  const events = open.flatMap((task) => {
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
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Courseify//Homework//EN', 'CALSCALE:GREGORIAN', ...events, 'END:VCALENDAR', ''].map(fold).join('\r\n');
}

// ---------- reading and merging ----------

const isTime = (v: unknown): v is string => typeof v === 'string' && !Number.isNaN(Date.parse(v));

export function readTasks(raw: unknown): Task[] {
  const out = new Map<string, Task>();
  for (const item of Array.isArray(raw) ? (raw as (Partial<Task> | null)[]) : []) {
    if (!item || typeof item.id !== 'string' || typeof item.subject !== 'string' || typeof item.text !== 'string') continue;
    const { id, subject, text, kind, due, done, createdAt, changedAt } = item;
    if (!text.trim() && !subject.trim()) continue;
    if (!text.trim() && kind === 'homework') continue;
    if ((kind !== 'homework' && kind !== 'test') || typeof due !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(due) || !isTime(due)) continue;
    if (!isTime(createdAt) || !isTime(changedAt)) continue;
    out.set(id, { id, subject, text, kind, due, ...(isTime(done) ? { done } : {}), createdAt, changedAt });
  }
  return [...out.values()].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
}

export function mergeTasks(mine: readonly Task[], theirs: readonly Task[], tombstones: Record<string, string>): Task[] {
  const out = new Map(mine.map((t) => [t.id, t]));
  for (const other of theirs) {
    const own = out.get(other.id);
    if (!own || other.changedAt > own.changedAt) out.set(other.id, other);
  }
  return readTasks([...out.values()].filter((t) => (tombstones[`task:${t.id}`] ?? '') < t.changedAt));
}

/** Dates tasks as changed now, so they win over an older deletion on another device. */
export const touchTasks = (tasks: readonly Task[], now: Date = new Date()): Task[] => tasks.map((t) => ({ ...t, changedAt: now.toISOString() }));
