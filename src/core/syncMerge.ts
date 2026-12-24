// Combines this device's data with the copy in Google Drive, so the PC and the phone can both be used
// between syncs without either one overwriting the other. Pure logic: no storage, no network.

import { newerVersion, readVersionText } from './version.ts';
import { readSpells, type ActivityDay } from './activity.ts';
import type {
  AnswerRecord,
  Backup,
  ChessRecord,
  Course,
  CourseMastery,
  CourseMeta,
  CourseProgress,
  MistakeLogEntry,
  QuestionReview,
  Reflection,
  Mark,
  Task,
  CalendarEvent,
  NotePage,
  SubjectNote,
  ClassHour,
  OwnCard,
  ReviewCard,
  SavedGame,
  Settings,
  SkillMastery,
  TrashedCourse
} from './types.ts';
import { mergeArcade } from './arcade.ts';
import { mergeAccount } from './leaderboard/account.ts';
import { analyzeImport } from './import.ts';
import { reviewInterval } from './exercise.ts';
import { USERDATA_SCHEMA_VERSION } from './types.ts';
import { MASTERY } from './mastery.ts';
import { isExpired } from './trash.ts';
import { CHANGE_LISTS, CHANGE_MAPS, normalizeProgress } from './progress.ts';
import { DEVICE_SETTINGS } from './settings.ts';
import { mergePool, RATING_POOLS } from './rating.ts';
import { mergePuzzles } from './puzzles.ts';
import { mergeAchievements } from './achievements.ts';
import { mergeDrills, mergeKeyed, mergeMilestones, readDrills, readStringMap, type SyncDrillStat } from './smallRecords.ts';
import { mergeMarks, readMarks, touchMarks } from './grades.ts';
import { mergeTasks, readTasks, touchTasks } from './homework.ts';
import { touch } from './listRecords.ts';
import { mergePages, readPages } from './pages.ts';
import { mergeSubjectNotes, readSubjectNotes } from './subjectNotes.ts';
import { mergeEvents, readEvents } from './events.ts';
import { mergeTimetable, readTimetable } from './timetable.ts';
import { mergeOwnCards, readOwnCards, touchCards } from './ownCards.ts';
import { mergeIq, readIq, type IqRecord } from './iq/syncIq.ts';
import { mergeLocked, mergeShared, readLocked, readShared, type LockedLogins, type SharedSchool } from './school/share.ts';

/** Fired on window after a sync changed this device's data, so stores holding their own copy reload. */
export const SYNCED_EVENT = 'courseify:synced';

/** Bumped only when the sync file changes in a way older apps cannot read. */
export const SYNC_FORMAT_VERSION = 1;

/** Everything that is synced: a backup plus the notes on what was deleted. */
export interface SyncData {
  courses: Course[];
  progress: CourseProgress[];
  courseMeta: CourseMeta[];
  settings: Settings;
  mastery: CourseMastery[];
  activity: ActivityDay[];
  trash: TrashedCourse[];
  games: SavedGame[];
  chess: ChessRecord;
  drills: Record<string, SyncDrillStat>;
  /** Milestone id -> the date it was first earned. */
  milestones: Record<string, string>;
  /** Things deleted for good ("game:<id>") -> when, so the other device does not bring them back. */
  tombstones: Record<string, string>;
  iq: IqRecord;
  ownCards: OwnCard[];
  marks: Mark[];
  tasks: Task[];
  timetable: ClassHour[];
  events: CalendarEvent[];
  subjectNotes: SubjectNote[];
  pages: NotePage[];
  /** Lessons and dates from the school's apps. */
  school: SharedSchool;
  /** The school sign-ins, locked with the learner's code. Never open. */
  schoolLocked: LockedLogins | null;
  /** The newest version whose news was read on any device. */
  newsRead: string;
}

export interface SyncFile {
  kind: 'courseify-sync';
  formatVersion: number;
  /** The saved-data version of the app that wrote it (`USERDATA_SCHEMA_VERSION`). */
  userDataVersion: number;
  updatedAt: string;
  deviceId: string;
  data: SyncData;
}


/** Tombstones older than this are dropped: both devices have long seen them by then. */
const TOMBSTONE_DAYS = 180;

// ---------- reading a sync file ----------

export type ParsedSync = { ok: true; file: SyncFile } | { ok: false; reason: 'format' | 'newer' };

