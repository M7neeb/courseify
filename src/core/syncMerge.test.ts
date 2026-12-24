import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeProgress, stampChanges } from './progress.ts';
import { defaultSettings } from './settings.ts';
import { USERDATA_SCHEMA_VERSION } from './types.ts';
import { analyzeImport } from './import.ts';
import { asRestoredAt, mergeMastery, mergeProgress, mergeSyncData, parseSyncFile, sameData, syncDataFrom, SYNC_FORMAT_VERSION, type SyncData } from './syncMerge.ts';
import type { Course, CourseMastery, CourseProgress, SavedGame } from './types.ts';

const NOW = new Date('2026-10-23T12:00:00.000Z');

function course(id: string, version = 1, title = id): Course {
  return {
    schemaVersion: 2,
    id,
    title,
    version,
    modules: [{ id: 'm1', title: 'M1', lessons: [{ id: 'l1', title: 'L1', blocks: [{ id: 'b1', type: 'text', markdown: 'Hi' }] }, { id: 'l2', title: 'L2', blocks: [{ id: 'b2', type: 'text', markdown: 'Ho' }] }] }]
  } as Course;
}

function progress(courseId: string, lastOpened: string, patch: Partial<CourseProgress> = {}): CourseProgress {
  return { courseId, courseVersion: 1, completedLessons: [], answers: {}, videoOverrides: {}, lastOpened, ...patch };
}

function empty(): SyncData {
  return {
    courses: [],
    progress: [],
    courseMeta: [],
    settings: defaultSettings(),
    mastery: [],
    activity: [],
    trash: [],
    games: [],
    chess: { endgames: {} },
    drills: {},
    milestones: {},
    tombstones: {},
    iq: { attempts: [], seen: [] },
    ownCards: [],
    marks: [],
    tasks: [],
    timetable: [],
    events: [],
    subjectNotes: [],
    pages: [],
    school: {},
    schoolLocked: null,
    newsRead: ''
  };
}

function data(patch: Partial<SyncData>): SyncData {
  return { ...empty(), ...patch };
}

test('a course added on one device shows up on the other', () => {
  const pc = data({ courses: [course('a')] });
  const phone = data({ courses: [course('b')] });
  const merged = mergeSyncData(phone, pc, NOW);
  assert.deepEqual(merged.courses.map((c) => c.id), ['a', 'b']);
});

test('progress: answers keep the newer one per question, completed lessons are combined', () => {
  const pc = data({
    courses: [course('a')],
    progress: [
      progress('a', '2026-10-20T10:00:00.000Z', {
        completedLessons: ['l1'],
        answers: {
          q1: { given: 'x', correct: false, at: '2026-10-20T10:00:00.000Z', attempts: 1 },
          q2: { given: 'y', correct: true, at: '2026-10-20T10:00:00.000Z', attempts: 1 }
        }
      })
    ]
  });
  const phone = data({
    courses: [course('a')],
    progress: [
      progress('a', '2026-10-21T10:00:00.000Z', {
        completedLessons: ['l2'],
        answers: { q1: { given: 'z', correct: true, at: '2026-10-21T10:00:00.000Z', attempts: 2 } }
      })
    ]
  });
  const merged = mergeSyncData(pc, phone, NOW);
  const p = merged.progress[0] as CourseProgress;
  assert.deepEqual([...p.completedLessons].sort(), ['l1', 'l2']);
  assert.equal(p.answers.q1?.given, 'z');
  assert.equal(p.answers.q2?.given, 'y');
  assert.equal(p.lastOpened, '2026-10-21T10:00:00.000Z');
});

test('progress: a cleared report stays cleared, a new one from the other device comes over', () => {
  const older = progress('a', '2026-10-20T10:00:00.000Z', {
    reports: {
      q1: { reason: 'wrong', at: '2026-10-19T10:00:00.000Z' },
      q3: { reason: 'typo', at: '2026-10-22T09:00:00.000Z' }
    }
  });
  // The newer copy cleared q1 on 2026-10-21; q3 was reported later on the other device.
  const newer = progress('a', '2026-10-21T10:00:00.000Z', { reports: {} });
  const merged = mergeSyncData(data({ courses: [course('a')], progress: [newer] }), data({ courses: [course('a')], progress: [older] }), NOW);
  assert.deepEqual(Object.keys(merged.progress[0]?.reports ?? {}), ['q3']);
});

test('video spots: the newer place wins, and a clip watched on either device stays watched', () => {
  const phone = progress('a', '2026-10-20T10:00:00.000Z', {
    videos: {
      v1: { time: 300, watched: true, at: '2026-10-20T09:00:00.000Z' },
      v2: { time: 40, at: '2026-10-20T09:30:00.000Z' }
    }
  });
  const laptop = progress('a', '2026-10-21T10:00:00.000Z', {
    videos: {
      v1: { time: 12, at: '2026-10-21T09:00:00.000Z' },
      v3: { time: 5, at: '2026-10-21T09:10:00.000Z' }
    }
  });
  const merged = mergeSyncData(data({ courses: [course('a')], progress: [phone] }), data({ courses: [course('a')], progress: [laptop] }), NOW);
  assert.deepEqual(merged.progress[0]?.videos, {
    v1: { time: 12, watched: true, at: '2026-10-21T09:00:00.000Z' },
    v2: { time: 40, at: '2026-10-20T09:30:00.000Z' },
    v3: { time: 5, at: '2026-10-21T09:10:00.000Z' }
  });
});

test('reflections: the newer brain dump and the newer explanation are kept separately', () => {
  const a = progress('a', '2026-10-20T10:00:00.000Z', { reflections: { l1: { dump: 'old', dumpAt: '2026-10-01', explain: 'new', explainAt: '2026-10-05' } } });
  const b = progress('a', '2026-10-21T10:00:00.000Z', { reflections: { l1: { dump: 'new', dumpAt: '2026-10-04', explain: 'old', explainAt: '2026-10-02' } } });
  const merged = mergeSyncData(data({ courses: [course('a')], progress: [a] }), data({ courses: [course('a')], progress: [b] }), NOW);
  const r = merged.progress[0]?.reflections?.l1;
  assert.equal(r?.dump, 'new');
  assert.equal(r?.explain, 'new');
});

