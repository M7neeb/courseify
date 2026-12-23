// What has to be handed in through the school's own apps, and what was not.

import type { Task } from '../types.ts';
import type { SchoolTask } from './types.ts';

export interface HandIns {
  /** Still to come, the nearest first. */
  open: SchoolTask[];
  /** The day is over and nothing was handed in, the latest first. */
  late: SchoolTask[];
}

/** Only what has a page to hand it in on. Ticked off here counts as done, `settled` as not needed. */
export function handIns(tasks: readonly SchoolTask[], mine: readonly Task[], today: string, settled: readonly string[] = []): HandIns {
  const ticked = new Set(mine.filter((x) => x.done).map((x) => x.id));
  const left = tasks.filter((x) => x.kind === 'homework' && !!x.link && !x.done && !ticked.has(x.id));
  return {
    open: left.filter((x) => x.due >= today).sort((a, b) => a.due.localeCompare(b.due)),
    late: left.filter((x) => x.due < today && !settled.includes(x.id)).sort((a, b) => b.due.localeCompare(a.due))
  };
}
