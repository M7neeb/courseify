import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Chess } from 'chess.js';
import {
  FILTER_THEMES,
  applyPuzzle,
  dailyPuzzle,
  dailyStreak,
  dayKey,
  emptyPuzzles,
  mergePuzzles,
  pickPuzzle,
  pickRush,
  puzzleStart,
  readPuzzleRecord,
  readPuzzleSet,
  recordDaily,
  recordRush,
  rushTarget,
  type Puzzle
} from './puzzles.ts';
import { judgeMove } from './chess.ts';

const raw = JSON.parse(readFileSync(new URL('../assets/puzzles/puzzles.json', import.meta.url), 'utf8'));
const SET = readPuzzleSet(raw);

const fake = (id: string, rating: number, themes: string[] = []): Puzzle => ({
  id,
  fen: 'r1bqkbnr/pppp1ppp/2n5/4p3/2B1P3/5Q2/PPPP1PPP/RNB1K1NR b KQkq - 3 3',
  moves: ['g8f6', 'f3f7'],
  rating,
  themes
});

test('the bundled set is large, spread over the ratings, and every puzzle replays legally', () => {
  assert.ok(SET.length >= 3500, `only ${SET.length} puzzles`);
  for (const band of [500, 1000, 1500, 2000, 2400]) {
    assert.ok(SET.filter((p) => Math.abs(p.rating - band) < 100).length >= 100, `few puzzles near ${band}`);
  }
  for (const p of SET) {
    const game = new Chess(p.fen);
    for (const m of p.moves) game.move({ from: m.slice(0, 2), to: m.slice(2, 4), promotion: m[4] });
    // The player's own line is accepted move by move by the same judge the quizzes use.
    const start = puzzleStart(p);
    const played: string[] = [];
    for (let i = 0; i < start.solution.length; i += 2) {
      const step = judgeMove({ fen: start.fen, solution: start.solution }, played, start.solution[i]!);
      assert.notEqual(step.kind, 'wrong', `puzzle ${p.id} rejects its own move`);
      played.push(start.solution[i]!);
      if (start.solution[i + 1]) played.push(start.solution[i + 1]!);
    }
  }
});

test('every filter theme has puzzles', () => {
  for (const theme of FILTER_THEMES) assert.ok(SET.some((p) => p.themes.includes(theme)), theme);
});

test('puzzleStart plays the opponent move first and leaves the rest for the player', () => {
  const s = puzzleStart(fake('a', 1000));
  assert.equal(s.setup, 'g8f6');
  assert.deepEqual(s.solution, ['f3f7']);
  assert.match(s.fen, / w /);
});

test('pickPuzzle takes an unseen puzzle close to the rating and in the theme', () => {
  const set = [fake('a', 800), fake('b', 1210), fake('c', 1190, ['fork']), fake('d', 2000, ['fork'])];
  const near = pickPuzzle(set, { rating: 1200, seen: {}, random: () => 0 });
  assert.ok(near && ['b', 'c'].includes(near.id));
  assert.equal(pickPuzzle(set, { rating: 1200, theme: 'fork', seen: {}, random: () => 0 })?.id, 'c');
  const seen = { c: { ok: true, at: '2026-12-01' } };
  assert.equal(pickPuzzle(set, { rating: 1200, theme: 'fork', seen, random: () => 0 })?.id, 'd');
  // Everything seen: start over rather than show nothing.
  const all = { a: { ok: true, at: 'x' }, b: { ok: true, at: 'x' }, c: { ok: true, at: 'x' }, d: { ok: true, at: 'x' } };
  assert.ok(pickPuzzle(set, { rating: 1200, seen: all, random: () => 0 }));
  assert.equal(pickPuzzle([], { rating: 1200, seen: {}, random: () => 0 }), undefined);
});

test('Puzzle Rush gets harder and never repeats a puzzle in one run', () => {
  assert.ok(rushTarget(0) < rushTarget(10));
  assert.ok(rushTarget(30) > 1500);
  const used = new Set<string>();
  let last = 0;
  for (let i = 0; i < 40; i += 1) {
    const p = pickRush(SET, i, used, Math.random);
    assert.ok(!used.has(p.id));
    used.add(p.id);
    if (i % 10 === 9) {
      assert.ok(p.rating >= last - 300, `rush step ${i} dropped to ${p.rating}`);
      last = p.rating;
    }
  }
});

test('the daily puzzle is the same for a given day, changes between days, and sits in the middle range', () => {
  const a = dailyPuzzle(SET, '2026-12-09');
  assert.equal(dailyPuzzle(SET, '2026-12-09').id, a.id);
  assert.equal(dailyPuzzle([...SET].reverse(), '2026-12-09').id, a.id, 'does not depend on the order of the file');
  const week = new Set(['2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13'].map((d) => dailyPuzzle(SET, d).id));
  assert.ok(week.size >= 4);
  assert.ok(a.rating >= 1000 && a.rating < 1900);
  assert.equal(dayKey(new Date('2026-12-09T23:30:00Z')), '2026-12-09');
});