test('mastery: the newer record per skill and per card, both mistake logs', () => {
  const pc: CourseMastery = {
    courseId: 'a',
    skills: {
      l1: { skillId: 'l1', points: 80, firstTry: {}, updatedAt: '2026-10-21T00:00:00.000Z' },
      l2: { skillId: 'l2', points: 10, firstTry: {}, updatedAt: '2026-10-10T00:00:00.000Z' }
    },
    mistakes: [{ questionId: 'q1', skillId: 'l1', moduleId: 'm1', given: 'x', correct: false, at: '2026-10-21T00:00:00.000Z' }],
    cards: { q1: { questionId: 'q1', skillId: 'l1', due: '2026-10-25', stability: 3, difficulty: 5, scheduledDays: 3, reps: 2, lapses: 0, state: 2, lastReview: '2026-10-21' } },
    updatedAt: '2026-10-21T00:00:00.000Z'
  };
  const phone: CourseMastery = {
    courseId: 'a',
    skills: { l2: { skillId: 'l2', points: 50, firstTry: {}, updatedAt: '2026-10-22T00:00:00.000Z' } },
    mistakes: [{ questionId: 'q2', skillId: 'l2', moduleId: 'm1', given: 'y', correct: false, at: '2026-10-22T00:00:00.000Z' }],
    cards: { q1: { questionId: 'q1', skillId: 'l1', due: '2026-10-23', stability: 1, difficulty: 6, scheduledDays: 1, reps: 1, lapses: 0, state: 1, lastReview: '2026-10-19' } },
    updatedAt: '2026-10-22T00:00:00.000Z'
  };
  const merged = mergeSyncData(data({ courses: [course('a')], mastery: [pc] }), data({ courses: [course('a')], mastery: [phone] }), NOW);
  const m = merged.mastery[0] as CourseMastery;
  assert.equal(m.skills.l1?.points, 80);
  assert.equal(m.skills.l2?.points, 50);
  assert.deepEqual(m.mistakes.map((e) => e.questionId), ['q1', 'q2']);
  assert.equal(m.cards?.q1?.reps, 2);
});

test('a newer course version wins, and for the same version the copy saved last', () => {
  const merged = mergeSyncData(data({ courses: [course('a', 1, 'old')] }), data({ courses: [course('a', 2, 'new')] }), NOW);
  assert.equal(merged.courses[0]?.title, 'new');
  const sameVersion = mergeSyncData(
    data({ courses: [course('a', 1, 'pc')], courseMeta: [{ courseId: 'a', savedAt: '2026-10-20T00:00:00.000Z' }] }),
    data({ courses: [course('a', 1, 'phone')], courseMeta: [{ courseId: 'a', savedAt: '2026-10-22T00:00:00.000Z' }] }),
    NOW
  );
  assert.equal(sameVersion.courses[0]?.title, 'phone');
});

test('deleting a course on one device removes it on the other, with its progress kept in the trash', () => {
  const phone = data({ courses: [course('a')], progress: [progress('a', '2026-10-20T10:00:00.000Z', { completedLessons: ['l1'] })] });
  const pc = data({ trash: [{ courseId: 'a', course: course('a'), deletedAt: '2026-10-22T10:00:00.000Z' }] });
  const merged = mergeSyncData(phone, pc, NOW);
  assert.equal(merged.courses.length, 0);
  assert.equal(merged.progress.length, 0);
  assert.equal(merged.trash.length, 1);
  assert.deepEqual(merged.trash[0]?.progress?.completedLessons, ['l1']);
});

test('studying a course after it was deleted on the other device brings it back', () => {
  const phone = data({ courses: [course('a')], progress: [progress('a', '2026-10-23T10:00:00.000Z')] });
  const pc = data({ trash: [{ courseId: 'a', course: course('a'), deletedAt: '2026-10-22T10:00:00.000Z' }] });
  const merged = mergeSyncData(pc, phone, NOW);
  assert.deepEqual(merged.courses.map((c) => c.id), ['a']);
  assert.equal(merged.trash.length, 0);
});

test('a restored course beats the older delete still in the other copy', () => {
  const pc = data({ courses: [course('a')], courseMeta: [{ courseId: 'a', updatedAt: '2026-10-23T08:00:00.000Z' }] });
  const phone = data({ trash: [{ courseId: 'a', course: course('a'), deletedAt: '2026-10-22T10:00:00.000Z' }] });
  assert.equal(mergeSyncData(phone, pc, NOW).courses.length, 1);
});

test('trash items past the grace period are dropped', () => {
  const merged = mergeSyncData(data({ trash: [{ courseId: 'a', course: course('a'), deletedAt: '2026-01-01T00:00:00.000Z' }] }), empty(), NOW);
  assert.equal(merged.trash.length, 0);
});

test('activity keeps the larger count per day instead of adding them up', () => {
  const merged = mergeSyncData(
    data({ activity: [{ day: '2026-10-22', correct: 5, lessons: 1, xp: 55 }] }),
    data({ activity: [{ day: '2026-10-22', correct: 3, lessons: 2, xp: 40 }, { day: '2026-10-21', correct: 1, lessons: 0, xp: 10 }] }),
    NOW
  );
  assert.deepEqual(merged.activity, [
    { day: '2026-10-21', correct: 1, lessons: 0, xp: 10 },
    { day: '2026-10-22', correct: 5, lessons: 2, xp: 55 }
  ]);
});