/** Reads a downloaded sync file, running the same checks and migrations as a backup restore. */
export function parseSyncFile(text: string): ParsedSync {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'format' };
  }
  if (!isObject(raw) || raw.kind !== 'courseify-sync' || !isObject(raw.data)) return { ok: false, reason: 'format' };
  if (typeof raw.formatVersion !== 'number') return { ok: false, reason: 'format' };
  if (raw.formatVersion > SYNC_FORMAT_VERSION) return { ok: false, reason: 'newer' };
  const data = raw.data;
  // Older apps' saved shapes are brought up to date by the same migrations a backup restore uses.
  const userDataVersion = typeof raw.userDataVersion === 'number' ? raw.userDataVersion : USERDATA_SCHEMA_VERSION;
  if (userDataVersion > USERDATA_SCHEMA_VERSION) return { ok: false, reason: 'newer' };
  const analysis = analyzeImport(JSON.stringify({ ...data, kind: 'course-app-backup', schemaVersion: userDataVersion }));
  // A real sync file this app cannot read (a course from a newer app, say) must never be replaced
  // by this device's data, or whatever the other device saved is gone: ask for an update instead.
  if (analysis.kind !== 'backup') return { ok: false, reason: 'newer' };
  const b = analysis.backup;
  return {
    ok: true,
    file: {
      kind: 'courseify-sync',
      formatVersion: raw.formatVersion,
      userDataVersion: USERDATA_SCHEMA_VERSION,
      updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : '',
      deviceId: typeof raw.deviceId === 'string' ? raw.deviceId : '',
      data: {
        courses: b.courses,
        progress: b.progress,
        courseMeta: b.courseMeta,
        settings: b.settings,
        mastery: b.mastery ?? [],
        activity: b.activity ?? [],
        trash: b.trash ?? [],
        games: b.games ?? [],
        chess: b.chess ?? { endgames: {} },
        drills: readDrills(data.drills),
        milestones: readStringMap(data.milestones),
        tombstones: readStringMap(data.tombstones),
        iq: readIq(b.iq),
        ownCards: readOwnCards(b.ownCards),
        marks: readMarks(b.marks),
        tasks: readTasks(b.tasks),
        timetable: readTimetable(b.timetable),
        events: readEvents(b.events),
        subjectNotes: readSubjectNotes(b.subjectNotes),
        pages: readPages(b.pages),
        school: readShared(data.school),
        schoolLocked: readLocked(data.schoolLocked),
        newsRead: readVersionText(data.newsRead)
      }
    }
  };
}

/**
 * A restore is a deliberate choice, so it is dated now: otherwise the next sync would see the
 * backup's old dates and put back the settings and deletions it was meant to undo.
 */
export function asRestoredAt(backup: Backup, now: Date): Backup {
  const at = now.toISOString();
  const metaById = new Map(backup.courseMeta.map((m) => [m.courseId, m]));
  return {
    ...backup,
    settings: { ...backup.settings, changedAt: at },
    ...(backup.ownCards ? { ownCards: touchCards(backup.ownCards, now) } : {}),
    ...(backup.marks ? { marks: touchMarks(backup.marks, now) } : {}),
    ...(backup.tasks ? { tasks: touchTasks(backup.tasks, now) } : {}),
    ...(backup.timetable ? { timetable: touch(backup.timetable, now) } : {}),
    ...(backup.events ? { events: touch(backup.events, now) } : {}),
    ...(backup.subjectNotes ? { subjectNotes: touch(backup.subjectNotes, now) } : {}),
    ...(backup.pages ? { pages: touch(backup.pages, now) } : {}),
    courseMeta: [
      ...backup.courseMeta.filter((m) => !backup.courses.some((c) => c.id === m.courseId)),
      ...backup.courses.map((c) => ({ ...(metaById.get(c.id) ?? { courseId: c.id }), updatedAt: at, savedAt: at }))
    ]
  };
}

