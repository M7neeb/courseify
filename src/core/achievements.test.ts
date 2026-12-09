import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ACHIEVEMENTS, FRIEND, earnedAchievements, longestDailyRun, mergeAchievements, readAchievements, unlock } from './achievements.ts';
import { START_FEN } from './chess.ts';
import { BOTS, botGroup } from './bots.ts';
import { ENDGAMES } from './endgames.ts';
import type { ChessRecord, SavedGame } from './types.ts';

let n = 0;
const game = (patch: Partial<SavedGame>): SavedGame => ({
  id: `g${(n += 1)}`,
  botId: 'custom-1000',
  color: 'w',
  startFen: START_FEN,
  moves: Array.from({ length: 60 }, () => 'e2e4'),
  result: 'won',
  startedAt: '2026-12-01T10:00:00Z',
  ...patch
});
const empty: ChessRecord = { endgames: {} };
const has = (games: SavedGame[], record: ChessRecord, id: string) => earnedAchievements(games, record).has(id);

test('every achievement has a unique id and a known category', () => {
  const ids = ACHIEVEMENTS.map((a) => a.id);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(ACHIEVEMENTS.length >= 28);
});

test('nothing is earned with no games and no puzzles', () => {
  assert.equal(earnedAchievements([], empty).size, 0);
});

test('beating a bot counts at its strength and below; help mode games and losses never count', () => {
  const won = [game({ botId: 'custom-1550' })];
  assert.ok(has(won, empty, 'beat-500'));
  assert.ok(has(won, empty, 'beat-1500'));
  assert.ok(!has(won, empty, 'beat-2000'));
  assert.ok(has(won, empty, 'first-win'));
  assert.ok(!has([game({ botId: 'custom-2600', assist: true })], empty, 'beat-2500'));
  assert.ok(!has([game({ botId: 'custom-2600', result: 'lost' })], empty, 'beat-2500'));
  assert.ok(!has([game({ botId: 'custom-2600', result: undefined })], empty, 'first-win'));
});

test('a whole bot group is beaten only when every bot in it is', () => {
  const beginners = BOTS.filter((b) => botGroup(b) === 'beginner');
  const all = beginners.map((b) => game({ botId: b.id }));
  assert.ok(has(all, empty, 'group-beginner'));
  assert.ok(!has(all.slice(1), empty, 'group-beginner'));
});

test('wins add up, and short wins, wins on time and wins with Black are noticed', () => {
  const ten = Array.from({ length: 10 }, () => game({}));
  assert.ok(has(ten, empty, 'wins-10'));
  assert.ok(!has(ten, empty, 'wins-50'));
  assert.ok(has([game({ moves: Array.from({ length: 37 }, () => 'e2e4') })], empty, 'quick-win'));
  assert.ok(!has([game({ moves: Array.from({ length: 41 }, () => 'e2e4') })], empty, 'quick-win'));
  assert.ok(has([game({ reason: 'timeout' })], empty, 'win-time'));
  assert.ok(has([game({ color: 'b' })], empty, 'win-black'));
});

test('a finished pass and play game earns its badge but no bot badges', () => {
  const g = game({ botId: FRIEND, players: { w: 'A', b: 'B' } });
  assert.ok(has([g], empty, 'friend-game'));
  assert.ok(!has([g], empty, 'first-win'));
  assert.ok(!has([game({ botId: FRIEND, result: undefined })], empty, 'friend-game'));
});

test('puzzle, rush, daily and endgame achievements read the chess record', () => {
  const record: ChessRecord = {
    endgames: Object.fromEntries(ENDGAMES.map((d) => [d.id, { done: true, at: 'x' }])),
    puzzles: {
      solved: 120,
      failed: 4,
      seen: {},
      rating: { value: 1400, rd: 80, games: 124, peak: 1520, won: 120, lost: 4, drawn: 0, at: 'x', history: [] },
      rush: { five: { best: 26, at: 'x', runs: 3 } },
      daily: Object.fromEntries(Array.from({ length: 7 }, (_, i) => [`2026-12-0${i + 1}`, 'solved' as const]))
    }
  };
  const got = earnedAchievements([], record);
  for (const id of ['puzzle-1000', 'puzzle-1500', 'puzzles-100', 'rush-15', 'rush-25', 'daily-7', 'endgames-all']) assert.ok(got.has(id), id);
  for (const id of ['puzzle-2000', 'puzzles-500', 'rush-35', 'daily-30']) assert.ok(!got.has(id), id);
});

test('the longest daily run counts days in a row, wherever they are', () => {
  assert.equal(longestDailyRun({}), 0);
  assert.equal(longestDailyRun({ '2026-11-29': 'solved', '2026-11-30': 'solved', '2026-12-01': 'solved', '2026-12-03': 'solved' }), 3);
  assert.equal(longestDailyRun({ '2026-12-01': 'solved', '2026-12-02': 'failed', '2026-12-03': 'solved' }), 1);
});

test('unlock dates new achievements once and lists only the new ones', () => {
  const first = unlock(undefined, new Set(['first-win', 'beat-500']), '2026-12-09T10:00:00Z');
  assert.deepEqual(first.fresh.sort(), ['beat-500', 'first-win']);
  const again = unlock(first.next, new Set(['first-win', 'beat-500', 'wins-10']), '2026-12-10T10:00:00Z');
  assert.deepEqual(again.fresh, ['wins-10']);
  assert.equal(again.next['first-win'], '2026-12-09T10:00:00Z');
});

test('two devices keep the earliest date of each achievement; broken entries are dropped', () => {
  const m = mergeAchievements({ a: '2026-12-02', b: '2026-12-05' }, { b: '2026-12-01', c: '2026-12-03' });
  assert.deepEqual(m, { a: '2026-12-02', b: '2026-12-01', c: '2026-12-03' });
  assert.equal(mergeAchievements(undefined, undefined), undefined);
  assert.deepEqual(readAchievements({ 'first-win': '2026-12-01', bad: 3, unknown: '2026-12-01' }), { 'first-win': '2026-12-01' });
  assert.equal(readAchievements('x'), undefined);
});

test('brilliant moves and a 90% game come from reviewed games, counting only your own moves', () => {
  const games = [game({}), game({}), game({ color: 'b', moves: Array.from({ length: 10 }, () => 'e2e4') })];
  const review = (g: SavedGame) => ({
    moves: [
      { color: 'w' as const, kind: 'brilliant' as const },
      { color: 'b' as const, kind: 'brilliant' as const }
    ],
    accuracy: { w: g === games[0] ? 92 : 70, b: 95 }
  });
  const got = earnedAchievements(games, empty, review);
  assert.ok(got.has('first-brilliant'));
  assert.ok(!got.has('brilliants-10'), 'three brilliants are not ten');
  assert.ok(got.has('accuracy-90'));
  // A short game at 95% is too short to count.
  assert.ok(!earnedAchievements([games[2]!], empty, review).has('accuracy-90'));
  assert.equal(earnedAchievements(games, empty, () => null).has('first-brilliant'), false);
});