test('settings: the newer change wins, but each device keeps its own text size', () => {
  const pc = data({ settings: { ...defaultSettings(), fontSize: 18, theme: 'dark', changedAt: '2026-10-22T00:00:00.000Z' } });
  const phone = data({ settings: { ...defaultSettings(), fontSize: 15, theme: 'light', changedAt: '2026-10-20T00:00:00.000Z' } });
  const onPhone = mergeSyncData(phone, pc, NOW);
  assert.equal(onPhone.settings.theme, 'dark');
  assert.equal(onPhone.settings.fontSize, 15);
});

function game(id: string, moves: string[], patch: Partial<SavedGame> = {}): SavedGame {
  return { id, botId: 'bot', color: 'w', startFen: 'start', moves, startedAt: '2026-10-20T00:00:00.000Z', ...patch };
}

test('chess: games from both sides, the finished copy wins, a game deleted for good stays deleted', () => {
  const pc = data({ games: [game('g1', ['e2e4']), game('g2', ['d2d4'])], tombstones: { 'game:g2': '2026-10-22T00:00:00.000Z' } });
  const phone = data({ games: [game('g1', ['e2e4', 'e7e5'], { result: 'won' }), game('g2', ['d2d4']), game('g3', [])] });
  const merged = mergeSyncData(pc, phone, NOW);
  assert.deepEqual(merged.games.map((g) => g.id), ['g1', 'g3']);
  assert.equal(merged.games[0]?.result, 'won');
});

test('chess: of two equally finished reviews of a game, the deeper one is kept, whichever side it is on', () => {
  const shallow = game('g1', ['e2e4'], { result: 'won', evals: [{ cp: 20 }, { cp: 25 }] });
  const deep = game('g1', ['e2e4'], { result: 'won', evals: [{ cp: 30, depth: 18 }, { cp: 28, depth: 18 }] });
  for (const [a, b] of [[shallow, deep], [deep, shallow]] as const) {
    const merged = mergeSyncData(data({ games: [a] }), data({ games: [b] }), NOW);
    assert.equal(merged.games[0]?.evals?.[0]?.depth, 18);
  }
});

test('chess endgames and drills keep the best of both', () => {
  const merged = mergeSyncData(
    data({ chess: { endgames: { kq: { done: true, bestMoves: 12, at: '2026-10-20' } } }, drills: { bin: { solved: 10, best: 3, level: 2 } } }),
    data({ chess: { endgames: { kq: { done: true, bestMoves: 9, at: '2026-10-21' }, kr: { done: false, at: '2026-10-19' } } }, drills: { bin: { solved: 4, best: 7 }, hex: { solved: 1, best: 1 } } }),
    NOW
  );
  assert.deepEqual(merged.chess.endgames.kq, { done: true, bestMoves: 9, at: '2026-10-21' });
  assert.ok(merged.chess.endgames.kr);
  assert.deepEqual(merged.drills.bin, { solved: 10, best: 7, level: 2 });
  assert.ok(merged.drills.hex);
});

test('puzzle progress from two devices is joined, not overwritten', () => {
  const merged = mergeSyncData(
    data({ chess: { endgames: {}, puzzles: { solved: 5, failed: 1, seen: { a: { ok: true, at: '2026-12-08' } }, rush: { three: { best: 18, at: '2026-12-08', runs: 3 } }, daily: { '2026-12-08': 'solved' } } } }),
    data({ chess: { endgames: {}, puzzles: { solved: 2, failed: 0, seen: { b: { ok: false, at: '2026-12-09' } }, rush: { three: { best: 11, at: '2026-12-09', runs: 1 } }, daily: { '2026-12-09': 'solved' } } } }),
    NOW
  );
  const p = merged.chess.puzzles;
  assert.equal(p?.solved, 5);
  assert.equal(p?.rush.three?.best, 18);
  assert.deepEqual(Object.keys(p?.seen ?? {}).sort(), ['a', 'b']);
  assert.deepEqual(Object.keys(p?.daily ?? {}).sort(), ['2026-12-08', '2026-12-09']);
});

test('achievements from two devices keep the earliest date of each', () => {
  const merged = mergeSyncData(
    data({ chess: { endgames: {}, achievements: { 'first-win': '2026-12-05' } } }),
    data({ chess: { endgames: {}, achievements: { 'first-win': '2026-12-02', 'beat-500': '2026-12-03' } } }),
    NOW
  );
  assert.deepEqual(merged.chess.achievements, { 'first-win': '2026-12-02', 'beat-500': '2026-12-03' });
});

test('game records from two devices keep the best of each', () => {
  const arc = (easy: number, best: number) => ({ mines: { best: { easy }, cleared: { easy: 1 }, played: 1 }, sudoku: { best: {}, solved: {}, daily: {} }, g2048: { best, bestTile: 256, games: 1 } });
  const merged = mergeSyncData(data({ chess: { endgames: {}, arcade: arc(40000, 3000) } }), data({ chess: { endgames: {}, arcade: arc(35000, 1000) } }), NOW);
  assert.equal(merged.chess.arcade?.mines.best.easy, 35000);
  assert.equal(merged.chess.arcade?.g2048.best, 3000);
});

test('a pass and play game keeps both names through a sync', () => {
  const g = { id: 'f1', botId: 'friend', color: 'w' as const, startFen: 'x', moves: ['e2e4'], startedAt: '2026-12-09T10:00:00Z', players: { w: 'Ann', b: 'Ben' } };
  const merged = mergeSyncData(data({ games: [g] }), data({}), NOW);
  assert.deepEqual(merged.games[0]?.players, { w: 'Ann', b: 'Ben' });
});

test('milestones keep the earliest date they were earned', () => {
  const merged = mergeSyncData(data({ milestones: { m1: '2026-10-05' } }), data({ milestones: { m1: '2026-10-01', m2: '2026-10-03' } }), NOW);
  assert.deepEqual(merged.milestones, { m1: '2026-10-01', m2: '2026-10-03' });
});