/** The data part of a backup, for building the sync data from local storage. */
export function syncDataFrom(
  backup: Backup,
  extra: { tombstones?: unknown; school?: unknown; schoolLocked?: unknown; newsRead?: unknown }
): SyncData {
  return {
    courses: backup.courses,
    // Read the same way a downloaded file is read, so equal data compares equal.
    progress: backup.progress.map(normalizeProgress).filter((p): p is CourseProgress => p !== null),
    courseMeta: backup.courseMeta,
    settings: backup.settings,
    mastery: backup.mastery ?? [],
    activity: backup.activity ?? [],
    trash: backup.trash ?? [],
    games: backup.games ?? [],
    chess: backup.chess ?? { endgames: {} },
    drills: backup.drills ?? {},
    milestones: backup.milestones ?? {},
    tombstones: readStringMap(extra.tombstones),
    iq: readIq(backup.iq),
    ownCards: readOwnCards(backup.ownCards),
    marks: readMarks(backup.marks),
    tasks: readTasks(backup.tasks),
    timetable: readTimetable(backup.timetable),
    events: readEvents(backup.events),
    subjectNotes: readSubjectNotes(backup.subjectNotes),
    pages: readPages(backup.pages),
    school: readShared(extra.school),
    schoolLocked: readLocked(extra.schoolLocked),
    newsRead: readVersionText(extra.newsRead)
  };
}

// ---------- merging ----------

/**
 * Merges this device's data (`local`) with the Drive copy (`remote`). On a true tie the local copy
 * wins, so syncing twice in a row changes nothing.
 */
export function mergeSyncData(local: SyncData, remote: SyncData, now: Date = new Date()): SyncData {
  const tombstones = mergeTombstones(local.tombstones, remote.tombstones, now);
  const courseState = mergeCourses(local, remote, now);
  const out: SyncData = {
    ...courseState,
    settings: mergeSettingsRecord(local.settings, remote.settings),
    activity: mergeActivity(local.activity, remote.activity),
    games: mergeGames(local.games, remote.games, tombstones),
    chess: mergeChess(local.chess, remote.chess),
    drills: mergeDrills(local.drills, remote.drills),
    milestones: mergeMilestones(local.milestones, remote.milestones),
    tombstones,
    iq: mergeIq(local.iq, remote.iq),
    ownCards: mergeOwnCards(local.ownCards, remote.ownCards, tombstones),
    marks: mergeMarks(local.marks, remote.marks, tombstones),
    tasks: mergeTasks(local.tasks, remote.tasks, tombstones),
    timetable: mergeTimetable(local.timetable, remote.timetable, tombstones),
    events: mergeEvents(local.events, remote.events, tombstones),
    subjectNotes: mergeSubjectNotes(local.subjectNotes, remote.subjectNotes, tombstones),
    pages: mergePages(local.pages, remote.pages, tombstones),
    school: mergeShared(local.school, remote.school, tombstones),
    schoolLocked: mergeLocked(local.schoolLocked, remote.schoolLocked),
    newsRead: local.newsRead && remote.newsRead ? newerVersion(local.newsRead, remote.newsRead) : local.newsRead || remote.newsRead
  };
  return canonical(out);
}

type Side = 'local' | 'remote';
type CourseState = { kind: 'active' | 'trash'; at: string } | null;

function byId<T>(items: T[], key: (item: T) => string): Map<string, T> {
  return new Map(items.map((item) => [key(item), item]));
}

