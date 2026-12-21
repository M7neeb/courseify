import type { Course, CourseProgress } from './types.ts';
import { normalizeCredit } from './commons.ts';

export function newProgress(courseId: string, courseVersion = 1): CourseProgress {
  return {
    courseId,
    courseVersion,
    completedLessons: [],
    answers: {},
    videoOverrides: {},
    imageOverrides: {},
    lastOpened: new Date().toISOString()
  };
}

// What a learner can take back: a lesson marked not done, a deleted note, a saved lesson removed.
export const CHANGE_LISTS = ['completedLessons', 'bookmarks'] as const;
export const CHANGE_MAPS = ['notes', 'questionNotes', 'imageOverrides', 'videoOverrides'] as const;

/** Notes in `after.changed` when each entry that differs from `before` was set or removed. */
export function stampChanges(before: CourseProgress, after: CourseProgress, at: string): void {
  const stamp = (key: string) => ((after.changed ??= {})[key] = at);
  for (const field of CHANGE_LISTS) {
    const was = new Set(before[field] ?? []);
    const is = new Set(after[field] ?? []);
    for (const id of new Set([...was, ...is])) if (was.has(id) !== is.has(id)) stamp(`${field}:${id}`);
  }
  for (const field of CHANGE_MAPS) {
    const was = before[field] ?? {};
    const is = after[field] ?? {};
    for (const id of new Set([...Object.keys(was), ...Object.keys(is)])) if (was[id] !== is[id]) stamp(`${field}:${id}`);
  }
}

/** Accepts anything from a backup file and returns a safe progress record, or null if unusable. */
export function normalizeProgress(raw: unknown): CourseProgress | null {
  if (typeof raw !== 'object' || raw === null) return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.courseId !== 'string' || r.courseId === '') return null;
  const p = newProgress(r.courseId, typeof r.courseVersion === 'number' ? r.courseVersion : 1);
  if (Array.isArray(r.completedLessons)) p.completedLessons = r.completedLessons.filter((x): x is string => typeof x === 'string');
  if (typeof r.answers === 'object' && r.answers !== null) p.answers = r.answers as CourseProgress['answers'];
  if (typeof r.videoOverrides === 'object' && r.videoOverrides !== null) {
    p.videoOverrides = r.videoOverrides as CourseProgress['videoOverrides'];
  }
  if (typeof r.imageOverrides === 'object' && r.imageOverrides !== null) {
    p.imageOverrides = r.imageOverrides as CourseProgress['imageOverrides'];
  }
  if (typeof r.imageCredits === 'object' && r.imageCredits !== null && !Array.isArray(r.imageCredits)) {
    const credits = Object.entries(r.imageCredits).flatMap(([id, raw]) => {
      const credit = normalizeCredit(raw);
      return credit ? [[id, credit] as const] : [];
    });
    if (credits.length > 0) p.imageCredits = Object.fromEntries(credits);
  }
  if (typeof r.notes === 'object' && r.notes !== null && !Array.isArray(r.notes)) {
    p.notes = Object.fromEntries(
      Object.entries(r.notes).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    );
  }
  if (typeof r.questionNotes === 'object' && r.questionNotes !== null && !Array.isArray(r.questionNotes)) {
    p.questionNotes = Object.fromEntries(
      Object.entries(r.questionNotes).filter((entry): entry is [string, string] => typeof entry[1] === 'string')
    );
  }
  if (typeof r.reflections === 'object' && r.reflections !== null && !Array.isArray(r.reflections)) {
    p.reflections = Object.fromEntries(
      Object.entries(r.reflections).filter(
        (entry): entry is [string, NonNullable<CourseProgress['reflections']>[string]] => typeof entry[1] === 'object' && entry[1] !== null
      )
    );
  }
  if (typeof r.reports === 'object' && r.reports !== null && !Array.isArray(r.reports)) {
    p.reports = Object.fromEntries(
      Object.entries(r.reports).filter(
        (entry): entry is [string, NonNullable<CourseProgress['reports']>[string]] =>
          typeof entry[1] === 'object' && entry[1] !== null && ['wrong', 'unclear', 'typo', 'other'].includes((entry[1] as { reason?: string }).reason ?? '')
      )
    );
  }
  if (typeof r.videos === 'object' && r.videos !== null && !Array.isArray(r.videos)) {
    const videos: NonNullable<CourseProgress['videos']> = {};
    for (const [id, raw] of Object.entries(r.videos as Record<string, unknown>)) {
      const spot = raw as { time?: unknown; watched?: unknown; at?: unknown } | null;
      if (!spot || typeof spot.time !== 'number' || !Number.isFinite(spot.time) || spot.time < 0 || typeof spot.at !== 'string') continue;
      videos[id] = { time: spot.time, at: spot.at, ...(spot.watched === true ? { watched: true } : {}) };
    }
    p.videos = videos;
  }
  if (Array.isArray(r.bookmarks)) p.bookmarks = [...new Set(r.bookmarks.filter((x): x is string => typeof x === 'string'))];
  if (typeof r.changed === 'object' && r.changed !== null && !Array.isArray(r.changed)) {
    p.changed = Object.fromEntries(Object.entries(r.changed).filter((entry): entry is [string, string] => typeof entry[1] === 'string'));
  }
  if (typeof r.lastOpened === 'string') p.lastOpened = r.lastOpened;
  const pos = r.position as { lessonId?: unknown } | undefined;
  if (pos && typeof pos.lessonId === 'string') p.position = { lessonId: pos.lessonId };
  return p;
}

/** Drops completed ids that no longer exist after a course update (answers are kept: ids are stable). */
export function pruneProgress(course: Course, p: CourseProgress, validIds: string[]): CourseProgress {
  const valid = new Set(validIds);
  return {
    ...p,
    courseVersion: course.version ?? p.courseVersion,
    completedLessons: p.completedLessons.filter((id) => valid.has(id))
  };
}
