import { test } from 'node:test';
import assert from 'node:assert/strict';
import { lastSeen, newsRead, passNews, readVersion, startNews, takeRead } from './newsSeen.ts';
import { MemoryStore } from './shared.ts';
import { BEFORE_NEWS, VERSION } from './version.ts';

const fresh = (seen?: string) => {
  const store = new MemoryStore();
  if (seen) store.setItem('courseify.newsSeen', seen);
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: store });
};

test('on a first visit nothing is new, and other devices are not told it was read', () => {
  fresh();
  startNews(true);
  assert.equal(lastSeen(), VERSION);
  assert.equal(readVersion(), '');
});

test('who used the app before the page existed sees what came after', () => {
  fresh();
  startNews(false);
  assert.equal(lastSeen(), BEFORE_NEWS);
});

test('the version last seen is kept until the page was open', () => {
  fresh('1.99.0');
  startNews(false);
  assert.equal(lastSeen(), '1.99.0');
  newsRead();
  assert.equal(lastSeen(), VERSION);
  assert.equal(readVersion(), VERSION);
});

test('read on another device counts here too, and an older note never takes it back', () => {
  fresh('1.99.0');
  takeRead('1.105.0');
  assert.equal(lastSeen(), '1.105.0');
  takeRead('1.101.0');
  takeRead('');
  assert.equal(lastSeen(), '1.105.0');
});

test('an older app after a newer one does not forget', () => {
  fresh('99.0.0');
  passNews();
  assert.equal(lastSeen(), '99.0.0');
});

test('where nothing can be stored, nothing shows by itself', () => {
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get: () => { throw new Error('blocked'); } });
  startNews(false);
  assert.equal(lastSeen(), VERSION);
});