/** Courses, their progress, mastery and meta, and the trash, decided course by course. */
function mergeCourses(local: SyncData, remote: SyncData, now: Date): Pick<SyncData, 'courses' | 'progress' | 'courseMeta' | 'mastery' | 'trash'> {
  const sides = {
    local: {
      courses: byId(local.courses, (c) => c.id),
      progress: byId(local.progress, (p) => p.courseId),
      meta: byId(local.courseMeta, (m) => m.courseId),
      mastery: byId(local.mastery, (m) => m.courseId),
      trash: byId(local.trash, (t) => t.courseId)
    },
    remote: {
      courses: byId(remote.courses, (c) => c.id),
      progress: byId(remote.progress, (p) => p.courseId),
      meta: byId(remote.courseMeta, (m) => m.courseId),
      mastery: byId(remote.mastery, (m) => m.courseId),
      trash: byId(remote.trash, (t) => t.courseId)
    }
  };
  const ids = new Set<string>([
    ...sides.local.courses.keys(),
    ...sides.local.trash.keys(),
    ...sides.remote.courses.keys(),
    ...sides.remote.trash.keys()
  ]);

  const stateOf = (side: Side, id: string): CourseState => {
    const s = sides[side];
    if (s.courses.has(id)) {
      // A course counts as in use from its last change, answer or study session.
      const at = latest(s.meta.get(id)?.updatedAt, s.meta.get(id)?.savedAt, s.progress.get(id)?.lastOpened, s.mastery.get(id)?.updatedAt);
      return { kind: 'active', at };
    }
    const trashed = s.trash.get(id);
    return trashed ? { kind: 'trash', at: trashed.deletedAt } : null;
  };

  const out = { courses: [] as Course[], progress: [] as CourseProgress[], courseMeta: [] as CourseMeta[], mastery: [] as CourseMastery[], trash: [] as TrashedCourse[] };

  for (const id of ids) {
    const l = stateOf('local', id);
    const r = stateOf('remote', id);
    const winner: Side = pickState(l, r);

    // Each side's copy of the course and its data, wherever it lives (library or trash).
    const part = (side: Side) => {
      const s = sides[side];
      const t = s.trash.get(id);
      return {
        course: s.courses.get(id) ?? t?.course,
        progress: s.progress.get(id) ?? t?.progress,
        mastery: s.mastery.get(id) ?? t?.mastery,
        meta: s.meta.get(id) ?? t?.meta
      };
    };
    const lp = part('local');
    const rp = part('remote');
    const course = pickCourse(lp.course, lp.meta, rp.course, rp.meta);
    if (!course) continue;
    const progress = mergeProgress(lp.progress, rp.progress);
    const mastery = mergeMastery(lp.mastery, rp.mastery);
    const meta = mergeMeta(lp.meta, rp.meta);

    const state = winner === 'local' ? l : r;
    if (state?.kind === 'active') {
      out.courses.push(course);
      if (progress) out.progress.push(progress);
      if (mastery) out.mastery.push(mastery);
      if (meta) out.courseMeta.push(meta);
    } else {
      const base = sides[winner].trash.get(id) as TrashedCourse;
      const item: TrashedCourse = { courseId: id, course, deletedAt: base.deletedAt };
      if (meta) item.meta = meta;
      if (progress) item.progress = progress;
      if (mastery) item.mastery = mastery;
      if (!isExpired(item, now)) out.trash.push(item);
    }
  }
  return out;
}

/** The later event wins: studying after a delete brings the course back, a later delete removes it. */
function pickState(l: CourseState, r: CourseState): Side {
  if (!r) return 'local';
  if (!l) return 'remote';
  if (l.at === r.at) return l.kind === 'active' || r.kind !== 'active' ? 'local' : 'remote';
  return l.at > r.at ? 'local' : 'remote';
}

/** The newer version of a course; for the same version, the copy saved last. */
function pickCourse(l: Course | undefined, lm: CourseMeta | undefined, r: Course | undefined, rm: CourseMeta | undefined): Course | undefined {
  if (!l) return r;
  if (!r) return l;
  const lv = l.version ?? 0;
  const rv = r.version ?? 0;
  if (lv !== rv) return lv > rv ? l : r;
  return (rm?.savedAt ?? '') > (lm?.savedAt ?? '') ? r : l;
}

function mergeMeta(l: CourseMeta | undefined, r: CourseMeta | undefined): CourseMeta | undefined {
  if (!l) return r;
  if (!r) return l;
  const base = (r.updatedAt ?? '') > (l.updatedAt ?? '') ? r : l;
  const savedAt = latest(l.savedAt, r.savedAt);
  return savedAt ? { ...base, savedAt } : base;
}

