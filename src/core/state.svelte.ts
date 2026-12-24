// App-wide reactive state (Svelte 5 runes). Screens read `app` and call the functions below;
// only these functions write to storage.

import { SYNCED_EVENT, asRestoredAt } from './syncMerge.ts';
import { startNews } from './newsSeen.ts';
import { isShared } from './shared.ts';
import { storage } from './storage.ts';
import { DEVICE_SETTINGS, defaultSettings, patchOverrides, settingsFor } from './settings.ts';
import { formatHash, parseHash } from './router.ts';
import { navDirection } from './navMotion.ts';
import { flushSync } from 'svelte';
import { flattenCourse, isNewerVersion } from './course-utils.ts';
import { t } from '../i18n/i18n.ts';
import { newProgress, pruneProgress, stampChanges } from './progress.ts';
import { withFocus, type FocusRun } from './focus.ts';
import { dayKey, emptyDay, withActivity, type ActivityDay } from './activity.ts';
import { applyReview } from './exercise.ts';
import { applyCard, daysRightFromLog } from './srs.ts';
import { splitClips } from './clips.ts';
import { makeTrashed, purgeExpired } from './trash.ts';
import { CATALOG } from './catalog.ts';
import { validateCourse } from './validate.ts';
import { fromBase64, toBase64 } from './cardPictures.ts';
import { applyEdit, type QuestionEdit } from './editQuestion.ts';
import {
  MASTERY,
  applyOutcome,
  courseSkills,
  emptyCourseMastery,
  emptySkillMastery,
  itemForSkill,
  courseMasteryShown,
  skillIndex,
  unitMasteryShown
} from './mastery.ts';
import type {
  Backup,
  Course,
  CourseMastery,
  CourseMeta,
  CourseProgress,
  MasteryAttempt,
  MistakeLogEntry,
  Reflection,
  Route,
  Settings,
  CourseSettingKey,
  SkillMastery,
  TrashedCourse
} from './types.ts';

/** A short-lived message; `actionLabel`/`onAction` add an optional undo-style button. */
export interface Toast {
  id: number;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
}

export const app = $state({
  ready: false,
  route: parseHash(typeof location !== 'undefined' ? location.hash : '') as Route,
  focusMode: false,
  /** The keyboard shortcuts list ("?"); a screen flag, never saved. */
  shortcutsOpen: false,
  settings: defaultSettings() as Settings,
  courses: [] as Course[],
  progress: {} as Record<string, CourseProgress>,
  meta: {} as Record<string, CourseMeta>,
  mastery: {} as Record<string, CourseMastery>,
  activity: {} as Record<string, ActivityDay>,
  trash: {} as Record<string, TrashedCourse>,
  /** Recorded voices on this device: course id -> the names of its recordings. A plain Map, read only when something is said. */
  clips: new Map<string, Set<string>>(),
  toast: null as Toast | null,
  persisted: false,
  /** Local storage could not be opened at start: nothing loads and nothing will be saved. */
  storageFailed: false,
  /** How the last settings change went, for the "Saved" note in Settings. */
  settingsSave: { status: 'idle' as 'idle' | 'saving' | 'saved' | 'failed', count: 0 }
});

let toastTimer: ReturnType<typeof setTimeout> | undefined;
let toastSeq = 0;

export function showToast(message: string, options: { actionLabel?: string; onAction?: () => void } = {}): void {
  const id = ++toastSeq;
  app.toast = { id, message, actionLabel: options.actionLabel, onAction: options.onAction };
  clearTimeout(toastTimer);
  // Give the user longer when there is something to click.
  toastTimer = setTimeout(() => {
    if (app.toast?.id === id) app.toast = null;
  }, options.actionLabel ? 7000 : 3500);
}

export function dismissToast(): void {
  clearTimeout(toastTimer);
  app.toast = null;
}

/** Runs the toast's action (for example "Undo") and clears the toast. */
export function runToastAction(): void {
  const current = app.toast;
  dismissToast();
  current?.onAction?.();
}

export function navigate(route: Route): void {
  if (route.name !== 'player') app.focusMode = false;
  const hash = formatHash(route);
  if (location.hash === hash) app.route = route;
  else location.hash = hash;
}

