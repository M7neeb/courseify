// When homework gets done: as a rule the evening before, earlier when that evening is full or taken.

import { dayAfter } from './homework.ts';
import type { Hard, Task } from './types.ts';

const MINUTES: Record<Hard, number> = { 1: 10, 2: 25, 3: 50 };
export const homeworkMinutes = (task: Pick<Task, 'hard'>): number => (task.hard ? MINUTES[task.hard] : 20);
/** Nobody starts homework earlier than this. */
const EARLY = 7;

export interface HomeworkInput {
  tasks: readonly Task[];
  today: string;
  /** Minutes left for homework on a day next to the studying. */
  room: (day: string) => number;
  isFree: (day: string) => boolean;
}

/** The day for each piece of open homework that is still to come. */
export function homeworkDays({ tasks, today, room, isFree }: HomeworkInput): Map<string, string> {
  const out = new Map<string, string>();
  const used = new Map<string, number>();
  const open = tasks.filter((x) => x.kind === 'homework' && !x.done && x.due >= today).sort((a, b) => a.due.localeCompare(b.due) || homeworkMinutes(b) - homeworkMinutes(a));
  for (const task of open) {
    const minutes = homeworkMinutes(task);
    const days: string[] = [];
    for (let i = 1; i <= EARLY && dayAfter(task.due, -i) >= today; i++) days.push(dayAfter(task.due, -i));
    if (days.length === 0) days.push(today);
    const working = days.filter((d) => !isFree(d));
    // A big piece keeps an evening in hand.
    const order = task.hard === 3 && working.length > 1 ? [...working.slice(1), working[0]!] : working;
    const left = (d: string) => room(d) - (used.get(d) ?? 0);
    const day = order.find((d) => left(d) >= minutes) ?? order[0] ?? days[0]!;
    out.set(task.id, day);
    used.set(day, (used.get(day) ?? 0) + minutes);
  }
  return out;
}