/** Progress: the newer answer per question, every completed lesson, the newer text per reflection. */
export function mergeProgress(l: CourseProgress | undefined, r: CourseProgress | undefined): CourseProgress | undefined {
  if (!l) return r;
  if (!r) return l;
  // The copy used last decides where things it cannot date are concerned (position, notes).
  const [primary, other] = r.lastOpened > l.lastOpened ? [r, l] : [l, r];
  const out: CourseProgress = {
    courseId: primary.courseId,
    courseVersion: Math.max(primary.courseVersion ?? 0, other.courseVersion ?? 0),
    completedLessons: union(primary.completedLessons, other.completedLessons),
    answers: mergeKeyed(primary.answers, other.answers, (a, b) => newerAnswer(a, b)),
    videoOverrides: { ...other.videoOverrides, ...primary.videoOverrides },
    lastOpened: primary.lastOpened
  };
  const position = primary.position ?? other.position;
  if (position) out.position = position;
  for (const key of ['imageOverrides', 'notes', 'questionNotes'] as const) {
    if (primary[key] || other[key]) out[key] = { ...other[key], ...primary[key] };
  }
  if (primary.bookmarks || other.bookmarks) out.bookmarks = union(primary.bookmarks ?? [], other.bookmarks ?? []);
  // An entry whose last change is known follows the copy that changed it last, removals included.
  if (primary.changed || other.changed) out.changed = mergeKeyed(primary.changed ?? {}, other.changed ?? {}, (a, b) => (b > a ? b : a));
  const lastChanged = (stamp: string) => ((other.changed?.[stamp] ?? '') > (primary.changed?.[stamp] ?? '') ? other : primary);
  for (const stamp of Object.keys(out.changed ?? {})) {
    const cut = stamp.indexOf(':');
    const id = stamp.slice(cut + 1);
    const winner = lastChanged(stamp);
    for (const list of CHANGE_LISTS) {
      if (list !== stamp.slice(0, cut) || !out[list]) continue;
      if (!winner[list]?.includes(id)) out[list] = out[list].filter((x) => x !== id);
      else if (!out[list].includes(id)) out[list] = [...out[list], id];
    }
    for (const map of CHANGE_MAPS) {
      if (map !== stamp.slice(0, cut) || !out[map]) continue;
      const value = winner[map]?.[id];
      if (value === undefined) delete out[map][id];
      else out[map][id] = value;
    }
  }
  // A picture's credit belongs to the copy whose picture won, never to the other copy's picture.
  if (primary.imageCredits || other.imageCredits) {
    const credits: NonNullable<CourseProgress['imageCredits']> = {};
    for (const id of Object.keys(out.imageOverrides ?? {})) {
      const stamp = 'imageOverrides:' + id;
      const from = out.changed?.[stamp] ? lastChanged(stamp) : primary.imageOverrides?.[id] !== undefined ? primary : other;
      const credit = from.imageCredits?.[id];
      if (credit) credits[id] = credit;
    }
    if (Object.keys(credits).length > 0) out.imageCredits = credits;
  }
  if (primary.reflections || other.reflections) {
    out.reflections = mergeKeyed(primary.reflections ?? {}, other.reflections ?? {}, mergeReflection);
  }
  if (primary.reports || other.reports) {
    // A report the newer copy no longer has was cleared there, unless it was made after that.
    const reports = { ...primary.reports };
    for (const [id, report] of Object.entries(other.reports ?? {})) {
      if (!reports[id] && report.at > primary.lastOpened) reports[id] = report;
    }
    out.reports = reports;
  }
  if (primary.videos || other.videos) {
    out.videos = mergeKeyed(primary.videos ?? {}, other.videos ?? {}, (a, b) => {
      const newer = b.at > a.at ? b : a;
      // Played to the end on either device counts, wherever it was left since.
      return a.watched || b.watched ? { ...newer, watched: true } : newer;
    });
  }
  return out;
}

function newerAnswer(a: AnswerRecord, b: AnswerRecord): AnswerRecord {
  return b.at > a.at ? b : a;
}

function mergeReflection(a: Reflection, b: Reflection): Reflection {
  const out: Reflection = { ...a };
  if ((b.dumpAt ?? '') > (a.dumpAt ?? '')) {
    out.dump = b.dump;
    out.dumpAt = b.dumpAt;
    if (b.covered) out.covered = b.covered;
    else delete out.covered;
    if (b.total !== undefined) out.total = b.total;
    else delete out.total;
  }
  if ((b.explainAt ?? '') > (a.explainAt ?? '')) {
    out.explain = b.explain;
    out.explainAt = b.explainAt;
  }
  return out;
}

