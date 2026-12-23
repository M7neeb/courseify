// The learner's notebook pages, loaded once and written through storage after every change.

import { touch } from './listRecords.ts';
import { storage } from './storage.ts';
import { SYNCED_EVENT } from './syncMerge.ts';
import { readPages, type NotePage } from './pages.ts';

export const notePages = $state({ loaded: false, pages: [] as NotePage[] });

export async function loadPages(force = false): Promise<void> {
  if (notePages.loaded && !force) return;
  notePages.pages = readPages(await storage.getRecord('pages'));
  notePages.loaded = true;
}

// A sync or a restore writes the pages straight to storage.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (notePages.loaded) void loadPages(true);
  });
}

export async function changePages(change: (pages: NotePage[]) => NotePage[]): Promise<void> {
  notePages.pages = await storage.updatePages(change);
  notePages.loaded = true;
}

/** Puts a deleted page back, newer than the note that it was deleted. */
export const bringBackPage = (page: NotePage): Promise<void> => changePages((now) => [...now, ...touch([page])]);
