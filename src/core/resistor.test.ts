import { test } from 'node:test';
import assert from 'node:assert/strict';
import { seededRng } from './drills.ts';
import { allowedColors, bandsFor, ohmsText, parseOhms, readBands, resistorTask, valueLines, type Band } from './resistor.ts';

test('known resistors read right', () => {
  const read = (...b: Band[]) => readBands(b);
  assert.deepEqual(read('yellow', 'violet', 'red', 'gold'), { ohms: 4700, tolerance: 5 });
  assert.deepEqual(read('brown', 'black', 'black', 'silver'), { ohms: 10, tolerance: 10 });
  assert.deepEqual(read('red', 'red', 'gold', 'gold'), { ohms: 2.2, tolerance: 5 });
  assert.deepEqual(read('brown', 'black', 'black', 'brown', 'brown'), { ohms: 1000, tolerance: 1 });
  assert.deepEqual(read('orange', 'blue', 'white', 'orange', 'red'), { ohms: 369_000, tolerance: 2 });
  // Gold is no digit, white no tolerance.
  assert.equal(read('gold', 'red', 'red', 'gold'), null);
  assert.equal(read('red', 'red', 'red', 'white'), null);
  assert.equal(read('red', 'red', 'red'), null);
});

test('every task turns into bands and back, at every level', () => {
  for (const level of [1, 2, 3] as const) {
    for (let seed = 0; seed < 400; seed++) {
      const task = resistorTask(seededRng(seed), level);
      assert.deepEqual(readBands(task.bands), { ohms: task.ohms, tolerance: task.tolerance });
      assert.deepEqual(bandsFor(task.ohms, task.tolerance, task.bands.length === 5 ? 5 : 4), task.bands);
      task.bands.forEach((b, i) => assert.ok(allowedColors(task.bands.length, i).includes(b)));
      for (const lang of ['en', 'de']) assert.equal(parseOhms(ohmsText(task.ohms, lang), lang), task.ohms, ohmsText(task.ohms, lang));
    }
  }
});

test('values are understood the way people write them', () => {
  const ok: [string, string, number][] = [
    ['4700', 'en', 4700], ['4.7k', 'en', 4700], ['4,7 kΩ', 'de', 4700], ['4k7', 'de', 4700], ['4R7', 'en', 4.7], ['4700 Ohm', 'de', 4700],
    ['1M', 'en', 1_000_000], ['2,2 MΩ', 'de', 2_200_000], ['4.700', 'de', 4700], ['4,700', 'en', 4700], ['4.7', 'de', 4.7], ['0,47', 'de', 0.47], ['47 k ohm', 'en', 47_000], ['1M5', 'en', 1_500_000]
  ];
  for (const [text, lang, want] of ok) assert.equal(parseOhms(text, lang), want, text);
  for (const text of ['', 'k', 'abc', '4.7.2', '1m', '-5', '4k7k']) assert.equal(parseOhms(text, 'en'), null, text);
});

test('values are written with the fitting unit and decimal mark', () => {
  assert.equal(ohmsText(4700, 'de'), '4,7 kΩ');
  assert.equal(ohmsText(2.2, 'en'), '2.2 Ω');
  assert.equal(ohmsText(369_000, 'en'), '369 kΩ');
  assert.equal(ohmsText(1_020_000, 'de'), '1,02 MΩ');
});

test('the worked line multiplies out to the value', () => {
  assert.deepEqual(valueLines(['yellow', 'violet', 'red', 'gold']), { digits: '47', factor: 100 });
  assert.deepEqual(valueLines(['brown', 'black', 'black', 'gold', 'brown']), { digits: '100', factor: 0.1 });
});
