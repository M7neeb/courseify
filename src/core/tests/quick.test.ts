import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seededRng } from '../drills.ts';
import { mergeIq, readIq } from '../iq/syncIq.ts';
import { median, sides, waitMs } from './reaction.ts';
import { SENTENCES } from './sentences.ts';
import { bestTyping, editDistance, longEnough, slowerThan, TYPING_SENTENCES, typingResult, typingSentences, type TypingRun } from './typing.ts';

test('every typing sentence has the shape the studies used', () => {
  for (const lang of ['en', 'de'] as const) {
    assert.equal(new Set(SENTENCES[lang]).size, 40);
    for (const s of SENTENCES[lang]) {
      assert.ok(s.length <= 70 && s.split(' ').length >= 3, s);
      assert.match(s, /^[\p{L} ,]+[.?]$/u);
    }
    assert.equal(new Set(typingSentences(lang, seededRng(1))).size, TYPING_SENTENCES);
  }
});

test('speed counts five characters as a word, errors count single changes', () => {
  assert.equal(editDistance('kitten', 'sitting'), 3);
  assert.equal(editDistance('', 'abc'), 3);
  const target = 'a'.repeat(50);
  assert.deepEqual(typingResult([{ target, typed: target, ms: 12_000 }]), { wpm: 50, errors: 0 });
  assert.deepEqual(typingResult([{ target, typed: 'a'.repeat(49) + 'b', ms: 12_000 }, { target, typed: target, ms: 6000 }]), { wpm: 75, errors: 1 });
  // What a phone does on its own is not a mistake.
  assert.equal(typingResult([{ target: "It's here.", typed: 'It\u2019s  here. ', ms: 1000 }]).errors, 0);
  assert.equal(longEnough(target, 'a'.repeat(39)), false);
  assert.equal(longEnough(target, 'a'.repeat(40)), true);
});

test('the comparison meets the points the papers print', () => {
  const near = (got: number, want: number) => assert.ok(Math.abs(got - want) <= 2, `${got} is not near ${want}`);
  near(slowerThan(26, 'keyboard'), 10);
  near(slowerThan(78, 'keyboard'), 90);
  near(slowerThan(43.98, 'touch'), 75);
  assert.equal(slowerThan(0, 'keyboard') <= 1, true);
  assert.equal(slowerThan(300, 'keyboard'), 99);
  let last = 0;
  for (let wpm = 0; wpm <= 160; wpm += 5) {
    const now = slowerThan(wpm, 'touch');
    assert.ok(now >= last && now <= 100);
    last = now;
  }
});

test('runs on a phone and on a keyboard have their own best', () => {
  const run = (id: string, on: TypingRun['on'], wpm: number): TypingRun => ({ id, on, wpm, at: '2026-12-22T00:00:00.000Z', lang: 'en', errors: 0 });
  const runs = [run('a', 'keyboard', 60), run('b', 'touch', 40), run('c', 'touch', 45)];
  assert.equal(bestTyping(runs, 'touch')?.id, 'c');
  assert.equal(bestTyping(runs, 'keyboard')?.id, 'a');
  assert.equal(bestTyping([], 'keyboard'), undefined);
});

test('the sides are balanced and never the same four times running', () => {
  for (let seed = 0; seed < 200; seed++) {
    const list = sides(20, seededRng(seed));
    assert.equal(list.filter((s) => s === 'left').length, 10);
    assert.doesNotMatch(list.map((s) => s[0]).join(''), /l{4}|r{4}/);
    const wait = waitMs(seededRng(seed));
    assert.ok(wait >= 1200 && wait <= 3500);
  }
});

test('the middle value ignores one slow try', () => {
  assert.equal(median([]), 0);
  assert.equal(median([300, 200, 5000]), 300);
  assert.equal(median([200, 301]), 251);
});

test('typing and reaction runs are read back and joined over devices', () => {
  const typing = { id: 't1', at: '2026-12-22T00:00:00.000Z', on: 'touch', lang: 'de', wpm: 41.2, errors: 1 };
  const reaction = { id: 'r1', at: '2026-12-22T00:00:00.000Z', simple: 260, side: 340, wrong: 1 };
  const read = readIq({ attempts: [], seen: [], typing: [typing, { id: 'x' }], reaction: [reaction, null] });
  assert.deepEqual([read.typing, read.reaction], [[typing], [reaction]]);
  const other = readIq({ attempts: [], seen: [], typing: [{ ...typing, id: 't2' }], reaction: [reaction] });
  const merged = mergeIq(read, other);
  assert.deepEqual(merged.typing?.map((r) => r.id), ['t1', 't2']);
  assert.equal(merged.reaction?.length, 1);
  assert.deepEqual(mergeIq(merged, other), merged);
});