test('merging is stable: syncing again changes nothing', () => {
  const pc = data({
    courses: [course('a'), course('b')],
    progress: [progress('a', '2026-10-20T10:00:00.000Z', { completedLessons: ['l1'] })],
    activity: [{ day: '2026-10-22', correct: 5, lessons: 1, xp: 55 }]
  });
  const phone = data({ courses: [course('a')], progress: [progress('a', '2026-10-21T10:00:00.000Z', { completedLessons: ['l2'] })] });
  const once = mergeSyncData(pc, phone, NOW);
  assert.ok(sameData(mergeSyncData(once, once, NOW), once));
  assert.ok(sameData(mergeSyncData(once, phone, NOW), once));
  assert.ok(sameData(mergeSyncData(phone, once, NOW), once));
});

test('parseSyncFile reads a file written by this app and refuses one from a newer app', () => {
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, updatedAt: 'x', deviceId: 'd', data: data({ courses: [course('a')] }) };
  const parsed = parseSyncFile(JSON.stringify(file));
  assert.ok(parsed.ok);
  if (parsed.ok) assert.equal(parsed.file.data.courses[0]?.id, 'a');
  const newer = parseSyncFile(JSON.stringify({ ...file, formatVersion: SYNC_FORMAT_VERSION + 1 }));
  assert.deepEqual(newer, { ok: false, reason: 'newer' });
  assert.deepEqual(parseSyncFile('not json'), { ok: false, reason: 'format' });
  // Saved by an app whose stored data is newer, or holding a course this app cannot read: never
  // treated as junk, because junk gets replaced and the other device's data would be lost.
  assert.deepEqual(parseSyncFile(JSON.stringify({ ...file, userDataVersion: USERDATA_SCHEMA_VERSION + 1 })), { ok: false, reason: 'newer' });
  const unreadable = { ...file, data: { ...file.data, courses: [{ id: 'x', title: 'X', schemaVersion: 2, modules: 'not a list' }] } };
  assert.deepEqual(parseSyncFile(JSON.stringify(unreadable)), { ok: false, reason: 'newer' });
});

test('reading back an uploaded file gives the same data, so two devices never keep re-uploading', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const { validateCourse } = await import('./validate.ts');
  const dir = new URL('../../courses/', import.meta.url);
  const courses = readdirSync(dir)
    .filter((f) => f.endsWith('.json'))
    .map((f) => validateCourse(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))).course as Course);
  const local = syncDataFrom({ kind: 'course-app-backup', schemaVersion: 3, exportedAt: 'x', ...data({
    courses,
    progress: [progress(courses[0]!.id, '2026-10-20T10:00:00.000Z', { completedLessons: ['x'], bookmarks: ['y'], reflections: { x: { dump: 'd', dumpAt: '2026-10-20' } } })],
    courseMeta: [{ courseId: courses[0]!.id, savedAt: '2026-10-20T10:00:00.000Z', updatedAt: '2026-10-20T10:00:00.000Z', tags: ['a'] }],
    settings: { ...defaultSettings(), changedAt: '2026-10-20T10:00:00.000Z', theme: 'dark' },
    activity: [{ day: '2026-10-22', correct: 5, lessons: 1, xp: 55 }],
    games: [game('g1', ['e2e4'], { result: 'won', reason: 'mate', finishedAt: '2026-10-21' })],
    drills: { bin: { solved: 3, best: 2, level: 1 } },
    milestones: { m1: '2026-10-01' },
  }) }, { tombstones: { 'game:g9': '2026-10-20T00:00:00.000Z' } });
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: 3, updatedAt: 'x', deviceId: 'd', data: local };
  const parsed = parseSyncFile(JSON.stringify(file));
  assert.ok(parsed.ok);
  if (parsed.ok) assert.ok(sameData(parsed.file.data, local));
});

test('a merged copy also reads back unchanged', () => {
  const a = syncDataFrom({ kind: 'course-app-backup', schemaVersion: 3, exportedAt: 'x', ...data({ courses: [course('a')], progress: [progress('a', '2026-10-20T10:00:00.000Z', { completedLessons: ['l1'], notes: { l1: 'n' } })] }) }, {});
  const b = syncDataFrom({ kind: 'course-app-backup', schemaVersion: 3, exportedAt: 'x', ...data({ courses: [course('a'), course('b')], progress: [progress('a', '2026-10-21T10:00:00.000Z', { bookmarks: ['l2'], reports: { q: { reason: 'typo', at: '2026-10-21T09:00:00.000Z' } } })] }) }, {});
  const merged = mergeSyncData(a, b, NOW);
  const parsed = parseSyncFile(JSON.stringify({ kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: 3, data: merged }));
  assert.ok(parsed.ok && sameData(parsed.file.data, merged));
});

test('chess: the bot rating comes from the device with more rated games, keeping the best ever', () => {
  const pc = data({ chess: { endgames: {}, rating: { value: 950, games: 12, peak: 1010 } } });
  const phone = data({ chess: { endgames: {}, rating: { value: 880, games: 5, peak: 1050 } } });
  const merged = mergeSyncData(pc, phone).chess.rating;
  assert.deepEqual(merged, { value: 950, games: 12, peak: 1050 });
  assert.deepEqual(mergeSyncData(data({}), phone).chess.rating, phone.chess.rating);
  assert.equal(mergeSyncData(data({}), data({})).chess.rating, undefined);
});

test('chess: each speed rating merges on its own, from the device with more games in it', () => {
  const pool = (value: number, games: number, peak = value) => ({ value, rd: 80, games, peak, won: 0, lost: 0, drawn: 0, at: '2026-12-01T00:00:00Z', history: [] });
  const pc = data({ chess: { endgames: {}, ratings: { blitz: pool(1100, 20), rapid: pool(900, 2, 1200) } } });
  const phone = data({ chess: { endgames: {}, ratings: { blitz: pool(1000, 5, 1300), bullet: pool(700, 3) } } });
  const r = mergeSyncData(pc, phone).chess.ratings;
  assert.equal(r?.blitz?.value, 1100);
  assert.equal(r?.blitz?.peak, 1300);
  assert.equal(r?.rapid?.peak, 1200);
  assert.equal(r?.bullet?.value, 700);
  assert.equal(r?.untimed, undefined);
  assert.equal(mergeSyncData(data({}), data({})).chess.ratings, undefined);
});

