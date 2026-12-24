import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatHash, parseHash } from './router.ts';
import type { Route } from './types.ts';

test('routes survive a format/parse round trip', () => {
  const routes: Route[] = [
    { name: 'home' }, { name: 'library' }, { name: 'import' }, { name: 'prompt' }, { name: 'settings' }, { name: 'profile' },
    { name: 'review' }, { name: 'trash' }, { name: 'gallery' }, { name: 'formulas' }, { name: 'notebook' }, { name: 'notebook', subject: 'deutsch/kommunikation' }, { name: 'notebook', subject: 'et', page: 'a-1' }, { name: 'formulas', id: 'ohm' }, { name: 'gallery', id: 'chess-to-1000' }, { name: 'add', data: 'abc_-12' }, { name: 'play' }, { name: 'settings', courseId: 'c 1' },
    { name: 'player', courseId: 'c1' },
    { name: 'player', courseId: 'c 1', lessonId: 'm1:test' },
    { name: 'exercise', courseId: 'c1', skillId: 'l1' },
    { name: 'exercise', courseId: 'c 1', skillId: 'm1:test' },
    { name: 'exam', courseId: 'c 1' },
    { name: 'cards', courseId: 'c 1' },
    { name: 'sheet', courseId: 'c 1' },
    { name: 'sheet', courseId: 'c 1', moduleId: 'm/1' }
  ];
  for (const r of routes) assert.deepEqual(parseHash(formatHash(r)), r);
});

test('chess pages survive a round trip', () => {
  const routes: Route[] = [
    { name: 'play', view: 'games' }, { name: 'play', view: 'endgames' }, { name: 'play', view: 'board' },
    { name: 'drills' }, { name: 'drills', id: 'subnet-network' }, { name: 'mycards', deck: 'Unit 4 / a', way: 'learn' }, { name: 'mycards', deck: 'x', way: 'test' }, { name: 'calc' }, { name: 'calc', id: 'pq' },
    { name: 'play', view: 'game', id: 'g 1' }, { name: 'play', view: 'review', id: 'g1' }, { name: 'play', view: 'endgame', id: 'kq-k' }
  ];
  for (const r of routes) assert.deepEqual(parseHash(formatHash(r)), r);
  assert.equal(formatHash({ name: 'play', view: 'bots' }), '#/play');
  assert.deepEqual(parseHash('#/play/review'), { name: 'play', view: 'games' });
  assert.deepEqual(parseHash('#/play/whatever'), { name: 'play' });
});

test('unknown or empty hashes fall back to Home', () => {
  assert.deepEqual(parseHash(''), { name: 'home' });
  assert.deepEqual(parseHash('#/nope'), { name: 'home' });
});

test('the old link of the plotter opens it where it is now', () => {
  assert.deepEqual(parseHash('#/drills/graph'), { name: 'calc', id: 'plot' });
});

test('the old dashboard link still opens Home', () => {
  assert.deepEqual(parseHash('#/dashboard'), { name: 'home' });
  assert.equal(formatHash({ name: 'home' }), '#/home');
});

test('puzzles, Puzzle Rush and the daily puzzle have their own routes', () => {
  for (const view of ['puzzles', 'rush', 'daily'] as const) {
    assert.deepEqual(parseHash(`#/play/${view}`), { name: 'play', view });
    assert.equal(formatHash({ name: 'play', view }), `#/play/${view}`);
  }
});

test('pass and play and the analysis board open with or without a game id', () => {
  for (const view of ['friend', 'analysis'] as const) {
    assert.deepEqual(parseHash(`#/play/${view}`), { name: 'play', view });
    assert.deepEqual(parseHash(`#/play/${view}/g12`), { name: 'play', view, id: 'g12' });
    assert.equal(formatHash({ name: 'play', view, id: 'g12' }), `#/play/${view}/g12`);
  }
  assert.deepEqual(parseHash('#/play/achievements'), { name: 'play', view: 'achievements' });
});

test('the games hub has its own route', () => {
  assert.deepEqual(parseHash('#/games'), { name: 'games' });
  assert.equal(formatHash({ name: 'games' }), '#/games');
  assert.deepEqual(parseHash('#/play/review/x'), { name: 'play', view: 'review', id: 'x' });
});

