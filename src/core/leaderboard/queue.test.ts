import { test } from 'node:test';
import assert from 'node:assert/strict';
import { chessResult, enqueue, publicStats, seedResults, sent, OLD_DATE, QUEUE_MAX, type LbResult } from './queue.ts';
import { BOARDS, boardDef, isViewable, validValue, weekStart } from './boards.ts';
import type { ChessRecord, SavedGame } from '../types.ts';
import { emptyArcade } from '../arcade.ts';

const now = new Date('2026-12-14T12:00:00Z');
const r = (id: string, at: string, board = '2048', value = 1000): LbResult => ({ id, board, value, at });

test('the week starts on Monday 00:00 UTC', () => {
  assert.equal(weekStart(new Date('2026-12-14T12:00:00Z')), '2026-12-14T00:00:00.000Z'); // a Monday
  assert.equal(weekStart(new Date('2026-12-20T23:59:00Z')), '2026-12-14T00:00:00.000Z'); // Sunday
  assert.equal(weekStart(new Date('2026-12-13T23:59:00Z')), '2026-12-07T00:00:00.000Z');
});

test('boards check their values', () => {
  assert.equal(BOARDS.length, new Set(BOARDS.map((b) => b.id)).size);
  assert.ok(validValue(boardDef('chess.rapid')!, 812));
  assert.ok(!validValue(boardDef('chess.rapid')!, 812.5));
  assert.ok(!validValue(boardDef('mines.easy')!, 10));
  assert.ok(!validValue(boardDef('2048')!, '2048'));
  assert.ok(isViewable('chess') && isViewable('sudoku.expert') && !isViewable('sudoku.daily'));
});

test('the queue: before joining only last week is kept, a result is never queued twice, and refused values are dropped', () => {
  let q: LbResult[] = [];
  q = enqueue(q, r('a', '2026-12-01T00:00:00Z'), false, now);
  q = enqueue(q, r('b', '2026-12-13T00:00:00Z'), false, now);
  assert.deepEqual(q.map((x) => x.id), ['b']);
  q = enqueue(q, r('b', '2026-12-13T00:00:00Z'), false, now);
  assert.equal(q.length, 1);
  q = enqueue(q, r('c', '2026-12-13T00:00:00Z', 'nope'), false, now);
  q = enqueue(q, r('d', '2026-12-13T00:00:00Z', 'chess.rapid', 9999), false, now);
  assert.equal(q.length, 1);
  // Once joined, an old result waiting to be sent is kept.
  q = enqueue(q, r('e', '2026-11-01T00:00:00Z'), true, now);
  assert.equal(q.length, 2);
  assert.deepEqual(sent(q, ['b']).map((x) => x.id), ['e']);
  for (let i = 0; i < QUEUE_MAX + 20; i++) q = enqueue(q, r('x' + i, '2026-12-13T00:00:00Z'), true, now);
  assert.equal(q.length, QUEUE_MAX);
  assert.equal(q.at(-1)!.id, 'x' + (QUEUE_MAX + 19));
});

const game = (over: Partial<SavedGame>): SavedGame => ({
  id: 'g1', botId: 'pip', color: 'w', startFen: '', moves: [], startedAt: '2026-12-13T10:00:00Z', finishedAt: '2026-12-13T10:10:00Z',
  result: 'won', rated: true, ratingAfter: 812.4, ratingChange: 7.6, ratingPool: 'rapid', ...over
});

test('only rated games without help count', () => {
  assert.deepEqual(chessResult(game({}), 'Pip', 250), {
    id: 'game-g1', board: 'chess.rapid', value: 812, at: '2026-12-13T10:10:00Z', detail: { bot: 'Pip', elo: 250, result: 'won', change: 8 }
  });
  assert.equal(chessResult(game({ rated: false }), 'Pip', 250), null);
  assert.equal(chessResult(game({ assisted: true }), 'Pip', 250), null);
  assert.equal(chessResult(game({ result: undefined }), 'Pip', 250), null);
});

test('joining brings ratings, bests and last week\'s games; unknown days count for All time only', () => {
  const arcade = emptyArcade();
  arcade.mines.best = { easy: 41_000 };
  arcade.g2048.best = 5120;
  const record: ChessRecord = {
    endgames: {},
    ratings: { rapid: { value: 812, rd: 80, games: 4, peak: 820, won: 3, lost: 1, drawn: 0, at: '2026-12-13T10:10:00Z', history: [] } },
    puzzles: { rating: { value: 1200.6, rd: 80, games: 10, peak: 1250, won: 6, lost: 4, drawn: 0, at: '2026-12-12T00:00:00Z', history: [] }, solved: 6, failed: 4, seen: {}, rush: { three: { best: 14, at: '2026-12-10T00:00:00Z', runs: 2 } }, daily: {} },
    arcade
  };
  const seeds = seedResults(record, [game({}), game({ id: 'old', finishedAt: '2026-11-01T00:00:00Z' })], () => ({ name: 'Pip', elo: 250 }), now);
  const by = Object.fromEntries(seeds.map((s) => [s.id, s]));
  assert.equal(by['seed-chess.rapid']!.value, 812);
  assert.ok(by['game-g1']);
  assert.ok(!by['game-old']);
  assert.equal(by['seed-puzzles']!.value, 1201);
  assert.equal(by['seed-rush.three']!.value, 14);
  assert.equal(by['seed-mines.easy']!.at, OLD_DATE);
  assert.equal(by['seed-2048']!.value, 5120);
  assert.deepEqual(seedResults({ endgames: {} }, [], () => undefined, now), []);
});

test('public stats hold game numbers only', () => {
  const s = publicStats({ endgames: {} }, [game({}), game({ id: 'f', botId: 'friend', result: 'lost' }), game({ id: 'u', result: undefined })]);
  assert.deepEqual(s.chess, { games: 1, won: 1, lost: 0, drawn: 0 });
  assert.equal(s.study.played, 0);
});