test('mastery: a review already cleared here does not come back from the other device', () => {
  const base = { courseId: 'c', skills: {}, mistakes: [] };
  // The other device missed q1 on 1 Oct (next try 2 Oct); this device answered it right on 5 Oct.
  const here = { ...base, updatedAt: '2026-10-05T10:00:00.000Z', reviews: {}, cards: { q1: { lastReview: '2026-10-05T10:00:00.000Z' } } } as unknown as CourseMastery;
  const there = {
    ...base,
    updatedAt: '2026-10-01T10:00:00.000Z',
    reviews: {
      q1: { questionId: 'q1', misses: 1, nextAt: '2026-10-02T10:00:00.000Z' },
      q2: { questionId: 'q2', misses: 1, nextAt: '2026-10-02T10:00:00.000Z' }
    }
  } as unknown as CourseMastery;
  const merged = mergeMastery(here, there);
  assert.equal(merged?.reviews?.q1, undefined);
  assert.ok(merged?.reviews?.q2);
});

test('a backup restored on this device is not undone by the next sync', () => {
  const backup = {
    kind: 'course-app-backup' as const,
    schemaVersion: 2,
    exportedAt: '2026-10-01T09:00:00.000Z',
    courses: [course('a')],
    progress: [],
    courseMeta: [{ courseId: 'a', updatedAt: '2026-10-01T09:00:00.000Z' }],
    settings: { ...defaultSettings(), uiLanguage: 'de' as const, changedAt: '2026-10-01T09:00:00.000Z' }
  };
  // Since the backup was made, the other device deleted the course and changed its settings.
  const remote = data({
    trash: [{ courseId: 'a', course: course('a'), deletedAt: '2026-10-10T09:00:00.000Z' }],
    settings: { ...defaultSettings(), uiLanguage: 'en', changedAt: '2026-10-10T09:00:00.000Z' }
  });
  const restored = syncDataFrom(asRestoredAt(backup, NOW), {});
  const merged = mergeSyncData(restored, remote, NOW);
  assert.deepEqual(merged.courses.map((c) => c.id), ['a']);
  assert.equal(merged.trash.length, 0);
  assert.equal(merged.settings.uiLanguage, 'de');
  // Without the new dates the old backup loses both.
  const stale = mergeSyncData(syncDataFrom(backup, {}), remote, NOW);
  assert.equal(stale.courses.length, 0);
  assert.equal(stale.settings.uiLanguage, 'en');
});

test('the newer leaderboard choice wins in a sync, so the PC and the phone are the same player', () => {
  const joined = { choice: 'joined' as const, at: '2026-12-14T10:00:00Z', id: 'abc123def456', key: 'k'.repeat(43), name: 'Muneeb', tag: '4821' };
  const declined = { choice: 'declined' as const, at: '2026-12-13T10:00:00Z' };
  const merged = mergeSyncData(data({ chess: { endgames: {}, leaderboard: declined } }), data({ chess: { endgames: {}, leaderboard: joined } }), NOW);
  assert.deepEqual(merged.chess.leaderboard, joined);
});

test('a picture credit travels with its picture and reads back unchanged', () => {
  const credit = { source: 'https://commons.wikimedia.org/wiki/File:Ohm.svg', licence: 'CC BY-SA 4.0', licenceUrl: 'https://creativecommons.org/licenses/by-sa/4.0', author: 'Ada' };
  // The PC picked a Commons picture for b1; the phone, used later, pasted its own link for b1 and picked one for b2.
  const pc = data({ courses: [course('a')], progress: [progress('a', '2026-10-20T10:00:00.000Z', { imageOverrides: { b1: 'https://upload.wikimedia.org/a.png' }, imageCredits: { b1: credit } })] });
  const phone = data({ courses: [course('a')], progress: [progress('a', '2026-10-21T10:00:00.000Z', { imageOverrides: { b1: 'https://example.org/own.png', b2: 'https://upload.wikimedia.org/b.png' }, imageCredits: { b2: credit } })] });
  const merged = mergeSyncData(pc, phone, NOW);
  const p = merged.progress.find((x) => x.courseId === 'a')!;
  assert.equal(p.imageOverrides?.b1, 'https://example.org/own.png');
  // The pasted link won, so the other picture's credit must not be shown under it.
  assert.equal(p.imageCredits?.b1, undefined);
  assert.deepEqual(p.imageCredits?.b2, credit);
  const parsed = parseSyncFile(JSON.stringify({ kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: 3, data: merged }));
  assert.ok(parsed.ok && sameData(parsed.file.data, merged));
});

test('IQ attempts from two devices are joined and a second sync changes nothing', () => {
  const finished = (id: string, finishedAt: string) => ({
    id,
    startedAt: finishedAt,
    finishedAt,
    lang: 'en' as const,
    age: '25-39' as const,
    form: { parts: { reasoning: { practice: 'grid-p', items: [] }, numbers: { practice: 'ser-p', items: [] }, spatial: { practice: 'rot-p', items: [] }, words: { practice: 'en-p01', items: [] } } },
    partOrder: ['reasoning', 'numbers', 'spatial', 'memory', 'words'] as ('reasoning' | 'numbers' | 'spatial' | 'memory' | 'words')[],
    current: null,
    responses: [],
    spans: {},
    practiceDone: [],
    flags: { tabSwitches: 0, fastCorrect: 0 }
  });
  const local = data({ iq: { attempts: [finished('b', '2026-12-21T10:00:00.000Z')], seen: ['x'] } });
  const remote = data({ iq: { attempts: [finished('a', '2026-12-20T10:00:00.000Z')], seen: ['y'] } });
  const merged = mergeSyncData(local, remote, NOW);
  assert.deepEqual(merged.iq.attempts.map((a) => a.id), ['a', 'b']);
  assert.ok(sameData(mergeSyncData(merged, remote, NOW), merged));
});

