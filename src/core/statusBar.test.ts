import { test } from 'node:test';
import assert from 'node:assert/strict';
import { needsDarkStrip } from './statusBar.ts';

test('light headers get a dark strip behind the clock, dark ones do not', () => {
  assert.equal(needsDarkStrip('#ffffff'), true);
  assert.equal(needsDarkStrip('#f3eee3'), true);
  assert.equal(needsDarkStrip('#fff'), true);
  assert.equal(needsDarkStrip('#1f1e1b'), false);
  assert.equal(needsDarkStrip('#0d4f5c'), false);
  assert.equal(needsDarkStrip('#262421'), false);
  assert.equal(needsDarkStrip(''), false);
  assert.equal(needsDarkStrip('rgb(1,2,3)'), false);
});
