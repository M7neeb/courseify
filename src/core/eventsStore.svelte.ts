// The learner's calendar entries, loaded once and written through storage after every change.

import { touch } from './listRecords.ts';
import { storage } from './storage.ts';
import { SYNCED_EVENT } from './syncMerge.ts';
import { readEvents, type CalendarEvent } from './events.ts';

export const calendar = $state({ loaded: false, events: [] as CalendarEvent[] });

export async function loadEvents(force = false): Promise<void> {
  if (calendar.loaded && !force) return;
  calendar.events = readEvents(await storage.getRecord('events'));
  calendar.loaded = true;
}

// A sync or a restore writes the entries straight to storage.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (calendar.loaded) void loadEvents(true);
  });
}

export async function changeEvents(change: (events: CalendarEvent[]) => CalendarEvent[]): Promise<void> {
  calendar.events = await storage.updateEvents(change);
  calendar.loaded = true;
}

/** Puts a deleted entry back, newer than the note that it was deleted. */
export const bringBackEvent = (event: CalendarEvent): Promise<void> => changeEvents((now) => [...now, ...touch([event])]);