test('the daily streak counts solved days in a row up to today or yesterday', () => {
  const days = { '2026-12-05': 'solved', '2026-12-06': 'solved', '2026-12-07': 'failed', '2026-12-08': 'solved', '2026-12-09': 'solved' } as const;
  assert.equal(dailyStreak(days, '2026-12-09'), 2);
  assert.equal(dailyStreak(days, '2026-12-10'), 2, 'today not played yet keeps yesterday\'s streak');
  assert.equal(dailyStreak(days, '2026-12-11'), 0);
  assert.equal(dailyStreak({}, '2026-12-09'), 0);
});

test('a rated puzzle moves the rating; an unrated one only counts', () => {
  const p = fake('a', 1200);
  const won = applyPuzzle(undefined, p, true, true, '2026-12-09T10:00:00.000Z');
  assert.ok(won.change > 0);
  assert.equal(won.next.solved, 1);
  assert.equal(won.next.rating?.games, 1);
  assert.equal(won.next.rating?.bestWin, undefined);
  assert.deepEqual(won.next.seen.a, { ok: true, at: '2026-12-09T10:00:00.000Z' });
  const lost = applyPuzzle(won.next, fake('b', 600), false, true, '2026-12-09T10:01:00.000Z');
  assert.ok(lost.change < 0);
  assert.equal(lost.next.failed, 1);
  const casual = applyPuzzle(lost.next, fake('c', 900), true, false, '2026-12-09T10:02:00.000Z');
  assert.equal(casual.change, 0);
  assert.equal(casual.next.rating?.games, 2);
  assert.equal(casual.next.solved, 2);
});

test('rush keeps the best score per mode; daily keeps the first try of a day', () => {
  let r = recordRush(emptyPuzzles(), 'three', 12, '2026-12-09');
  r = recordRush(r, 'three', 9, '2026-12-10');
  assert.equal(r.rush.three?.best, 12);
  assert.equal(r.rush.three?.runs, 2);
  r = recordDaily(r, '2026-12-09', 'failed');
  r = recordDaily(r, '2026-12-09', 'solved');
  assert.equal(r.daily['2026-12-09'], 'failed');
});

test('two devices merge: more rated puzzles wins the rating, best rush wins, days and seen join', () => {
  const a = { ...recordRush(applyPuzzle(undefined, fake('a', 1200), true, true, '2026-12-09T10:00:00Z').next, 'three', 10, '2026-12-09'), daily: { '2026-12-08': 'solved' as const } };
  const b0 = applyPuzzle(undefined, fake('b', 1200), true, true, '2026-12-09T11:00:00Z').next;
  const b = { ...recordRush(applyPuzzle(b0, fake('c', 1300), false, true, '2026-12-09T11:05:00Z').next, 'three', 14, '2026-12-09'), daily: { '2026-12-09': 'solved' as const } };
  const m = mergePuzzles(a, b)!;
  assert.equal(m.rating?.games, 2);
  assert.equal(m.rush.three?.best, 14);
  assert.deepEqual(Object.keys(m.daily).sort(), ['2026-12-08', '2026-12-09']);
  assert.deepEqual(Object.keys(m.seen).sort(), ['a', 'b', 'c']);
  assert.equal(m.solved, Math.max(a.solved, b.solved));
  assert.equal(mergePuzzles(undefined, b), b);
});

test('readPuzzleRecord keeps good fields and drops broken ones', () => {
  assert.equal(readPuzzleRecord(null), undefined);
  assert.equal(readPuzzleRecord('x'), undefined);
  const r = readPuzzleRecord({ solved: 3, failed: 'x', seen: { a: { ok: true, at: 't' }, b: 5 }, rush: { three: { best: 7, at: 't', runs: 2 }, bogus: { best: 1 } }, daily: { '2026-12-09': 'solved', bad: 'maybe' } });
  assert.equal(r?.solved, 3);
  assert.equal(r?.failed, 0);
  assert.deepEqual(Object.keys(r!.seen), ['a']);
  assert.deepEqual(Object.keys(r!.rush), ['three']);
  assert.deepEqual(r!.daily, { '2026-12-09': 'solved' });
});

test('a rush that has used every puzzle starts over instead of running dry', () => {
  const small = SET.slice(0, 3);
  const used = new Set(small.map((p) => p.id));
  const p = pickRush(small, 10, used, () => 0);
  assert.ok(p && small.some((s) => s.id === p.id));
});

test('a daily puzzle failed on one device stays failed after a sync, whichever side is first', () => {
  const failed = recordDaily(undefined, '2026-12-10', 'failed');
  const solved = recordDaily(undefined, '2026-12-10', 'solved');
  assert.equal(mergePuzzles(failed, solved)!.daily['2026-12-10'], 'failed');
  assert.equal(mergePuzzles(solved, failed)!.daily['2026-12-10'], 'failed');
});
