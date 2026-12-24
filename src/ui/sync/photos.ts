// Photos go to Drive as files of their own, beside the one file with everything else, so that a sync
// does not send every picture again. They come back one by one, when a note that has them is shown.

import { picturesOf } from '../../core/cardPictures.ts';
import { readOwnCards } from '../../core/ownCards.ts';
import { orphans } from '../../core/photos.ts';
import { photosOf, readPages } from '../../core/pages.ts';
import { readSubjectNotes } from '../../core/subjectNotes.ts';
import { readTasks } from '../../core/homework.ts';
import { storage } from '../../core/storage.ts';
import { getAccessToken } from './auth.ts';
import { deletePhoto, downloadPhoto, listPhotos, uploadPhoto } from './drive.ts';

const entries = async () => [...readSubjectNotes(await storage.getRecord('subjectNotes')), ...readTasks(await storage.getRecord('tasks')), ...readPages(await storage.getRecord('pages')).map((p) => ({ photos: photosOf(p) })), ...readOwnCards(await storage.getRecord('ownCards')).map((c) => ({ photos: picturesOf(c) }))];

/** Clears out photos on this device whose note is gone. */
export async function tidyPhotos(): Promise<void> {
  const gone = orphans(await storage.photoIds(), await entries(), Date.now());
  if (gone.length > 0) await storage.deletePhotos(gone);
}

/** After a sync, when both sides have the same notes: new photos go up, those without a note go. */
export async function syncPhotos(token: string): Promise<void> {
  const all = await entries();
  const used = new Set(all.flatMap((x) => x.photos ?? []));
  const here = await storage.photoIds();
  // Without a photo anywhere there is nothing to ask Drive about.
  if (used.size === 0 && here.length === 0) return;
  const there = await listPhotos(token);
  for (const id of here) {
    if (!used.has(id) || there.has(id)) continue;
    const picture = await storage.getPhoto(id);
    if (picture) await uploadPhoto(token, id, picture);
  }
  for (const id of orphans([...there.keys()], all, Date.now())) await deletePhoto(token, there.get(id)!);
}

let index: Promise<Map<string, string>> | null = null;
/** One photo from Drive, kept here from then on. Null when it is not there (yet). */
export async function fetchPhoto(id: string): Promise<ArrayBuffer | null> {
  const token = await getAccessToken();
  if (!token) return null;
  // One list for all the photos of a page, asked for again after a while.
  if (!index) {
    index = listPhotos(token);
    index.catch(() => {});
    setTimeout(() => (index = null), 30_000);
  }
  const file = (await index).get(id);
  if (!file) return null;
  const picture = await downloadPhoto(token, file);
  await storage.savePhoto(id, picture, true);
  return picture;
}