/** Mastery: the newer record per skill and per review card, and both mistake logs. */
export function mergeMastery(l: CourseMastery | undefined, r: CourseMastery | undefined): CourseMastery | undefined {
  if (!l) return r;
  if (!r) return l;
  const [primary, other] = r.updatedAt > l.updatedAt ? [r, l] : [l, r];
  const out: CourseMastery = {
    courseId: primary.courseId,
    skills: mergeKeyed(primary.skills, other.skills, (a: SkillMastery, b: SkillMastery) => (b.updatedAt > a.updatedAt ? b : a)),
    mistakes: mergeMistakes(primary.mistakes, other.mistakes),
    updatedAt: primary.updatedAt
  };
  if (primary.reviews || other.reviews) out.reviews = mergeReviews(primary, other);
  if (primary.cards || other.cards) out.cards = mergeKeyed(primary.cards ?? {}, other.cards ?? {}, newerCard);
  return out;
}

/** A missed question waits for review until it is answered right, which deletes its entry. So an
 *  entry only the other device has comes back only when that miss is newer than this device's last
 *  answer to the question; otherwise it was already cleared here. */
function mergeReviews(primary: CourseMastery, other: CourseMastery): Record<string, QuestionReview> {
  const out: Record<string, QuestionReview> = { ...(primary.reviews ?? {}) };
  for (const [id, entry] of Object.entries(other.reviews ?? {})) {
    if (out[id]) continue;
    const answered = primary.cards?.[id]?.lastReview;
    const missedAt = new Date(entry.nextAt).getTime() - reviewInterval(entry.misses) * 86_400_000;
    if (answered && new Date(answered).getTime() > missedAt) continue;
    out[id] = entry;
  }
  return out;
}

function newerCard(a: ReviewCard, b: ReviewCard): ReviewCard {
  const at = a.lastReview ?? '';
  const bt = b.lastReview ?? '';
  if (bt !== at) return bt > at ? b : a;
  return b.reps > a.reps ? b : a;
}

function mergeMistakes(a: MistakeLogEntry[], b: MistakeLogEntry[]): MistakeLogEntry[] {
  const seen = new Map<string, MistakeLogEntry>();
  for (const entry of [...a, ...b]) {
    const key = `${entry.questionId}|${entry.at}|${entry.correct}`;
    if (!seen.has(key)) seen.set(key, entry);
  }
  return [...seen.values()].sort((x, y) => (x.at < y.at ? -1 : x.at > y.at ? 1 : 0)).slice(-MASTERY.mistakeLogLimit);
}

/** The newer settings win, but each device keeps its own text size and backup reminders. */
function mergeSettingsRecord(l: Settings, r: Settings): Settings {
  if ((r.changedAt ?? '') <= (l.changedAt ?? '')) return l;
  const out = { ...r } as Record<string, unknown>;
  const own = l as unknown as Record<string, unknown>;
  for (const key of DEVICE_SETTINGS) {
    if (own[key] === undefined) delete out[key];
    else out[key] = own[key];
  }
  return out as unknown as Settings;
}

/** Per day, the larger count of each kind (the same day studied on both devices is not doubled). */
function mergeActivity(l: ActivityDay[], r: ActivityDay[]): ActivityDay[] {
  const days = byId(l, (d) => d.day);
  for (const day of r) {
    const mine = days.get(day.day);
    if (!mine) {
      days.set(day.day, day);
      continue;
    }
    const runs = readSpells([...(day.runs ?? []), ...(mine.runs ?? [])]);
    // Older versions kept only the day's sum.
    const focus = Math.max(mine.focus ?? 0, day.focus ?? 0, runs.reduce((n, r) => n + r.minutes, 0));
    days.set(day.day, {
      day: day.day,
      correct: Math.max(mine.correct, day.correct),
      lessons: Math.max(mine.lessons, day.lessons),
      xp: Math.max(mine.xp, day.xp),
      ...(focus > 0 ? { focus } : {}),
      ...(runs.length > 0 ? { runs } : {})
    });
  }
  return [...days.values()];
}

function mergeGames(l: SavedGame[], r: SavedGame[], tombstones: Record<string, string>): SavedGame[] {
  const games = byId(l, (g) => g.id);
  for (const game of r) {
    const mine = games.get(game.id);
    if (!mine) games.set(game.id, game);
    else {
      const diff = gameScore(game) - gameScore(mine);
      // Equally far along: the one reviewed more deeply wins.
      if (diff > 0 || (diff === 0 && reviewDepth(game) > reviewDepth(mine))) games.set(game.id, game);
    }
  }
  return [...games.values()].filter((g) => !tombstones[`game:${g.id}`]);
}

