import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hidesTabBar, isGamesRoute } from './gamesArea.ts';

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
