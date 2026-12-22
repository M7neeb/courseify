import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentTab, dailyWaiting, hidesTabBar, isGamesRoute } from './gamesArea.ts';

test('the hub and every chess page belong to the Games area', () => {
  assert.equal(isGamesRoute({ name: 'games' }), true);
  assert.equal(isGamesRoute({ name: 'play' }), true);
  assert.equal(isGamesRoute({ name: 'play', view: 'review', id: 'g1' }), true);
  assert.equal(isGamesRoute({ name: 'home' }), false);
  assert.equal(isGamesRoute({ name: 'drills' }), false);
  assert.equal(isGamesRoute({ name: 'player', courseId: 'c' }), false);
});

test('board screens with their own action bar hide the tab bar', () => {
  assert.equal(hidesTabBar({ name: 'play', view: 'game', id: 'g' }), true);
  assert.equal(hidesTabBar({ name: 'play', view: 'review', id: 'g' }), true);
  assert.equal(hidesTabBar({ name: 'play', view: 'endgame', id: 'kq-k' }), true);
  assert.equal(hidesTabBar({ name: 'play', view: 'friend', id: 'g' }), true);
  assert.equal(hidesTabBar({ name: 'play', view: 'friend' }), false);
  assert.equal(hidesTabBar({ name: 'play' }), false);
  assert.equal(hidesTabBar({ name: 'play', view: 'games' }), false);
  assert.equal(hidesTabBar({ name: 'games' }), false);
  assert.equal(hidesTabBar({ name: 'home' }), false);
});

test('every Games screen lights up the Games tab', () => {
  assert.equal(currentTab({ name: 'games' }), 'games');
  assert.equal(currentTab({ name: 'games', game: 'sudoku' }), 'games');
  assert.equal(currentTab({ name: 'play', view: 'puzzles' }), 'games');
  assert.equal(currentTab({ name: 'leaderboard' }), 'games');
  assert.equal(currentTab({ name: 'gamer', id: 'p1' }), 'games');
  assert.equal(currentTab({ name: 'home' }), 'home');
  assert.equal(currentTab({ name: 'review' }), 'review');
});

test('the daily dot stays until today\'s puzzle is solved or failed', () => {
  assert.equal(dailyWaiting(undefined, '2026-12-15'), true);
  assert.equal(dailyWaiting({}, '2026-12-15'), true);
  assert.equal(dailyWaiting({ '2026-12-14': 'solved' }, '2026-12-15'), true);
  assert.equal(dailyWaiting({ '2026-12-15': 'solved' }, '2026-12-15'), false);
  assert.equal(dailyWaiting({ '2026-12-15': 'failed' }, '2026-12-15'), false);
});

test('the IQ test hides the tab bar only while it runs', () => {
  assert.equal(hidesTabBar({ name: 'tests', test: 'iq', view: 'run' }), true);
  assert.equal(hidesTabBar({ name: 'tests', test: 'iq' }), false);
  assert.equal(hidesTabBar({ name: 'tests', test: 'iq', view: 'result', id: 'x' }), false);
  assert.equal(hidesTabBar({ name: 'tests' }), false);
});

test('every Tests page lights up the Tests tab', () => {
  assert.equal(currentTab({ name: 'tests' }), 'tests');
  assert.equal(currentTab({ name: 'tests', test: 'iq', view: 'result', id: 'x' }), 'tests');
  assert.equal(currentTab({ name: 'tests', test: 'iq', view: 'about' }), 'tests');
});

test('the study session belongs to Today, where it is started', () => {
  assert.equal(currentTab({ name: 'session' }), 'home');
  assert.equal(currentTab({ name: 'timetable' }), 'calendar');
});