test('Minesweeper, Sudoku, the daily Sudoku and 2048 have their own addresses', () => {
  for (const route of [
    { name: 'games', game: 'minesweeper' },
    { name: 'games', game: 'sudoku' },
    { name: 'games', game: 'sudoku', daily: true },
    { name: 'games', game: '2048' }
  ] as const) {
    assert.deepEqual(parseHash(formatHash(route)), route);
  }
  assert.equal(formatHash({ name: 'games', game: 'sudoku', daily: true }), '#/games/sudoku/daily');
  assert.deepEqual(parseHash('#/games/tetris'), { name: 'games' });
});

test('the study games have their own addresses', () => {
  for (const game of ['memory', 'wordsearch', 'wordguess', 'hangman'] as const) {
    assert.deepEqual(parseHash(`#/games/${game}`), { name: 'games', game });
    assert.equal(formatHash({ name: 'games', game }), `#/games/${game}`);
  }
  assert.deepEqual(parseHash('#/games/crossword'), { name: 'games' });
});

test('the leaderboard and public profiles have their own routes in the Games area', () => {
  for (const r of [{ name: 'leaderboard' }, { name: 'leaderboard', board: 'chess.rapid' }, { name: 'gamer', id: 'abc123def456' }] as const) {
    assert.deepEqual(parseHash(formatHash(r)), r);
  }
  assert.equal(formatHash({ name: 'gamer', id: 'abc123def456' }), '#/games/players/abc123def456');
  assert.deepEqual(parseHash('#/games/players'), { name: 'games' });
});

test('the Tests pages have their own addresses', () => {
  const routes: Route[] = [
    { name: 'notes' },
    { name: 'grades' },
    { name: 'homework' }, { name: 'homework', plan: 'm1 x-a' }, { name: 'homework', paper: 'm1 x-a' }, { name: 'homework', scope: 'm1 x-a' }, { name: 'exam', courseId: 'c 1', taskId: 'm1-a' },
    { name: 'timetable' },
    { name: 'school' },
    { name: 'subjects' },
    { name: 'subjects', key: 'wirtschafts- und sozialkunde' },
    { name: 'calendar' },
    { name: 'calendar', day: '2026-12-22' },
    { name: 'mycards' },
    { name: 'mycards', study: true },
    { name: 'mycards', way: 'dictate', deck: 'Unit 4' },
    { name: 'mycards', picture: 'p-mabc1234-abcd1234' },
    { name: 'mycards', picture: 'p-mabc1234-abcd1234', deck: 'Deutsch/Kommunikation' },
    { name: 'mycards', deck: 'Lektion 3/4 & Übung' },
    { name: 'mycards', study: true, deck: 'Netze' },
    { name: 'focus' }, { name: 'session' },
    { name: 'tests' },
    { name: 'tests', test: 'iq' },
    { name: 'tests', test: 'iq', view: 'run' },
    { name: 'tests', test: 'iq', view: 'result', id: 'iq-abc' },
    { name: 'tests', test: 'iq', view: 'about' },
    { name: 'tests', test: 'figures', view: 'run' },
    { name: 'tests', test: 'speed', view: 'run' },
    { name: 'tests', test: 'typing', view: 'run' },
    { name: 'tests', test: 'reaction', view: 'result', id: 'r-1' },
    { name: 'tests', test: 'personality', view: 'result', id: 'p-1' },
    { name: 'tests', test: 'memory', view: 'result', id: 'iq-abc' }
  ];
  for (const r of routes) assert.deepEqual(parseHash(formatHash(r)), r);
  assert.equal(formatHash({ name: 'tests', test: 'iq', view: 'result', id: 'iq-abc' }), '#/tests/iq/result/iq-abc');
  assert.deepEqual(parseHash('#/tests/xyz'), { name: 'tests' });
  assert.deepEqual(parseHash('#/tests/short/about'), { name: 'tests', test: 'short' });
  assert.deepEqual(parseHash('#/tests/iq/nope'), { name: 'tests', test: 'iq' });
  // A result needs its attempt; without one, show the test's intro.
  assert.deepEqual(parseHash('#/tests/iq/result'), { name: 'tests', test: 'iq' });
});

test('new cards have an address for each way to add them', () => {
  for (const add of ['one', 'many', 'picture'] as const) assert.deepEqual(parseHash(`#/my-cards/new/${add}`), { name: 'mycards', add });
  assert.equal(formatHash({ name: 'mycards', add: 'picture' }), '#/my-cards/new/picture');
  assert.deepEqual(parseHash('#/my-cards/new/else'), { name: 'mycards', add: 'one' });
});