/**
 * For going on to a page after something was saved: whoever has opened another page in the meantime
 * stays there. Call it before the saving, and what it gives back after it.
 */
export function stillHere(): () => boolean {
  const hash = location.hash;
  return () => location.hash === hash;
}

let skipNextTransition = false;
let runningTransition: ViewTransition | null = null;
let tapAt: { x: number; y: number; done: Promise<unknown> } | null = null;

// While a view transition runs, the browser hit-tests every tap to <html>, so a quick tap on the
// page that just arrived would be lost. Such a tap ends the transition at once and, once the
// transition layer is gone, is handed on to whatever is under the finger.
function passTapsThrough(): void {
  document.addEventListener('pointerdown', (e) => {
    const vt = runningTransition;
    if (!vt || e.target !== document.documentElement) return;
    tapAt = { x: e.clientX, y: e.clientY, done: vt.finished.catch(() => {}) };
    vt.skipTransition();
  }, true);
  document.addEventListener('click', (e) => {
    const at = tapAt;
    tapAt = null;
    if (!at || e.target !== document.documentElement) return;
    e.stopPropagation();
    void at.done.then(() => {
      const under = document.elementFromPoint(at.x, at.y);
      if (!under || under === document.documentElement || under === document.body) return;
      under.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, composed: true, clientX: at.x, clientY: at.y, view: window }));
    });
  }, true);
}

/** The next page change happens without a transition: a finger swipe has already moved the page. */
export function skipPageTransition(): void {
  skipNextTransition = true;
}

/** Changes the page, inside a view transition where the browser has them and motion is welcome. */
function showRoute(next: Route, event?: HashChangeEvent): void {
  const skip = skipNextTransition;
  skipNextTransition = false;
  const calm = app.settings.reduceMotion || matchMedia('(prefers-reduced-motion: reduce)').matches;
  // Safari's own back swipe already animated the change (hasUAVisualTransition).
  const uaAnimated = (event as (HashChangeEvent & { hasUAVisualTransition?: boolean }) | undefined)?.hasUAVisualTransition === true;
  if (skip || calm || uaAnimated || typeof document.startViewTransition !== 'function' || document.visibilityState !== 'visible') {
    app.route = next;
    return;
  }
  const dir = navDirection(app.route, next);
  const root = document.documentElement;
  root.dataset.nav = dir;
  const vt = document.startViewTransition(() => flushSync(() => { app.route = next; }));
  runningTransition = vt;
  // A quick second tap skips this transition; that is expected, not an error.
  vt.ready.catch(() => {});
  void vt.finished.catch(() => {}).finally(() => {
    if (root.dataset.nav === dir) delete root.dataset.nav;
    if (runningTransition === vt) runningTransition = null;
  });
}

export async function initApp(): Promise<void> {
  window.addEventListener('hashchange', (event) => showRoute(parseHash(location.hash), event));
  passTapsThrough();
  startNews(!catalogOffered());
  try {
    await loadAll();
    // Drop anything that has sat in the trash past the grace period.
    await purgeTrash();
    await dropLooseClips();
    // A shared computer shows what is in Drive. Its memory is new each time, so removed courses would come back.
    if (!isShared()) await installCatalog();
  } catch {
    // Storage can be blocked (for example in some private browsing modes). The app still opens, empty.
    app.storageFailed = true;
    showToast(t('storage.unavailable'));
  }
  app.ready = true;
  // Not awaited: Firefox only answers once the learner clicks its "keep data" prompt, which may
  // be never, and sync and the leaderboard start when this function returns.
  void storage.requestPersistence().then((kept) => (app.persisted = kept));
}

// Catalog courses already put in the library once. A course the learner removes is not put back.
const CATALOG_SEEN_KEY = 'course-app:catalogSeen';

/** Whether the app was open on this device before. */
function catalogOffered(): boolean {
  try {
    return localStorage.getItem(CATALOG_SEEN_KEY) !== null;
  } catch {
    return false;
  }
}

