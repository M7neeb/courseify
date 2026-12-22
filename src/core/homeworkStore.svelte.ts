// The learner's homework and tests, loaded once and written through storage after every change.

import { storage } from './storage.ts';
import { SYNCED_EVENT } from './syncMerge.ts';
import { readTasks, touchTasks, type Task } from './homework.ts';

export const homework = $state({ loaded: false, tasks: [] as Task[] });

export async function loadTasks(force = false): Promise<void> {
  if (homework.loaded && !force) return;
  homework.tasks = readTasks(await storage.getRecord('tasks'));
  homework.loaded = true;
}

// A sync or a restore writes tasks straight to storage.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (homework.loaded) void loadTasks(true);
  });
}

export async function changeTasks(change: (tasks: Task[]) => Task[]): Promise<void> {
  homework.tasks = await storage.updateTasks(change);
  homework.loaded = true;
}

/** Puts a deleted task back, newer than the note that it was deleted. */
export const bringBackTask = (task: Task): Promise<void> => changeTasks((now) => [...now, ...touchTasks([task])]);
