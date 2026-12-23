// Photos that belong to a note or a task. The entry keeps the ids and travels with the sync; the
// pictures themselves lie in their own store (core/storage.ts) and in their own files in Drive.

export const MAX_PHOTOS = 4;
const ID = /^p-[a-z0-9]{4,16}-[a-z0-9]{4,16}$/;

export const newPhotoId = (now: Date = new Date()): string => `p-${now.getTime().toString(36)}-${Math.random().toString(36).slice(2, 10).padEnd(4, '0')}`;
export const isPhotoId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
export const readPhotos = (raw: unknown): string[] => [...new Set((Array.isArray(raw) ? raw : []).filter(isPhotoId))].slice(0, MAX_PHOTOS);
/** As a part of an entry: nothing at all without photos. */
export const withPhotos = (raw: unknown): { photos?: string[] } => {
  const photos = readPhotos(raw);
  return photos.length > 0 ? { photos } : {};
};

/** When a photo was taken into the app, from its id. */
export const photoTime = (id: string): number => parseInt(id.split('-')[1] ?? '', 36) || 0;

const DAY = 86_400_000;
/** Photos nobody points to any more. A day's grace: the note may still be on its way, or come back with Undo. */
export function orphans(ids: readonly string[], entries: readonly { photos?: readonly string[] }[], now: number): string[] {
  const used = new Set(entries.flatMap((x) => x.photos ?? []));
  return ids.filter((id) => !used.has(id) && now - photoTime(id) > DAY);
}