function catalogSeen(): string[] {
  try {
    const raw = JSON.parse(localStorage.getItem(CATALOG_SEEN_KEY) ?? '[]');
    return Array.isArray(raw) ? raw.filter((id): id is string => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** Puts every course that comes with the app into the library the first time the app sees it. */
async function installCatalog(): Promise<void> {
  const seen = catalogSeen();
  const before = seen.length;
  for (const entry of CATALOG) {
    if (seen.includes(entry.id)) continue;
    if (!app.courses.some((c) => c.id === entry.id) && !app.trash[entry.id]) {
      try {
        const result = validateCourse(await entry.load());
        if (!result.ok || !result.course) continue;
        await saveCourse(result.course);
      } catch {
        // Offline before the course was ever cached: try again on the next start.
        continue;
      }
    }
    seen.push(entry.id);
  }
  await updateCatalogCourses();
  if (seen.length === before) return;
  try {
    localStorage.setItem(CATALOG_SEEN_KEY, JSON.stringify(seen));
  } catch {
    // Storage blocked: the courses are installed; at worst a removed one comes back once.
  }
}

/**
 * When a new app version ships a newer copy of a built-in course, installs it by itself. Progress
 * stays: it is keyed by ids that do not change between versions.
 */
async function updateCatalogCourses(): Promise<void> {
  const updated: string[] = [];
  for (const entry of CATALOG) {
    const installed = getCourse(entry.id);
    if (!installed || !isNewerVersion(entry.version, installed.version)) continue;
    try {
      const result = validateCourse(await entry.load());
      if (!result.ok || !result.course) continue;
      await saveCourse(result.course);
      updated.push(displayTitle(result.course));
    } catch {
      // Offline before the new copy was cached: try again on the next start.
    }
  }
  if (updated.length > 0) showToast(t('catalog.autoUpdated', { titles: updated.join(', ') }));
}

/** Reads everything from storage again (after a sync wrote the merged data). */
export function reloadAll(): Promise<void> {
  return loadAll();
}

async function loadAll(): Promise<void> {
  const [settings, courses, progress, meta, activity, trash, mastery] = await Promise.all([
    storage.getSettings(),
    storage.listCourses(),
    storage.listProgress(),
    storage.listMeta(),
    storage.listActivity(),
    storage.listTrash(),
    storage.listMastery()
  ]);
  app.settings = settings;
  app.courses = courses;
  app.progress = Object.fromEntries(progress.map((p) => [p.courseId, p]));
  app.meta = Object.fromEntries(meta.map((m) => [m.courseId, m]));
  app.activity = Object.fromEntries(activity.map((a) => [a.day, a]));
  app.trash = Object.fromEntries(trash.map((t) => [t.courseId, t]));
  app.mastery = Object.fromEntries(mastery.map((m) => [m.courseId, m]));
}

/** Which recordings are on this device, by course. Known ahead, because a phone wants the sound to start in the tap itself. */
async function loadClips(): Promise<void> {
  const byCourse = new Map<string, Set<string>>();
  for (const [courseId, key] of await storage.clipKeys()) {
    if (!byCourse.has(courseId)) byCourse.set(courseId, new Set());
    byCourse.get(courseId)!.add(key);
  }
  app.clips = byCourse;
}

/** Removes the recordings of courses that are gone for good. A course in the trash keeps its own. */
async function dropLooseClips(): Promise<void> {
  await loadClips();
  for (const id of [...app.clips.keys()]) {
    if (getCourse(id) || app.trash[id]) continue;
    await storage.deleteClips(id);
    app.clips.delete(id);
  }
}

export function getCourse(id: string): Course | undefined {
  return app.courses.find((c) => c.id === id);
}

export function displayTitle(course: Course): string {
  return app.meta[course.id]?.customTitle || course.title;
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const synced = Object.keys(patch).some((key) => !DEVICE_SETTINGS.includes(key as keyof Settings));
  app.settings = { ...app.settings, ...patch, ...(synced ? { changedAt: new Date().toISOString() } : {}) };
  const count = app.settingsSave.count + 1;
  app.settingsSave = { status: 'saving', count };
  try {
    await storage.saveSettings($state.snapshot(app.settings) as Settings);
  } catch (err) {
    if (app.settingsSave.count === count) app.settingsSave = { status: 'failed', count };
    throw err;
  }
  // A later change may still be writing; only the newest one reports.
  if (app.settingsSave.count === count) app.settingsSave = { status: 'saved', count };
}

/** The settings that apply inside a course: app settings plus the course's own choices. */
export function courseSettings(courseId: string | null | undefined): Settings {
  return settingsFor(app.settings, courseId);
}

/** Changes a course's own settings; a `null` value makes that setting follow the app again. */
export async function updateCourseSettings(courseId: string, patch: Partial<Record<CourseSettingKey, unknown>>): Promise<void> {
  const next = patchOverrides(app.settings.courseOverrides?.[courseId], patch);
  const all = { ...(app.settings.courseOverrides ?? {}) };
  if (Object.keys(next).length > 0) all[courseId] = next;
  else delete all[courseId];
  await updateSettings({ courseOverrides: all });
}

/** Removes every course-specific setting of a course. */
export async function resetCourseSettings(courseId: string): Promise<void> {
  const all = { ...(app.settings.courseOverrides ?? {}) };
  delete all[courseId];
  await updateSettings({ courseOverrides: all });
}

/**
 * Saves a hand-made fix to one question (see editQuestion.ts) and drops its report, since the
 * problem is fixed. Resolves once both are stored: null, or why the edit was not saved.
 */
export async function saveQuestionEdit(courseId: string, questionId: string, lang: string, edit: QuestionEdit): Promise<string | null> {
  const current = getCourse(courseId);
  if (!current) return 'missing';
  const result = applyEdit($state.snapshot(current) as Course, questionId, lang, edit);
  if (!result.ok) return result.error;
  try {
    await saveCourse(result.course);
    await clearReports(courseId, [questionId]);
  } catch {
    return 'storage';
  }
  return null;
}

/** Saves a course. If it already exists its content is replaced and progress is kept. */
export async function saveCourse(added: Course): Promise<void> {
  const { course, clips } = splitClips(added);
  await storage.saveCourse(course);
  if (clips) {
    try {
      await storage.saveClips(course.id, clips);
      await loadClips();
    } catch {
      showToast(t('say.noRoom'));
    }
  }
  // The course is back: an old copy in the trash must not overwrite it later. When the library had
  // no copy, the trash holds its progress, and adding the course again should pick that up.
  const trashed = app.trash[course.id];
  if (trashed) {
    if (!getCourse(course.id)) {
      const item = $state.snapshot(trashed) as TrashedCourse;
      if (item.meta) {
        await storage.saveMeta(item.meta);
        app.meta[course.id] = item.meta;
      }
      if (item.progress) app.progress[course.id] = item.progress;
      if (item.mastery) {
        await storage.saveMastery(item.mastery);
        app.mastery[course.id] = item.mastery;
      }
    }
    await storage.deleteTrash(course.id);
    delete app.trash[course.id];
  }
  const idx = app.courses.findIndex((c) => c.id === course.id);
  if (idx >= 0) app.courses[idx] = course;
  else app.courses.push(course);
  await updateMeta(course.id, { savedAt: new Date().toISOString() }, false);
  const existing = app.progress[course.id];
  if (existing) {
    const ids = flattenCourse(course).map((i) => i.id);
    const pruned = pruneProgress(course, $state.snapshot(existing) as CourseProgress, ids);
    app.progress[course.id] = pruned;
    await storage.saveProgress(pruned);
  }
}

/** Moves a course to the trash (recoverable) instead of deleting it outright. */
export async function removeCourse(id: string): Promise<void> {
  const course = getCourse(id);
  if (!course) return;
  const item = makeTrashed(course, app.meta[id], app.progress[id], new Date(), app.mastery[id]);
  await storage.saveTrash($state.snapshot(item) as TrashedCourse);
  app.trash[id] = item;
  await storage.deleteCourse(id);
  app.courses = app.courses.filter((c) => c.id !== id);
  delete app.progress[id];
  delete app.meta[id];
  delete app.mastery[id];
}

/** Puts a trashed course back, with its meta and progress. */
export async function restoreCourse(id: string): Promise<boolean> {
  const item = app.trash[id];
  if (!item) return false;
  await storage.saveCourse($state.snapshot(item.course) as Course);
  if (item.meta) await storage.saveMeta($state.snapshot(item.meta) as CourseMeta);
  if (item.progress) await storage.saveProgress($state.snapshot(item.progress) as CourseProgress);
  if (item.mastery) await storage.saveMastery($state.snapshot(item.mastery) as CourseMastery);
  await storage.deleteTrash(id);
  delete app.trash[id];
  await loadAll();
  await updateMeta(id, {});
  return true;
}

/** Removes trash items that are past the grace period. Returns what was purged. */
export async function purgeTrash(now: Date = new Date()): Promise<TrashedCourse[]> {
  const { purged } = purgeExpired(Object.values(app.trash), now);
  for (const item of purged) {
    await storage.deleteTrash(item.courseId);
    delete app.trash[item.courseId];
  }
  return purged;
}

async function updateMeta(courseId: string, patch: Partial<CourseMeta>, stamp = true): Promise<void> {
  const next: CourseMeta = { ...(app.meta[courseId] ?? { courseId }), ...patch, courseId };
  if (stamp) next.updatedAt = new Date().toISOString();
  app.meta[courseId] = next;
  await storage.saveMeta($state.snapshot(next) as CourseMeta);
}

export function renameCourse(courseId: string, title: string): Promise<void> {
  return updateMeta(courseId, { customTitle: title.trim() || undefined });
}

/** Removes the report flags of questions that were fixed. */
export async function clearReports(courseId: string, questionIds: string[]): Promise<void> {
  if (!app.progress[courseId]?.reports) return;
  await updateProgress(courseId, (p) => {
    for (const id of questionIds) delete p.reports?.[id];
  });
}

/** The exam day for a course (YYYY-MM-DD), or empty to remove it. */
export function setExamDate(courseId: string, examDate: string): Promise<void> {
  return updateMeta(courseId, { examDate: /^\d{4}-\d{2}-\d{2}$/.test(examDate) ? examDate : undefined });
}

/** The courses being learned. Archived ones rest: no reviews, no mistakes, no games. */
export function activeCourses(): Course[] {
  return app.courses.filter((course) => !app.meta[course.id]?.archived);
}

export function setArchived(courseId: string, archived: boolean): Promise<void> {
  return updateMeta(courseId, { archived });
}

export function setCourseTags(courseId: string, tags: string[]): Promise<void> {
  const clean = [...new Set(tags.map((tag) => tag.trim()).filter(Boolean))];
  return updateMeta(courseId, { tags: clean });
}

export function getProgress(courseId: string): CourseProgress {
  return app.progress[courseId] ?? newProgress(courseId, getCourse(courseId)?.version ?? 1);
}

/** Change a course's progress in place, stamp it, and save it. */
export async function updateProgress(courseId: string, change: (p: CourseProgress) => void): Promise<void> {
  const p = app.progress[courseId] ?? newProgress(courseId, getCourse(courseId)?.version ?? 1);
  app.progress[courseId] = p;
  const live = app.progress[courseId] as CourseProgress;
  const before = $state.snapshot(live) as CourseProgress;
  change(live);
  const now = new Date().toISOString();
  stampChanges(before, live, now);
  live.lastOpened = now;
  await storage.saveProgress($state.snapshot(live) as CourseProgress);
}

/** Saves part of a lesson's or unit's reflection (brain dump, explanation). */
export function saveReflection(courseId: string, key: string, patch: Partial<Reflection>): Promise<void> {
  return updateProgress(courseId, (p) => {
    p.reflections ??= {};
    p.reflections[key] = { ...(p.reflections[key] ?? {}), ...patch };
  });
}

/** Records one correct answer (+10 XP) or one completed lesson (+5 XP) toward today's activity. */
export async function recordActivity(kind: 'correct' | 'lesson'): Promise<void> {
  const day = dayKey(new Date());
  const next = withActivity(app.activity[day] ?? emptyDay(day), kind);
  app.activity[day] = next;
  await storage.saveActivity($state.snapshot(next) as ActivityDay);
}

/** Adds minutes from the focus timer to a day. */
export async function recordFocus(day: string, minutes: number, run: Pick<FocusRun, 'startedAt' | 'subject'>): Promise<void> {
  const next = withFocus(app.activity[day] ?? emptyDay(day), minutes, run);
  app.activity[day] = next;
  await storage.saveActivity($state.snapshot(next) as ActivityDay);
}

// ---------- Mastery ----------

/** Saved mastery for a course, or undefined when nothing has been practised yet. */
export function getMastery(courseId: string): CourseMastery | undefined {
  return app.mastery[courseId];
}

export function getSkillMastery(courseId: string, skillId: string): SkillMastery | undefined {
  return app.mastery[courseId]?.skills[skillId];
}

/** A unit's mastery for display, 0-100, or null when the unit has nothing to practise. */
export function unitMasteryFor(courseId: string, moduleId: string): number | null {
  const course = getCourse(courseId);
  return course ? unitMasteryShown(course, app.mastery[courseId], moduleId) : null;
}

/** A course's mastery for display, 0-100, the same number on every screen. */
export function courseMasteryFor(courseId: string): number {
  const course = getCourse(courseId);
  return course ? courseMasteryShown(course, app.mastery[courseId]) : 0;
}

/**
 * Records one graded attempt: it moves the question's skill forward and appends the attempt to the
 * persistent mistake log. This is the only place mastery is written.
 */
export function recordMasteryAttempt(courseId: string, attempt: MasteryAttempt, now: Date = new Date()): void {
  const course = getCourse(courseId);
  if (!course) return;
  const skillId = skillIndex(course).get(attempt.questionId);
  if (!skillId) return;
  const skill = courseSkills(course).find((s) => s.id === skillId);
  const item = itemForSkill(course, skillId);

  const current = app.mastery[courseId] ?? emptyCourseMastery(courseId, now);
  const previous = current.skills[skillId] ?? emptySkillMastery(skillId, now);
  const nextSkill = applyOutcome(
    previous,
    {
      questionId: attempt.questionId,
      correct: attempt.correct,
      usedHint: attempt.usedHint,
      // A wrong answer only costs a tier inside a module test, the final exam or a course challenge.
      inTest: attempt.inTest ?? (item !== undefined && item.kind !== 'lesson'),
      totalQuestions: skill?.questionIds.length ?? 1,
      ...(skill ? { questionIds: skill.questionIds } : {}),
      freshTry: attempt.freshTry
    },
    now
  );

  const entry: MistakeLogEntry = {
    questionId: attempt.questionId,
    skillId,
    moduleId: skill?.moduleId ?? null,
    given: attempt.given,
    correct: attempt.correct,
    at: now.toISOString(),
    ...(attempt.confidence ? { confidence: attempt.confidence } : {})
  };

  const record: CourseMastery = {
    ...current,
    skills: { ...current.skills, [skillId]: nextSkill },
    // Spaced re-review: a wrong answer schedules the question, a correct one clears it.
    reviews: applyReview(current.reviews, attempt.questionId, attempt.correct, now),
    // Spaced repetition for every answer: right answers come back later, wrong ones sooner.
    cards: applyCard(
      current.cards,
      attempt.questionId,
      skillId,
      { correct: attempt.correct, usedHint: attempt.usedHint, confidence: attempt.confidence },
      now,
      courseSettings(courseId).desiredRetention,
      current.cards?.[attempt.questionId] && current.cards[attempt.questionId].daysRight === undefined ? daysRightFromLog(current.mistakes, attempt.questionId) : undefined
    ),
    mistakes: [...current.mistakes, entry].slice(-MASTERY.mistakeLogLimit),
    updatedAt: now.toISOString()
  };
  app.mastery[courseId] = record;
  void storage.saveMastery($state.snapshot(record) as CourseMastery);
}

export async function exportBackup(): Promise<Backup> {
  // The pictures lie in a store of their own. The file has them too, or a restored note would point at nothing.
  const photos: Record<string, string> = {};
  for (const id of await storage.photoIds()) {
    const picture = await storage.getPhoto(id);
    if (picture) photos[id] = toBase64(picture);
  }
  return { ...(await storage.exportBackup()), ...(Object.keys(photos).length > 0 ? { photos } : {}) };
}

export async function restoreBackup(backup: Backup): Promise<void> {
  // Pictures first: the notes that show them must not be there without them.
  for (const [id, picture] of Object.entries(backup.photos ?? {})) await storage.savePhoto(id, fromBase64(picture));
  await storage.importBackup(asRestoredAt(backup, new Date()));
  await loadAll();
  // Chess and drills keep their own copy; they reload on the same signal a sync sends, or their next
  // save would write the old data back over the restore.
  if (typeof window !== 'undefined') window.dispatchEvent(new CustomEvent(SYNCED_EVENT));
}
