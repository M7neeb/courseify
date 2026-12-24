// The ONLY file that talks to IndexedDB. Everything else goes through `storage`.
// To add cloud sync later, change what happens in here; no screen needs to know.

import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import type { ActivityDay } from './activity.ts';
import { readArcade } from './arcade.ts';
import { clipBytes, clipText, type Clips } from './clips.ts';
import type { Backup, CalendarEvent, ChessRecord, ClassHour, Course, CourseMastery, CourseMeta, CourseProgress, Mark, NotePage, OwnCard, SavedGame, Settings, SubjectNote, Task, TrashedCourse } from './types.ts';
import { USERDATA_SCHEMA_VERSION } from './types.ts';
import { DEVICE_SETTINGS, firstLanguages, mergeSettings } from './settings.ts';
import { syncDataFrom, type SyncData } from './syncMerge.ts';
import { readPools } from './rating.ts';
import { readPuzzleRecord } from './puzzles.ts';
import { readAchievements } from './achievements.ts';
import { keepAccount, readAccount } from './leaderboard/account.ts';
import { mergeDrills, mergeMilestones, readDrills, readStringMap } from './smallRecords.ts';
import { readMarks } from './grades.ts';
import { readTasks } from './homework.ts';
import { readTimetable } from './timetable.ts';
import { readEvents } from './events.ts';
import { readPages } from './pages.ts';
import { readSubjectNotes } from './subjectNotes.ts';
import { readOwnCards } from './ownCards.ts';
import { readIq, restoreIq, type IqRecord } from './iq/syncIq.ts';
import { readVersion, takeRead } from './newsSeen.ts';
import { isShared } from './shared.ts';

interface CourseAppDB extends DBSchema {
  courses: { key: string; value: Course };
  progress: { key: string; value: CourseProgress };
  courseMeta: { key: string; value: CourseMeta };
  activity: { key: string; value: ActivityDay };
  trash: { key: string; value: TrashedCourse };
  mastery: { key: string; value: CourseMastery };
  games: { key: string; value: SavedGame };
  /** Recorded voices, one MP3 per text, keyed by course and `clipKey`. Kept on this device only. */
  clips: { key: [string, string]; value: ArrayBuffer };
  /** Photos of notes and tasks, one JPEG per id (core/photos.ts). */
  photos: { key: string; value: ArrayBuffer };
  kv: { key: string; value: unknown };
}

export const DB_VERSION = 7;

/** Small records kept in `kv` beside the settings. `tombstones` remembers things deleted for good, for sync. */
type RecordKey = 'weekly' | 'milestones' | 'drills' | 'tombstones' | 'lbQueue' | 'iq' | 'ownCards' | 'marks' | 'tasks' | 'timetable' | 'events' | 'subjectNotes' | 'pages' | 'schoolLogins' | 'schoolData' | 'schoolLocked' | 'schoolCode' | 'schoolPrivate' | 'reminders' | 'reminderPrefs' | 'reminderLog' | 'reminderTimer' | 'ask' | 'sheets';

let dbPromise: Promise<IDBPDatabase<CourseAppDB>> | null = null;

/** Counts every write, so a sync can tell that something was saved while it was merging. */
let writes = 0;

function db(): Promise<IDBPDatabase<CourseAppDB>> {
  // Version 2 added the `activity` store; version 3 added `trash`; version 4 added `mastery`;
  // version 5 added `games` (chess games against the bots); version 6 added `clips` (recorded voices);
  // version 7 added `photos`.
  // Existing databases keep their data and each new store is created only when the old database
  // predates it.
  // The database keeps its original name so existing progress survives the rename to Courseify.
  // On a shared computer the browser's database is swapped for one in memory before it is ever opened.
  dbPromise ??= (isShared() ? import('fake-indexeddb/auto') : Promise.resolve()).then(() => openDB<CourseAppDB>('course-app', DB_VERSION, {
    upgrade(database, oldVersion) {
      if (oldVersion < 1) {
        database.createObjectStore('courses', { keyPath: 'id' });
        database.createObjectStore('progress', { keyPath: 'courseId' });
        database.createObjectStore('courseMeta', { keyPath: 'courseId' });
        database.createObjectStore('kv');
      }
      if (oldVersion < 2) {
        database.createObjectStore('activity', { keyPath: 'day' });
      }
      if (oldVersion < 3) {
        database.createObjectStore('trash', { keyPath: 'courseId' });
      }
      if (oldVersion < 4) {
        database.createObjectStore('mastery', { keyPath: 'courseId' });
      }
      if (oldVersion < 5) {
        database.createObjectStore('games', { keyPath: 'id' });
      }
      if (oldVersion < 6) {
        database.createObjectStore('clips');
      }
      if (oldVersion < 7) {
        database.createObjectStore('photos');
      }
    },
    // A newer version opened in another tab: let it upgrade, and open again next time.
    blocking() {
      void dbPromise?.then((d) => d.close());
      dbPromise = null;
    },
    // iOS can drop the connection while the app sits in the background: reconnect on the next save
    // instead of failing every save until a restart.
    terminated() {
      dbPromise = null;
    }
  })).catch((error: unknown) => {
    dbPromise = null;
    throw error;
  });
  return dbPromise;
}

