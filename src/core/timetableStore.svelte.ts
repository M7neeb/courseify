// The learner's timetable, loaded once and written through storage after every change.

import { touch } from './listRecords.ts';
import { storage } from './storage.ts';
import { SYNCED_EVENT } from './syncMerge.ts';
import { readTimetable, type ClassHour } from './timetable.ts';

export const timetable = $state({ loaded: false, hours: [] as ClassHour[] });

export async function loadTimetable(force = false): Promise<void> {
  if (timetable.loaded && !force) return;
  timetable.hours = readTimetable(await storage.getRecord('timetable'));
  timetable.loaded = true;
}

// A sync or a restore writes the timetable straight to storage.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (timetable.loaded) void loadTimetable(true);
  });
}

export async function changeTimetable(change: (hours: ClassHour[]) => ClassHour[]): Promise<void> {
  timetable.hours = await storage.updateTimetable(change);
  timetable.loaded = true;
}

/** Puts a deleted lesson back, newer than the note that it was deleted. */
export const bringBackHour = (hour: ClassHour): Promise<void> => changeTimetable((now) => [...now, ...touch([hour])]);