test('a backup without IQ data reads as an empty IQ record', () => {
  const backup = { kind: 'course-app-backup' as const, schemaVersion: USERDATA_SCHEMA_VERSION, exportedAt: NOW.toISOString(), courses: [], progress: [], courseMeta: [], settings: defaultSettings() };
  assert.deepEqual(syncDataFrom(backup, {}).iq, { attempts: [], seen: [] });
});

test('test results survive being written to a file and read back, in a sync file and in a backup', () => {
  const run = { id: 's1', at: '2026-12-21T10:00:00.000Z', right: 30, wrong: 1 };
  const answers = { id: 'p1', startedAt: '2026-12-21T10:00:00.000Z', finishedAt: '2026-12-21T10:09:00.000Z', answers: [1, 2, 3] };
  const iq = { attempts: [], seen: ['x'], speed: [run], personality: [answers], interests: [answers] };
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: 'd', data: data({ iq: iq as never }) };
  const sync = parseSyncFile(JSON.stringify(file));
  assert.ok(sync.ok);
  assert.deepEqual(sync.file.data.iq, iq);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], iq }));
  assert.ok(backup.kind === 'backup');
  assert.deepEqual(backup.backup.iq, iq);
});

test('drill counts and milestone dates are part of a backup', () => {
  const drills = { ohm: { solved: 12, best: 5, level: 2 } };
  const milestones = { first: '2026-01-02T10:00:00.000Z' };
  const parsed = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], drills, milestones }));
  assert.ok(parsed.kind === 'backup');
  assert.deepEqual([parsed.backup.drills, parsed.backup.milestones], [drills, milestones]);
  const synced = syncDataFrom(parsed.backup, {});
  assert.deepEqual([synced.drills, synced.milestones], [drills, milestones]);
});

test('a backup from before the tests has no IQ record, so a restore leaves the saved one alone', () => {
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [] }));
  assert.ok(backup.kind === 'backup');
  assert.equal('iq' in backup.backup, false);
});

test("the learner's own cards survive a sync file and a backup, and a restore beats an older deletion", () => {
  const review = { questionId: 'c1', skillId: '', due: '2026-12-25T10:00:00.000Z', stability: 3, difficulty: 5, scheduledDays: 3, reps: 1, lapses: 0, state: 2, lastReview: '2026-12-22T10:00:00.000Z' };
  const card = { id: 'c1', front: 'Hund', back: 'dog', deck: 'Words', createdAt: '2026-12-21T10:00:00.000Z', changedAt: '2026-12-21T10:00:00.000Z', startedAt: '2026-12-22T10:00:00.000Z', review };
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: 'd', data: data({ ownCards: [card] }) };
  const sync = parseSyncFile(JSON.stringify(file));
  assert.ok(sync.ok);
  assert.deepEqual(sync.file.data.ownCards, [card]);
  assert.deepEqual(mergeSyncData(data({}), sync.file.data, NOW).ownCards, [card]);
  const deleted = data({ tombstones: { 'card:c1': '2026-12-23T10:00:00.000Z' } });
  const now = new Date('2026-12-24T10:00:00.000Z');
  assert.deepEqual(mergeSyncData(deleted, sync.file.data, now).ownCards, []);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], ownCards: [card] }));
  assert.ok(backup.kind === 'backup');
  const restored = syncDataFrom(asRestoredAt(backup.backup, now), { tombstones: deleted.tombstones });
  assert.equal(mergeSyncData(restored, deleted, now).ownCards.length, 1);
});

// ---------- things taken back ----------

test('a deleted note, an unticked lesson and a removed bookmark stay gone after a sync', () => {
  const cloud = progress('a', '2026-12-20T10:00:00.000Z', { completedLessons: ['l1', 'l2'], notes: { l1: 'old', l2: 'keep' }, bookmarks: ['l1'], imageOverrides: { pic: 'https://x/y.png' } });
  const phone = structuredClone(cloud);
  const before = structuredClone(phone);
  phone.completedLessons = ['l2'];
  delete phone.notes!.l1;
  phone.bookmarks = [];
  delete phone.imageOverrides!.pic;
  stampChanges(before, phone, '2026-12-21T10:00:00.000Z');
  phone.lastOpened = '2026-12-21T10:00:00.000Z';
  for (const merged of [mergeProgress(phone, cloud)!, mergeProgress(cloud, phone)!]) {
    assert.deepEqual(merged.completedLessons, ['l2']);
    assert.deepEqual(merged.notes, { l2: 'keep' });
    assert.deepEqual(merged.bookmarks, []);
    assert.deepEqual(merged.imageOverrides, {});
  }
  // The other device was used later without knowing about it: still gone.
  const laptop = { ...structuredClone(cloud), lastOpened: '2026-12-22T10:00:00.000Z' };
  assert.deepEqual(mergeProgress(phone, laptop)!.completedLessons, ['l2']);
  assert.equal(mergeProgress(phone, laptop)!.notes!.l1, undefined);
});

test('doing it again after taking it back counts, on whichever device it happened last', () => {
  const phone = progress('a', '2026-12-21T10:00:00.000Z', { completedLessons: ['l1'], notes: { l1: 'x' } });
  const undone = structuredClone(phone);
  undone.completedLessons = [];
  undone.notes = {};
  stampChanges(phone, undone, '2026-12-21T11:00:00.000Z');
  const again = structuredClone(undone);
  again.completedLessons = ['l1'];
  again.notes = { l1: 'new' };
  stampChanges(undone, again, '2026-12-21T12:00:00.000Z');
  const merged = mergeProgress({ ...undone, lastOpened: '2026-12-23T10:00:00.000Z' }, again)!;
  assert.deepEqual(merged.completedLessons, ['l1']);
  assert.deepEqual(merged.notes, { l1: 'new' });
  assert.deepEqual(normalizeProgress(JSON.parse(JSON.stringify(merged)))?.changed, merged.changed);
});