/** A finished game beats an unfinished one, then the longer game, then the more reviewed one. */
function gameScore(g: SavedGame): number {
  const reviewed = (g.evals ?? []).filter((e) => e !== null && e !== undefined).length;
  return (g.result ? 1_000_000 : 0) + g.moves.length * 1000 + reviewed;
}

/** The sum of the search depths of a game's verdicts (older ones, without a depth, count as 14). */
function reviewDepth(g: SavedGame): number {
  return (g.evals ?? []).reduce((sum, e) => sum + (e ? (e.over ? 0 : (e.depth ?? 14)) : 0), 0);
}

function mergeChess(l: ChessRecord, r: ChessRecord): ChessRecord {
  const endgames = { ...l.endgames };
  for (const [id, b] of Object.entries(r.endgames)) {
    const a = endgames[id];
    if (!a) {
      endgames[id] = b;
      continue;
    }
    const best = [a.bestMoves, b.bestMoves].filter((n): n is number => typeof n === 'number');
    const merged: ChessRecord['endgames'][string] = { done: a.done || b.done, at: latest(a.at, b.at) };
    if (best.length > 0) merged.bestMoves = Math.min(...best);
    endgames[id] = merged;
  }
  // The bot rating comes from the device that played more rated games; the best ever is kept.
  const rl = l.rating;
  const rr = r.rating;
  const pick = !rl ? rr : !rr ? rl : rr.games > rl.games ? rr : rl;
  const out: ChessRecord = { endgames };
  if (pick) out.rating = { ...pick, peak: Math.max(rl?.peak ?? 0, rr?.peak ?? 0, pick.value) };
  // Each speed's rating on its own.
  const ratings: NonNullable<ChessRecord['ratings']> = {};
  for (const pool of RATING_POOLS) {
    const m = mergePool(l.ratings?.[pool], r.ratings?.[pool]);
    if (m) ratings[pool] = m;
  }
  if (Object.keys(ratings).length > 0) out.ratings = ratings;
  const puzzles = mergePuzzles(l.puzzles, r.puzzles);
  if (puzzles) out.puzzles = puzzles;
  const achievements = mergeAchievements(l.achievements, r.achievements);
  if (achievements) out.achievements = achievements;
  const arcade = mergeArcade(l.arcade, r.arcade);
  if (arcade) out.arcade = arcade;
  const leaderboard = mergeAccount(l.leaderboard, r.leaderboard);
  if (leaderboard) out.leaderboard = leaderboard;
  return out;
}

function mergeTombstones(l: Record<string, string>, r: Record<string, string>, now: Date): Record<string, string> {
  const cutoff = new Date(now.getTime() - TOMBSTONE_DAYS * 86_400_000).toISOString();
  const all = mergeKeyed(l, r, (a, b) => (b > a ? b : a));
  return Object.fromEntries(Object.entries(all).filter(([, at]) => at >= cutoff));
}

// ---------- helpers ----------

function union(a: string[], b: string[]): string[] {
  return [...new Set([...(a ?? []), ...(b ?? [])])];
}

function latest(...values: (string | undefined)[]): string {
  return values.reduce<string>((best, v) => (v && v > best ? v : best), '');
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

/** Lists sorted by their ids, so two copies with the same content compare equal. */
export function canonical(data: SyncData): SyncData {
  const by = <T>(key: (item: T) => string) => (a: T, b: T) => (key(a) < key(b) ? -1 : key(a) > key(b) ? 1 : 0);
  return {
    ...data,
    courses: [...data.courses].sort(by((c) => c.id)),
    progress: [...data.progress].sort(by((p) => p.courseId)),
    courseMeta: [...data.courseMeta].sort(by((m) => m.courseId)),
    mastery: [...data.mastery].sort(by((m) => m.courseId)),
    activity: [...data.activity].sort(by((d) => d.day)),
    trash: [...data.trash].sort(by((t) => t.courseId)),
    games: [...data.games].sort(by((g) => g.id))
  };
}

/** JSON with object keys sorted, for comparing two copies of the data. */
export function stableJson(value: unknown): string {
  return JSON.stringify(value, (_key, v: unknown) => {
    if (!isObject(v)) return v;
    return Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]]));
  });
}

/** True when the two copies hold the same data. */
export function sameData(a: SyncData, b: SyncData): boolean {
  return stableJson(canonical(a)) === stableJson(canonical(b));
}
