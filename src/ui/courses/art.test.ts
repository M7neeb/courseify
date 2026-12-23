import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CATALOG_INFO } from '../../core/catalogEntries.ts';
import { motifOf } from './art.ts';

test('every ready-made course has a picture that is not the plain book', () => {
  for (const c of CATALOG_INFO) assert.notEqual(motifOf(c), 'book', c.id);
});

test('other courses get one by subject, then by title', () => {
  const m = (title: string, subject?: string) => motifOf({ id: 'x', title, ...(subject ? { subject } : {}) });
  assert.equal(m('Networking basics', 'IT'), 'chip');
  assert.equal(m('Networking basics'), 'network');
  assert.equal(m('Alltag A1', 'Deutsch'), 'speech');
  assert.equal(m('Kurvendiskussion', 'Mathematik'), 'functions');
  assert.equal(m('Weimarer Republik', 'Geschichte'), 'globe');
  assert.equal(m('Mechanik', 'Physik'), 'atom');
  assert.equal(m('Sport/Gesundheitsförderung'), 'ball');
  assert.equal(m('Etwas ganz anderes'), 'book');
});