test('school marks survive a sync file and a restored backup, and a deletion stays', () => {
  const at = '2026-10-20T10:00:00.000Z';
  const mark = { id: 'm1', subject: 'Maths', name: 'Test 1', value: 2.3, scale: 'marks' as const, weight: 2, date: '2026-10-19', createdAt: at, changedAt: at };
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: 'd', data: data({ marks: [mark] }) };
  const sync = parseSyncFile(JSON.stringify(file));
  assert.ok(sync.ok);
  assert.deepEqual(mergeSyncData(data({}), sync.file.data, NOW).marks, [mark]);
  const deleted = data({ tombstones: { 'mark:m1': '2026-10-21T10:00:00.000Z' } });
  assert.deepEqual(mergeSyncData(deleted, sync.file.data, NOW).marks, []);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], marks: [mark] }));
  assert.ok(backup.kind === 'backup');
  assert.deepEqual(backup.backup.marks, [mark]);
  // Restored on purpose: it comes back although it was deleted.
  const restored = syncDataFrom(asRestoredAt(backup.backup, NOW), {});
  assert.equal(mergeSyncData(restored, deleted, NOW).marks.length, 1);
});

test('homework survives a sync file and a restored backup, and a deletion stays', () => {
  const at = '2026-10-20T10:00:00.000Z';
  const task = { id: 't1', subject: 'Maths', text: 'Page 43', kind: 'test' as const, due: '2026-10-22', done: at, study: { courseId: 'c', moduleIds: ['m1'], trials: [{ at, right: 7, total: 10 }] }, createdAt: at, changedAt: at };
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: 'd', data: data({ tasks: [task] }) };
  const sync = parseSyncFile(JSON.stringify(file));
  assert.ok(sync.ok);
  assert.deepEqual(mergeSyncData(data({}), sync.file.data, NOW).tasks, [task]);
  const deleted = data({ tombstones: { 'task:t1': '2026-10-21T10:00:00.000Z' } });
  assert.deepEqual(mergeSyncData(deleted, sync.file.data, NOW).tasks, []);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], tasks: [task] }));
  assert.ok(backup.kind === 'backup');
  assert.deepEqual(backup.backup.tasks, [task]);
  const restored = syncDataFrom(asRestoredAt(backup.backup, NOW), {});
  assert.equal(mergeSyncData(restored, deleted, NOW).tasks.length, 1);
});

test('"How sure are you?" runs survive a sync file and a backup, and both devices keep theirs', () => {
  const run = (id: string) => ({ id, at: '2026-12-22T10:00:00.000Z', answers: [{ q: 'rome', sure: 70, right: true }] });
  const iq = (id: string) => ({ attempts: [], seen: [], sure: [run(id)] });
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: 'd', data: data({ iq: iq('a') }) };
  const sync = parseSyncFile(JSON.stringify(file));
  assert.ok(sync.ok);
  assert.deepEqual(mergeSyncData(data({ iq: iq('b') }), sync.file.data, NOW).iq?.sure, [run('a'), run('b')]);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], iq: iq('a') }));
  assert.ok(backup.kind === 'backup');
  assert.deepEqual(syncDataFrom(asRestoredAt(backup.backup, NOW), {}).iq?.sure, [run('a')]);
});

test('calendar entries survive a sync file and a restored backup, and a deletion stays', () => {
  const at = '2026-10-20T10:00:00.000Z';
  const event = { id: 'e1', title: 'Training', date: '2026-10-22', start: '16:00', endTime: '17:30', repeat: 'week' as const, until: '2027-01-01', skip: ['2026-10-29'], free: true, createdAt: at, changedAt: at };
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: 'd', data: data({ events: [event] }) };
  const sync = parseSyncFile(JSON.stringify(file));
  assert.ok(sync.ok);
  assert.deepEqual(mergeSyncData(data({}), sync.file.data, NOW).events, [event]);
  const deleted = data({ tombstones: { 'event:e1': '2026-10-21T10:00:00.000Z' } });
  assert.deepEqual(mergeSyncData(deleted, sync.file.data, NOW).events, []);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], events: [event] }));
  assert.ok(backup.kind === 'backup');
  assert.deepEqual(backup.backup.events, [event]);
  const restored = syncDataFrom(asRestoredAt(backup.backup, NOW), {});
  assert.equal(mergeSyncData(restored, deleted, NOW).events.length, 1);
});

test('notes from school survive a sync file and a restored backup, and a deletion stays', () => {
  const at = '2026-10-20T10:00:00.000Z';
  const note = { id: 'n1', subject: 'ET', text: 'Ohm is on the test', date: '2026-10-20', test: 't1', createdAt: at, changedAt: at };
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: 'd', data: data({ subjectNotes: [note] }) };
  const sync = parseSyncFile(JSON.stringify(file));
  assert.ok(sync.ok);
  assert.deepEqual(mergeSyncData(data({}), sync.file.data, NOW).subjectNotes, [note]);
  const deleted = data({ tombstones: { 'snote:n1': '2026-10-21T10:00:00.000Z' } });
  assert.deepEqual(mergeSyncData(deleted, sync.file.data, NOW).subjectNotes, []);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], subjectNotes: [note] }));
  assert.ok(backup.kind === 'backup');
  assert.equal(mergeSyncData(syncDataFrom(asRestoredAt(backup.backup, NOW), {}), deleted, NOW).subjectNotes.length, 1);
});

