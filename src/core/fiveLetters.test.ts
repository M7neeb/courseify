import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  checkGuess,
  dailyWord,
  dayNumber,
  emptyFive,
  isOver,
  isWon,
  liveStreak,
  mergeFive,
  normalizeWord,
  readFive,
  recordFive,
  wordList,
  type FiveRound,
  type WordFile
} from './fiveLetters.ts';
import { emptyArcade, mergeArcade, readArcade } from './arcade.ts';
import { earnedAchievements } from './achievements.ts';

const file = (lang: string): WordFile => JSON.parse(readFileSync(new URL(`../assets/words/five-${lang}.json`, import.meta.url), 'utf8'));
const en = wordList(file('en'));
const de = wordList(file('de'));

test('the word lists hold five-letter words and accept every answer', () => {
  for (const list of [en, de]) {
    assert.ok(list.answers.length >= 300);
    assert.equal(new Set(list.answers).size, list.answers.length);
    for (const w of list.answers) {
      assert.match(w, /^[A-ZÄÖÜ]{5}$/);
      assert.ok(list.accepted.has(w));
    }
    for (const w of list.accepted) assert.match(w, /^[A-ZÄÖÜ]{5}$/, w);
  }
  assert.ok(en.accepted.size > 3000);
  assert.ok(de.accepted.size > 5000);
  assert.ok(de.answers.some((w) => /[ÄÖÜ]/.test(w)));
});

test('everyday guesses are accepted and nonsense is not', () => {
  for (const w of ['HOUSE', 'TRAIN', 'CRANE', 'SLATE', 'FRIES']) assert.equal(checkGuess(en, w), null, w);
  for (const w of ['HAUSE', 'TISCH', 'BLUME', 'HUNDE', 'GRÜNE']) assert.equal(checkGuess(de, w), null, w);
  assert.equal(checkGuess(en, 'XQZVB'), 'unknown');
  assert.equal(checkGuess(en, 'HOUS'), 'short');
  assert.equal(normalizeWord('grüße'), 'GRÜSSE');
});

test('the daily word is the same for a day and changes the next day', () => {
  assert.equal(dayNumber('2026-01-01'), 0);
  assert.equal(dayNumber('2026-12-10'), 343);
  assert.equal(dayNumber('2027-03-29') - dayNumber('2027-03-27'), 2); // across the clock change
  assert.equal(dailyWord(en, '2026-12-10'), dailyWord(en, '2026-12-10'));
  assert.notEqual(dailyWord(en, '2026-12-10'), dailyWord(en, '2026-12-11'));
  assert.ok(en.answers.includes(dailyWord(en, '2025-06-01')));
  // A run of days does not repeat a word.
  const days = Array.from({ length: 300 }, (_, i) => dailyWord(de, `2027-${String(1 + Math.floor(i / 28)).padStart(2, '0')}-${String(1 + (i % 28)).padStart(2, '0')}`));
  assert.equal(new Set(days).size, days.length);
});

const daily = (day: string, answer: string, guesses: string[], lang: 'en' | 'de' = 'en'): FiveRound => ({ lang, answer, guesses, day, at: `${day}T10:00:00Z` });

test('daily wins build a streak, a missed day or a loss ends it', () => {
  let r = emptyFive();
  r = recordFive(r, daily('2026-12-08', 'HOUSE', ['TRAIN', 'HOUSE']));
  r = recordFive(r, daily('2026-12-09', 'PLANT', ['PLANT']));
  assert.equal(r.stats.en.streak, 2);
  assert.deepEqual(r.stats.en.tries, [1, 1, 0, 0, 0, 0]);
  assert.equal(liveStreak(r.stats.en, '2026-12-10'), 2);
  assert.equal(liveStreak(r.stats.en, '2026-12-11'), 0);
  r = recordFive(r, daily('2026-12-11', 'CRANE', ['CRANE']));
  assert.equal(r.stats.en.streak, 1);
  assert.equal(r.stats.en.bestStreak, 2);
  const lost = daily('2026-12-12', 'CRANE', ['HOUSE', 'HOUSE', 'HOUSE', 'HOUSE', 'HOUSE', 'HOUSE']);
  assert.ok(isOver(lost) && !isWon(lost));
  r = recordFive(r, lost);
  assert.equal(r.stats.en.streak, 0);
  assert.equal(r.stats.en.played, 4);
  assert.equal(r.stats.en.won, 3);
  assert.equal(r.daily.en?.day, '2026-12-12');
  assert.equal(r.stats.de.played, 0);
});

test('practice rounds count apart from the daily word', () => {
  let r = emptyFive();
  r.practice = { lang: 'de', answer: 'TISCH', guesses: ['TISCH'], at: '2026-12-10T10:00:00Z' };
  r = recordFive(r, r.practice);
  assert.equal(r.practicePlayed, 1);
  assert.equal(r.practiceWon, 1);
  assert.equal(r.practice, undefined);
  assert.equal(r.stats.de.played, 0);
});

test('saved games survive a reload and broken ones are dropped', () => {
  let r = recordFive(emptyFive(), daily('2026-12-09', 'PLANT', ['PLANT']));
  r = { ...r, daily: { ...r.daily, de: daily('2026-12-10', 'TISCH', ['BLUME'], 'de') }, practice: { lang: 'en', answer: 'HOUSE', guesses: ['TRAIN'], at: 'x' }, lang: 'de' };
  assert.deepEqual(readFive(JSON.parse(JSON.stringify(r))), r);
  const broken = readFive({ stats: { en: { played: -3, won: 'a' } }, daily: { en: { lang: 'en', answer: 'toolong', guesses: [], day: '2026-12-10', at: 'x' } }, practice: { lang: 'fr' } });
  assert.deepEqual(broken, emptyFive());
  assert.equal(readFive('nope'), undefined);
});

test('two devices merge: the further daily round and the larger counts win', () => {
  const a = recordFive(emptyFive(), daily('2026-12-09', 'PLANT', ['PLANT']));
  const b = { ...emptyFive(), daily: { en: daily('2026-12-10', 'HOUSE', ['TRAIN']) } };
  const m = mergeFive(a, b)!;
  assert.equal(m.daily.en?.day, '2026-12-10');
  assert.equal(m.stats.en.won, 1);
  assert.equal(m.stats.en.streak, 1);
  const c = { ...emptyFive(), daily: { en: daily('2026-12-10', 'HOUSE', ['TRAIN', 'CRANE']) } };
  assert.deepEqual(mergeFive(b, c)!.daily.en?.guesses, ['TRAIN', 'CRANE']);
});

test('Five letters rides along in the games record and earns its achievements', () => {
  let five = emptyFive();
  for (let d = 1; d <= 7; d++) five = recordFive(five, daily(`2026-12-0${d}`, 'PLANT', ['PLANT']));
  const arc = { ...emptyArcade(), five };
  const back = readArcade(JSON.parse(JSON.stringify(arc)))!;
  assert.equal(back.five?.stats.en.bestStreak, 7);
  assert.equal(mergeArcade(emptyArcade(), arc)?.five?.stats.en.won, 7);
  const earned = earnedAchievements([], { endgames: {}, arcade: back });
  assert.ok(earned.has('five-first'));
  assert.ok(earned.has('five-week'));
});
