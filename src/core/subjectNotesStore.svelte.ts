// The learner's notes from school, loaded once and written through storage after every change.

import { touch } from './listRecords.ts';
import { storage } from './storage.ts';
import { SYNCED_EVENT } from './syncMerge.ts';
import { readSubjectNotes, type SubjectNote } from './subjectNotes.ts';

export const subjectNotes = $state({ loaded: false, notes: [] as SubjectNote[] });

export async function loadSubjectNotes(force = false): Promise<void> {
  if (subjectNotes.loaded && !force) return;
  subjectNotes.notes = readSubjectNotes(await storage.getRecord('subjectNotes'));
  subjectNotes.loaded = true;
}

// A sync or a restore writes the notes straight to storage.
if (typeof window !== 'undefined') {
  window.addEventListener(SYNCED_EVENT, () => {
    if (subjectNotes.loaded) void loadSubjectNotes(true);
  });
}

export async function changeSubjectNotes(change: (notes: SubjectNote[]) => SubjectNote[]): Promise<void> {
  subjectNotes.notes = await storage.updateSubjectNotes(change);
  subjectNotes.loaded = true;
}

/** Puts a deleted note back, newer than the note that it was deleted. */
export const bringBackNote = (note: SubjectNote): Promise<void> => changeSubjectNotes((now) => [...now, ...touch([note])]);
