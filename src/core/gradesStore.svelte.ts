// The learner's school marks, loaded once and written through storage after every change.

import { storage } from './storage.ts';
import { SYNCED_EVENT } from './syncMerge.ts';
import { readMarks, touchMarks, type Mark } from './grades.ts';

/** What a new mark is for, handed over by a finished test. */
export type MarkStart = Pick<Mark, 'subject' | 'name' | 'date' | 'test'>;

export const grades = $state({ loaded: false, marks: [] as Mark[], start: null as MarkStart | null });

export function startMark(start: MarkStart): void {
  grades.start = start;
}

export async function loadMarks(force = false): Promise<void> {
  if (grades.loaded && !force) return;
  grades.marks = readMarks(await storage.getRecord('marks'));
  grades.loaded = true;
}

// A sync or a restore writes marks straight to storage.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (grades.loaded) void loadMarks(true);
  });
}

export async function changeMarks(change: (marks: Mark[]) => Mark[]): Promise<void> {
  grades.marks = await storage.updateMarks(change);
  grades.loaded = true;
}

/** Puts a deleted mark back, newer than the note that it was deleted. */
export const bringBackMark = (mark: Mark): Promise<void> => changeMarks((now) => [...now, ...touchMarks([mark])]);
