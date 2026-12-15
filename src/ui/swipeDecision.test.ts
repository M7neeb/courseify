import { test } from 'node:test';
import assert from 'node:assert/strict';
import { swipeDecision } from './swipeDecision.ts';

test('a swipe goes back past a third of the screen or with a quick flick', () => {
  assert.equal(swipeDecision(140, 600, 390), 'back');
  assert.equal(swipeDecision(100, 600, 390), 'stay');
  assert.equal(swipeDecision(60, 80, 390), 'back');
  assert.equal(swipeDecision(30, 20, 390), 'stay');
  assert.equal(swipeDecision(-50, 50, 390), 'stay');
  assert.equal(swipeDecision(0, 0, 390), 'stay');
});