test('notebook pages survive a sync file and a restored backup, and a deletion stays', () => {
  const at = '2026-10-20T10:00:00.000Z';
  const page = { id: 'g1', subject: 'ET', title: 'Ohm', blocks: [{ id: 'b1', kind: 'p' as const, text: 'U = R * I', at: 5 }], createdAt: at, changedAt: at };
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: 'd', data: data({ pages: [page] }) };
  const sync = parseSyncFile(JSON.stringify(file));
  assert.ok(sync.ok);
  assert.deepEqual(mergeSyncData(data({}), sync.file.data, NOW).pages, [page]);
  // Each device wrote a block of its own: both are kept.
  const here = { ...page, blocks: [...page.blocks, { id: 'b2', kind: 'p' as const, text: 'here', at: 9 }], changedAt: '2026-10-20T11:00:00.000Z' };
  assert.deepEqual(mergeSyncData(data({ pages: [{ ...page, blocks: [...page.blocks, { id: 'b3', kind: 'p' as const, text: 'there', at: 8 }] }] }), data({ pages: [here] }), NOW).pages[0]!.blocks.map((b) => b.text).sort(), ['U = R * I', 'here', 'there']);
  const deleted = data({ tombstones: { 'page:g1': '2026-10-21T10:00:00.000Z' } });
  assert.deepEqual(mergeSyncData(deleted, sync.file.data, NOW).pages, []);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], pages: [page] }));
  assert.ok(backup.kind === 'backup');
  assert.equal(mergeSyncData(syncDataFrom(asRestoredAt(backup.backup, NOW), {}), deleted, NOW).pages.length, 1);
});

test('the timetable survives a sync file and a restored backup, and a deletion stays', () => {
  const at = '2026-10-20T10:00:00.000Z';
  const hour = { id: 'h1', day: 1, start: '08:00', end: '09:30', subject: 'Maths', room: 'B12', createdAt: at, changedAt: at };
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: 'd', data: data({ timetable: [hour] }) };
  const sync = parseSyncFile(JSON.stringify(file));
  assert.ok(sync.ok);
  assert.deepEqual(mergeSyncData(data({}), sync.file.data, NOW).timetable, [hour]);
  const deleted = data({ tombstones: { 'lesson:h1': '2026-10-21T10:00:00.000Z' } });
  assert.deepEqual(mergeSyncData(deleted, sync.file.data, NOW).timetable, []);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, courses: [], timetable: [hour] }));
  assert.ok(backup.kind === 'backup');
  assert.deepEqual(backup.backup.timetable, [hour]);
  const restored = syncDataFrom(asRestoredAt(backup.backup, NOW), {});
  assert.equal(mergeSyncData(restored, deleted, NOW).timetable.length, 1);
});

test('school lessons and the locked sign-ins survive the way through Drive; backups carry neither', () => {
  const school = { a: { at: '2026-10-22T10:00:00.000Z', data: { lessons: [{ day: '2026-10-23', start: '07:45', end: '09:15', subject: 'ET', room: '1' }], tasks: [], events: [] } } };
  const schoolLocked = { at: '2026-10-22T10:00:00.000Z', salt: 's', iv: 'i', box: 'b' };
  const local = data({ school, schoolLocked });
  const file = parseSyncFile(JSON.stringify({ kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: '', data: local }));
  assert.ok(file.ok);
  assert.deepEqual([file.file.data.school, file.file.data.schoolLocked], [school, schoolLocked]);
  const merged = mergeSyncData(empty(), file.file.data, NOW);
  assert.deepEqual([merged.school, merged.schoolLocked], [school, schoolLocked]);
  // A device with an older app drops them from Drive; the others put them back.
  assert.deepEqual(mergeSyncData(local, empty(), NOW).schoolLocked, schoolLocked);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, exportedAt: 'x', ...local }));
  assert.ok(backup.kind === 'backup');
  assert.ok(!JSON.stringify(backup.backup).includes('schoolLocked'));
});

test('focus runs on two devices on one day add up, and syncing again changes nothing', () => {
  const day = (focus: number, runs?: { at: number; minutes: number; subject?: string }[]) => data({ activity: [{ day: '2026-10-23', correct: 0, lessons: 0, xp: 0, focus, ...(runs ? { runs } : {}) }] });
  const phone = day(25, [{ at: 1, minutes: 25, subject: 'Mathe' }]);
  const pc = day(40, [{ at: 5, minutes: 40 }]);
  const merged = mergeSyncData(phone, pc, NOW);
  assert.equal(merged.activity[0]!.focus, 65);
  assert.equal(merged.activity[0]!.runs!.length, 2);
  assert.deepEqual(mergeSyncData(pc, merged, NOW).activity, merged.activity);
  // An older app sends back the sum without the runs.
  assert.deepEqual(mergeSyncData(day(65), merged, NOW).activity, merged.activity);
  const file = parseSyncFile(JSON.stringify({ kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, userDataVersion: USERDATA_SCHEMA_VERSION, updatedAt: '', deviceId: '', data: merged }));
  assert.ok(file.ok);
  assert.deepEqual(file.file.data.activity, merged.activity);
  const backup = analyzeImport(JSON.stringify({ kind: 'course-app-backup', schemaVersion: USERDATA_SCHEMA_VERSION, exportedAt: 'x', ...merged }));
  assert.ok(backup.kind === 'backup');
  assert.deepEqual(backup.backup.activity, merged.activity);
});

test('the news read on one device counts on the other, and the newest wins', () => {
  assert.equal(mergeSyncData(data({ newsRead: '1.99.0' }), data({ newsRead: '1.100.0' }), NOW).newsRead, '1.100.0');
  assert.equal(mergeSyncData(data({ newsRead: '1.99.0' }), data({}), NOW).newsRead, '1.99.0');
  assert.equal(mergeSyncData(data({}), data({}), NOW).newsRead, '');
  const file = { kind: 'courseify-sync', formatVersion: SYNC_FORMAT_VERSION, updatedAt: 'x', deviceId: 'd', data: data({ newsRead: '1.100.0' }) };
  const parsed = parseSyncFile(JSON.stringify(file));
  assert.ok(parsed.ok);
  assert.equal(parsed.file.data.newsRead, '1.100.0');
});