/** Changes a list in one transaction and notes what was deleted, so a sync doesn't bring it back. */
async function updateList<T extends { id: string }>(key: 'ownCards' | 'marks' | 'tasks' | 'timetable' | 'events' | 'subjectNotes' | 'pages', prefix: string, read: (raw: unknown) => T[], change: (list: T[]) => T[]): Promise<T[]> {
  writes++;
  const tx = (await db()).transaction('kv', 'readwrite');
  const before = read(await tx.store.get(key));
  const after = read(change(before));
  const left = new Set(after.map((x) => x.id));
  const gone = before.filter((x) => !left.has(x.id));
  if (gone.length > 0) {
    const tombstones = { ...((await tx.store.get('tombstones')) as Record<string, string> | undefined) };
    const at = new Date().toISOString();
    for (const x of gone) tombstones[`${prefix}:${x.id}`] = at;
    await tx.store.put(tombstones, 'tombstones');
  }
  await tx.store.put(after, key);
  await tx.done;
  return after;
}

export const storage = {
  async listCourses(): Promise<Course[]> {
    return (await db()).getAll('courses');
  },
  async saveCourse(course: Course): Promise<void> {
    writes++;
    await (await db()).put('courses', course);
  },
  /** Replaces a course's recordings, all or none: a full device keeps the ones it had. */
  async saveClips(courseId: string, clips: Clips): Promise<void> {
    // Decoded first: a broken recording must fail before the old ones are cleared.
    const sounds = Object.entries(clips).map(([key, data]) => [key, clipBytes(data).buffer] as const);
    const tx = (await db()).transaction('clips', 'readwrite');
    const jobs: Promise<unknown>[] = [tx.done, tx.store.delete(IDBKeyRange.bound([courseId], [courseId, []]))];
    for (const [key, sound] of sounds) jobs.push(tx.store.put(sound, [courseId, key]));
    await Promise.all(jobs);
  },
  /** `known` when it came from Drive and need not go up again. */
  async savePhoto(id: string, picture: ArrayBuffer, known = false): Promise<void> {
    if (!known) writes++;
    await (await db()).put('photos', picture, id);
  },
  async getPhoto(id: string): Promise<ArrayBuffer | undefined> {
    return (await db()).get('photos', id);
  },
  async photoIds(): Promise<string[]> {
    return (await db()).getAllKeys('photos');
  },
  async deletePhotos(ids: readonly string[]): Promise<void> {
    const tx = (await db()).transaction('photos', 'readwrite');
    await Promise.all([...ids.map((id) => tx.store.delete(id)), tx.done]);
  },
  async clipKeys(): Promise<[string, string][]> {
    return (await db()).getAllKeys('clips');
  },
  async getClip(courseId: string, key: string): Promise<ArrayBuffer | undefined> {
    return (await db()).get('clips', [courseId, key]);
  },
  /** A course's recordings as they were in its file, to send the course on with its sound. */
  async exportClips(courseId: string): Promise<Clips | null> {
    const range = IDBKeyRange.bound([courseId], [courseId, []]);
    const tx = (await db()).transaction('clips');
    const [keys, values] = await Promise.all([tx.store.getAllKeys(range), tx.store.getAll(range)]);
    return keys.length === 0 ? null : Object.fromEntries(keys.map((k, i) => [k[1], clipText(new Uint8Array(values[i]!))]));
  },
  async deleteClips(courseId: string): Promise<void> {
    await (await db()).delete('clips', IDBKeyRange.bound([courseId], [courseId, []]));
  },
  async deleteCourse(id: string): Promise<void> {
    writes++;
    const d = await db();
    const tx = d.transaction(['courses', 'progress', 'courseMeta', 'mastery'], 'readwrite');
    await Promise.all([
      tx.objectStore('courses').delete(id),
      tx.objectStore('progress').delete(id),
      tx.objectStore('courseMeta').delete(id),
      tx.objectStore('mastery').delete(id),
      tx.done
    ]);
  },

  async listProgress(): Promise<CourseProgress[]> {
    return (await db()).getAll('progress');
  },
  async saveProgress(p: CourseProgress): Promise<void> {
    writes++;
    await (await db()).put('progress', p);
  },

  async listMeta(): Promise<CourseMeta[]> {
    return (await db()).getAll('courseMeta');
  },
  async saveMeta(m: CourseMeta): Promise<void> {
    writes++;
    await (await db()).put('courseMeta', m);
  },

  async listMastery(): Promise<CourseMastery[]> {
    return (await db()).getAll('mastery');
  },
  async saveMastery(m: CourseMastery): Promise<void> {
    writes++;
    await (await db()).put('mastery', m);
  },
  async deleteMastery(courseId: string): Promise<void> {
    writes++;
    await (await db()).delete('mastery', courseId);
  },

  async listActivity(): Promise<ActivityDay[]> {
    return (await db()).getAll('activity');
  },
  async saveActivity(day: ActivityDay): Promise<void> {
    writes++;
    // `activity` uses `day` as its inline key path, so IndexedDB derives the
    // key from the value. Supplying a separate key here causes a DataError.
    await (await db()).put('activity', day);
  },

  async listTrash(): Promise<TrashedCourse[]> {
    return (await db()).getAll('trash');
  },
  async saveTrash(item: TrashedCourse): Promise<void> {
    writes++;
    await (await db()).put('trash', item);
  },
  async deleteTrash(courseId: string): Promise<void> {
    writes++;
    await (await db()).delete('trash', courseId);
  },

  async listGames(): Promise<SavedGame[]> {
    return (await db()).getAll('games');
  },
  async saveGame(game: SavedGame): Promise<void> {
    writes++;
    await (await db()).put('games', game);
  },
  async deleteGame(id: string): Promise<void> {
    writes++;
    const d = await db();
    const tombstones = ((await d.get('kv', 'tombstones')) as Record<string, string> | undefined) ?? {};
    tombstones[`game:${id}`] = new Date().toISOString();
    await d.put('kv', tombstones, 'tombstones');
    await d.delete('games', id);
  },

  async getChess(): Promise<ChessRecord> {
    const saved = (await (await db()).get('kv', 'chess')) as ChessRecord | undefined;
    const r = saved?.rating;
    const rating = r && typeof r.value === 'number' && typeof r.games === 'number' ? { value: r.value, games: r.games, peak: typeof r.peak === 'number' ? r.peak : r.value } : undefined;
    const ratings = readPools(saved?.ratings);
    const puzzles = readPuzzleRecord(saved?.puzzles);
    const achievements = readAchievements(saved?.achievements);
    const arcade = readArcade(saved?.arcade);
    const leaderboard = readAccount(saved?.leaderboard);
    return {
      endgames: { ...(saved?.endgames ?? {}) },
      ...(rating ? { rating } : {}),
      ...(ratings ? { ratings } : {}),
      ...(puzzles ? { puzzles } : {}),
      ...(achievements ? { achievements } : {}),
      ...(arcade ? { arcade } : {}),
      ...(leaderboard ? { leaderboard } : {})
    };
  },
  async saveChess(record: ChessRecord): Promise<void> {
    writes++;
    await (await db()).put('kv', record, 'chess');
  },
  /** A finished rated game and the rating it moved, together, so one is never kept without the other. */
  async saveGameAndChess(game: SavedGame, record: ChessRecord): Promise<void> {
    writes++;
    const tx = (await db()).transaction(['games', 'kv'], 'readwrite');
    await Promise.all([tx.objectStore('games').put(game), tx.objectStore('kv').put(record, 'chess'), tx.done]);
  },

  /** Small records kept beside the settings: the week's starting snapshot and milestone dates. */
  async getRecord<T>(key: RecordKey): Promise<T | undefined> {
    return (await (await db()).get('kv', key)) as T | undefined;
  },
  async saveRecord(key: RecordKey, value: unknown): Promise<void> {
    writes++;
    await (await db()).put('kv', value, key);
  },

  /**
   * Changes the learner's own cards in one step, starting from what is saved now, so another tab or a
   * sync that wrote in between is not overwritten. Returns the saved list.
   */
  updateOwnCards(change: (cards: OwnCard[]) => OwnCard[]): Promise<OwnCard[]> {
    return updateList('ownCards', 'card', readOwnCards, change);
  },
  updateMarks(change: (marks: Mark[]) => Mark[]): Promise<Mark[]> {
    return updateList('marks', 'mark', readMarks, change);
  },
  updateTasks(change: (tasks: Task[]) => Task[]): Promise<Task[]> {
    return updateList('tasks', 'task', readTasks, change);
  },
  updateTimetable(change: (hours: ClassHour[]) => ClassHour[]): Promise<ClassHour[]> {
    return updateList('timetable', 'lesson', readTimetable, change);
  },
  updateEvents(change: (events: CalendarEvent[]) => CalendarEvent[]): Promise<CalendarEvent[]> {
    return updateList('events', 'event', readEvents, change);
  },
  updateSubjectNotes(change: (notes: SubjectNote[]) => SubjectNote[]): Promise<SubjectNote[]> {
    return updateList('subjectNotes', 'snote', readSubjectNotes, change);
  },
  updatePages(change: (pages: NotePage[]) => NotePage[]): Promise<NotePage[]> {
    return updateList('pages', 'page', readPages, change);
  },

  async getSettings(): Promise<Settings> {
    const store = await db();
    const saved = await store.get('kv', 'settings');
    if (saved !== undefined || typeof navigator === 'undefined') return mergeSettings(saved);
    // The very first start. Who has studied here already keeps the language they know.
    const first = mergeSettings({ ...((await store.count('progress')) === 0 ? firstLanguages(navigator.language) : {}) });
    if (first.uiLanguage !== 'en') await store.put('kv', first, 'settings');
    return first;
  },
  async saveSettings(s: Settings): Promise<void> {
    writes++;
    await (await db()).put('kv', s, 'settings');
  },

  async exportBackup(): Promise<Backup> {
    const [courses, progress, courseMeta, settings, activity, trash, mastery, games, chess, iq, ownCards, drills, milestones, marks, tasks, timetable, events, subjectNotes, pages] = await Promise.all([
      this.listCourses(),
      this.listProgress(),
      this.listMeta(),
      this.getSettings(),
      this.listActivity(),
      this.listTrash(),
      this.listMastery(),
      this.listGames(),
      this.getChess(),
      this.getRecord<IqRecord>('iq'),
      this.getRecord('ownCards'),
      this.getRecord('drills'),
      this.getRecord('milestones'),
      this.getRecord('marks'),
      this.getRecord('tasks'),
      this.getRecord('timetable'),
      this.getRecord('events'),
      this.getRecord('subjectNotes'),
      this.getRecord('pages')
    ]);
    return {
      kind: 'course-app-backup',
      schemaVersion: USERDATA_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      courses,
      progress,
      courseMeta,
      settings,
      mastery,
      activity,
      trash,
      games,
      chess,
      iq: readIq(iq),
      ownCards: readOwnCards(ownCards),
      marks: readMarks(marks),
      tasks: readTasks(tasks),
      timetable: readTimetable(timetable),
      events: readEvents(events),
      subjectNotes: readSubjectNotes(subjectNotes),
      pages: readPages(pages),
      drills: readDrills(drills),
      milestones: readStringMap(milestones)
    };
  },

  /** Restores a backup. Items with the same id are replaced; everything else is kept. */
  async importBackup(b: Backup): Promise<void> {
    writes++;
    const d = await db();
    const tx = d.transaction(['courses', 'progress', 'courseMeta', 'activity', 'trash', 'mastery', 'games', 'kv'], 'readwrite');
    const jobs: Promise<unknown>[] = [tx.done];
    for (const c of b.courses) jobs.push(tx.objectStore('courses').put(c));
    for (const p of b.progress) jobs.push(tx.objectStore('progress').put(p));
    for (const m of b.courseMeta) jobs.push(tx.objectStore('courseMeta').put(m));
    for (const a of b.activity ?? []) jobs.push(tx.objectStore('activity').put(a));
    for (const t of b.trash ?? []) jobs.push(tx.objectStore('trash').put(t));
    for (const m of b.mastery ?? []) jobs.push(tx.objectStore('mastery').put(m));
    for (const g of b.games ?? []) jobs.push(tx.objectStore('games').put(g));
    if (b.chess) jobs.push(tx.objectStore('kv').put(keepAccount(b.chess, (await tx.objectStore('kv').get('chess')) as ChessRecord | undefined), 'chess'));
    jobs.push(tx.objectStore('kv').put(b.settings, 'settings'));
    if (b.iq) jobs.push(tx.objectStore('kv').put(restoreIq((await tx.objectStore('kv').get('iq')) as IqRecord | undefined, b.iq), 'iq'));
    // Both sides count: the better drill record and the earlier milestone date stay.
    if (b.drills) jobs.push(tx.objectStore('kv').put(mergeDrills(readDrills(await tx.objectStore('kv').get('drills')), b.drills), 'drills'));
    if (b.milestones) jobs.push(tx.objectStore('kv').put(mergeMilestones(readStringMap(await tx.objectStore('kv').get('milestones')), b.milestones), 'milestones'));
    if (b.ownCards) {
      // The backup's copy replaces a card with the same id; cards written since then stay.
      const kept = readOwnCards(await tx.objectStore('kv').get('ownCards'));
      jobs.push(tx.objectStore('kv').put(readOwnCards([...kept, ...b.ownCards]), 'ownCards'));
    }
    if (b.timetable) jobs.push(tx.objectStore('kv').put(readTimetable([...readTimetable(await tx.objectStore('kv').get('timetable')), ...b.timetable]), 'timetable'));
    if (b.subjectNotes) jobs.push(tx.objectStore('kv').put(readSubjectNotes([...readSubjectNotes(await tx.objectStore('kv').get('subjectNotes')), ...b.subjectNotes]), 'subjectNotes'));
    if (b.pages) jobs.push(tx.objectStore('kv').put(readPages([...readPages(await tx.objectStore('kv').get('pages')), ...b.pages]), 'pages'));
    if (b.events) jobs.push(tx.objectStore('kv').put(readEvents([...readEvents(await tx.objectStore('kv').get('events')), ...b.events]), 'events'));
    if (b.tasks) jobs.push(tx.objectStore('kv').put(readTasks([...readTasks(await tx.objectStore('kv').get('tasks')), ...b.tasks]), 'tasks'));
    if (b.marks) jobs.push(tx.objectStore('kv').put(readMarks([...readMarks(await tx.objectStore('kv').get('marks')), ...b.marks]), 'marks'));
    await Promise.all(jobs);
  },

  /** How many writes this page has made; a sync compares it before and after merging. */
  writeCount(): number {
    return writes;
  },

  /** Everything sync shares between devices, read in one go. */
  async exportSyncData(): Promise<SyncData> {
    const [backup, tombstones, school, schoolLocked] = await Promise.all([
      this.exportBackup(),
      this.getRecord('tombstones'),
      this.getRecord('schoolData'),
      this.getRecord('schoolLocked')
    ]);
    return syncDataFrom(backup, { tombstones, school, schoolLocked, newsRead: readVersion() });
  },

  /**
   * Replaces the synced data with a merged copy in one transaction: records the merge dropped (a course
   * deleted on the other device) are removed, everything else is written. Device-only settings stay.
   */
  async applySyncData(data: SyncData): Promise<void> {
    writes++;
    const d = await db();
    const stores = ['courses', 'progress', 'courseMeta', 'activity', 'trash', 'mastery', 'games', 'kv'] as const;
    const tx = d.transaction([...stores], 'readwrite');
    const jobs: Promise<unknown>[] = [tx.done];
    const replace = async <T>(store: Exclude<(typeof stores)[number], 'kv'>, items: T[], key: (item: T) => string) => {
      const keep = new Set(items.map(key));
      const os = tx.objectStore(store);
      for (const existing of await os.getAllKeys()) if (!keep.has(String(existing))) await os.delete(existing);
      for (const item of items) await os.put(item as never);
    };
    jobs.push(replace('courses', data.courses, (c) => c.id));
    jobs.push(replace('progress', data.progress, (p) => p.courseId));
    jobs.push(replace('courseMeta', data.courseMeta, (m) => m.courseId));
    jobs.push(replace('mastery', data.mastery, (m) => m.courseId));
    jobs.push(replace('trash', data.trash, (t) => t.courseId));
    jobs.push(replace('activity', data.activity, (a) => a.day));
    jobs.push(replace('games', data.games, (g) => g.id));
    const kv = tx.objectStore('kv');
    const ownSettings = mergeSettings(await kv.get('settings')) as unknown as Record<string, unknown>;
    const settings = { ...data.settings } as unknown as Record<string, unknown>;
    for (const key of DEVICE_SETTINGS) {
      if (ownSettings[key] === undefined) delete settings[key];
      else settings[key] = ownSettings[key];
    }
    jobs.push(kv.put(settings, 'settings'));
    jobs.push(kv.put(data.chess, 'chess'));
    jobs.push(kv.put(data.drills, 'drills'));
    jobs.push(kv.put(data.milestones, 'milestones'));
    jobs.push(kv.put(data.tombstones, 'tombstones'));
    jobs.push(kv.put(data.iq, 'iq'));
    jobs.push(kv.put(data.ownCards, 'ownCards'));
    jobs.push(kv.put(data.marks, 'marks'));
    jobs.push(kv.put(data.tasks, 'tasks'));
    jobs.push(kv.put(data.timetable, 'timetable'));
    jobs.push(kv.put(data.events, 'events'));
    jobs.push(kv.put(data.subjectNotes, 'subjectNotes'));
    jobs.push(kv.put(data.pages, 'pages'));
    // What went wrong on this device stays noted here, or a refused sign-in would be tried again and again.
    const own = ((await kv.get('schoolData')) ?? {}) as Record<string, { problem?: string }>;
    jobs.push(kv.put(Object.fromEntries(Object.entries(data.school).map(([id, s]) => [id, { ...s, ...(own[id]?.problem ? { problem: own[id].problem } : {}) }])), 'schoolData'));
    if (data.schoolLocked) jobs.push(kv.put(data.schoolLocked, 'schoolLocked'));
    await Promise.all(jobs);
    takeRead(data.newsRead);
  },

  /** Drops what a school app said and notes it, so the other devices drop it too. */
  async forgetSchool(id: string): Promise<void> {
    writes++;
    const tx = (await db()).transaction('kv', 'readwrite');
    const { [id]: _gone, ...rest } = ((await tx.store.get('schoolData')) ?? {}) as Record<string, unknown>;
    await tx.store.put(rest, 'schoolData');
    const { [id]: _letters, ...others } = ((await tx.store.get('schoolPrivate')) ?? {}) as Record<string, unknown>;
    await tx.store.put(others, 'schoolPrivate');
    await tx.store.put({ ...((await tx.store.get('tombstones')) as Record<string, string> | undefined), [`school:${id}`]: new Date().toISOString() }, 'tombstones');
    await tx.done;
  },

  /** Deletes everything this app has saved in this browser. */
  async eraseAll(): Promise<void> {
    writes++;
    const d = await db();
    const stores = [...d.objectStoreNames];
    const tx = d.transaction(stores, 'readwrite');
    await Promise.all([...stores.map((name) => tx.objectStore(name).clear()), tx.done]);
  },

  /** Asks the browser not to evict this site's data when the device is low on space. */
  async requestPersistence(): Promise<boolean> {
    if (isShared()) return false;
    try {
      if (navigator.storage?.persisted && (await navigator.storage.persisted())) return true;
      if (navigator.storage?.persist) return await navigator.storage.persist();
    } catch {
      /* not supported */
    }
    return false;
  }
};

