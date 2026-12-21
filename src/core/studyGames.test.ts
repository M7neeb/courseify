import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { blankOut, fitsHangman, fitsWordGuess, fitsWordSearch, lettersOf, studyTerms, termsFor, type StudyTerm } from './studyTerms.ts';
import {
  dealMemory,
  flipCard,
  hangmanMask,
  hangmanMisses,
  hangmanWon,
  hintLetter,
  keyMarks,
  keyboardRows,
  lineBetween,
  makeWordSearch,
  markGuess,
  memoryDone,
  memoryMiss,
  pairOf,
  seededRng,
  wordAt
} from './studyGames.ts';
import { emptyStudy, mergeStudy, readStudy, recordStudy } from './studyRecord.ts';
import { emptyArcade, mergeArcade, readArcade, recordMines } from './arcade.ts';
import { earnedAchievements } from './achievements.ts';
import type { Course } from './types.ts';

const term = (t: string, meaning = 'A meaning.'): StudyTerm => ({ id: t.toLowerCase(), term: t, meaning, clue: meaning, letters: lettersOf(t) });

const course: Course = {
  schemaVersion: 2,
  id: 'c',
  title: 'C',
  glossary: [{ term: 'Spannung', definition: 'Die Spannung treibt den Strom an.', i18n: { en: { term: 'Voltage', definition: 'Voltage pushes the current.' } } }],
  modules: [
    {
      id: 'm1',
      title: 'One',
      glossary: [
        { term: 'Widerstand', definition: 'Hemmt den **Strom**.', aliases: ['R'] },
        { term: 'Spannung', definition: 'Doppelt.' }
      ],
      lessons: [{ id: 'l1', title: 'L', blocks: [{ id: 'b', type: 'text', markdown: 'Der Widerstand und die Spannung.' }] }]
    },
    {
      id: 'm2',
      title: 'Two',
      lessons: [{ id: 'l2', title: 'L2', blocks: [{ id: 'f', type: 'flashcards', cards: [{ front: 'Leistung', back: 'Arbeit pro Zeit' }, { front: 'What is power?', back: 'P' }] }] }]
    }
  ]
};

// ---------- terms ----------

test('letters: capitals the German way, letters only', () => {
  assert.equal(lettersOf('ER-Modell'), 'ERMODELL');
  assert.equal(lettersOf('Maß'), 'MASS');
  assert.equal(lettersOf('Primärschlüssel'), 'PRIMÄRSCHLÜSSEL');
  assert.equal(lettersOf('absoluter Pfad'), 'ABSOLUTERPFAD');
});

test('a clue never shows the term itself', () => {
  assert.equal(blankOut('Die Spannung treibt den Strom.', ['Spannung']), 'Die ___ treibt den Strom.');
  // Whole words only: a short alias stays inside other words.
  assert.equal(blankOut('Rechnen mit R', ['R', 'Widerstand']), 'Rechnen mit R');
  assert.equal(blankOut('Rechnen mit Widerstand', ['R', 'Widerstand']), 'Rechnen mit ___');
});

test('study terms: each term once, plain meaning, blanked clue, lesson found', () => {
  const terms = studyTerms(course, 'de');
  assert.deepEqual(terms.map((t) => t.term), ['Spannung', 'Widerstand']);
  assert.equal(terms[0]!.clue, 'Die ___ treibt den Strom an.');
  assert.equal(terms[1]!.meaning, 'Hemmt den Strom.');
  assert.equal(terms[1]!.lessonId, 'l1');
  const en = studyTerms(course, 'en');
  assert.equal(en[0]!.term, 'Voltage');
  assert.equal(en[0]!.clue, '___ pushes the current.');
});

test('study terms of one unit; a unit without a glossary uses its term flashcards', () => {
  assert.deepEqual(studyTerms(course, 'de', 'm1').map((t) => t.term), ['Widerstand', 'Spannung']);
  assert.deepEqual(studyTerms(course, 'de', 'm2').map((t) => t.term), ['Leistung']);
});

test('which terms fit which game', () => {
  assert.ok(fitsWordSearch(term('Spannung')));
  assert.ok(!fitsWordSearch(term('PS/2')));
  assert.ok(!fitsWordSearch(term('Thermosublimationsdrucker')));
  assert.ok(fitsWordGuess(term('ER-Modell')));
  assert.ok(!fitsWordGuess(term('absoluter Pfad')));
  assert.ok(!fitsWordGuess(term('Bit')));
  assert.ok(!fitsWordGuess(term('Arbeitsstättenverordnung')));
  assert.ok(fitsHangman(term('Arbeitsstättenverordnung')));
  assert.ok(fitsHangman(term('absoluter Pfad')));
  assert.ok(fitsHangman(term('DPI')));
  assert.equal(termsFor('memory', [term('A'), term('Bit')]).length, 2);
});

test('every built-in course: terms have letters and clues, and none gives its own answer away', () => {
  for (const file of ['elektrotechnik-grundlagen', 'datenbanken-erm', 'softwareentwicklung-vorgehensmodelle-gui', 'hardware-datendarstellung']) {
    const c = JSON.parse(readFileSync(new URL(`../../courses/${file}.json`, import.meta.url), 'utf8')) as Course;
    for (const lang of ['de', 'en'] as const) {
      const terms = studyTerms(c, lang);
      assert.ok(terms.length >= 6, `${file} ${lang}`);
      for (const t of terms) {
        assert.ok(t.letters.length >= 2 && t.clue.length > 0);
        assert.ok(!new RegExp(`(?<![\\p{L}])${t.term.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\p{L}])`, 'iu').test(t.clue), `${file}: ${t.term} in "${t.clue}"`);
      }
      assert.ok(termsFor('wordsearch', terms).length >= 4, `${file} ${lang} word search`);
      assert.ok(termsFor('wordguess', terms).length >= 1, `${file} ${lang} word guess`);
    }
  }
});

// ---------- Memory ----------

test('memory: a match stays open, a miss shows both cards until the next tap', () => {
  let s = dealMemory(3, seededRng(4));
  assert.equal(s.order.length, 6);
  const partner = (card: number) => s.order.findIndex((v, i) => i !== card && v >> 1 === pairOf(s, card));
  const wrong = (card: number) => s.order.findIndex((v) => v >> 1 !== pairOf(s, card));
  const a = 0;
  s = flipCard(s, a);
  s = flipCard(s, a);
  assert.deepEqual(s.up, [a]);
  s = flipCard(s, wrong(a));
  assert.ok(memoryMiss(s));
  assert.equal(s.moves, 1);
  s = flipCard(s, a);
  assert.deepEqual(s.up, [a]);
  s = flipCard(s, partner(a));
  assert.deepEqual(s.matched, [pairOf(s, a)]);
  assert.equal(s.moves, 2);
  // A matched card can't be turned again.
  assert.equal(flipCard(s, a), s);
  for (let card = 0; card < 6; card++) {
    if (s.matched.includes(pairOf(s, card))) continue;
    s = flipCard(s, card);
    s = flipCard(s, partner(card));
  }
  assert.ok(memoryDone(s));
  assert.equal(s.moves, 4);
});

// ---------- Word search ----------

const words = ['Spannung', 'Widerstand', 'Leistung', 'Frequenz', 'Maß', 'Strom', 'Ader', 'Schutzleiter'].map((w) => term(w));

test('word search: every word is hidden in a straight line, the grid is full', () => {
  for (let seed = 1; seed <= 40; seed++) {
    const ws = makeWordSearch(words, seededRng(seed));
    assert.equal(ws.size, 12);
    assert.equal(ws.grid.length, 144);
    assert.ok(ws.grid.every((ch) => ch.length === 1));
    assert.equal(ws.placed.length, words.length, `seed ${seed}`);
    for (const p of ws.placed) {
      const t = words.find((w) => w.id === p.id)!;
      assert.equal(p.cells.map((c) => ws.grid[c]).join(''), t.letters);
      assert.deepEqual(lineBetween(ws.size, p.cells[0]!, p.cells.at(-1)!), p.cells);
    }
  }
});

test('word search: eight long words all find a place, whatever the seed', () => {
  // Eight words of 9 to 12 letters are the tightest round the game deals.
  const long = ['WIDERSTAND', 'KONDENSATOR', 'SPANNUNGEN', 'TRANSISTOR', 'LEISTUNGEN', 'MAGNETFELD', 'WECHSELSTROM', 'GENERATOR'].map((letters, i) => ({ ...words[0]!, id: `long-${i}`, letters }));
  for (let seed = 1; seed <= 400; seed++) assert.equal(makeWordSearch(long, seededRng(seed)).placed.length, 8, `seed ${seed}`);
});

test('word search: short words only make a 10 by 10 grid', () => {
  assert.equal(makeWordSearch(words.filter((w) => w.letters.length <= 10), seededRng(1)).size, 10);
});

test('word search: a line is found read either way, once', () => {
  const ws = makeWordSearch(words, seededRng(7));
  const p = ws.placed[0]!;
  const t = words.find((w) => w.id === p.id)!;
  assert.equal(wordAt(ws, p.cells, words, [])?.id, t.id);
  assert.equal(wordAt(ws, [...p.cells].reverse(), words, [])?.id, t.id);
  assert.equal(wordAt(ws, p.cells, words, [t.id]), undefined);
  assert.equal(wordAt(ws, p.cells.slice(0, 2), words, []), undefined);
});

test('lines: across, down and diagonal; anything else is not a line', () => {
  assert.deepEqual(lineBetween(10, 0, 3), [0, 1, 2, 3]);
  assert.deepEqual(lineBetween(10, 33, 3), [33, 23, 13, 3]);
  assert.deepEqual(lineBetween(10, 0, 22), [0, 11, 22]);
  assert.deepEqual(lineBetween(10, 9, 27), [9, 18, 27]);
  assert.equal(lineBetween(10, 0, 12), null);
});

// ---------- Word guess ----------

test('word guess: right place, wrong place, repeated letters counted', () => {
  assert.deepEqual(markGuess('STROM', 'STROM'), ['right', 'right', 'right', 'right', 'right']);
  assert.deepEqual(markGuess('STROM', 'MORST'), ['place', 'place', 'right', 'place', 'place']);
  // One E in the answer: only the first wrong E is marked.
  assert.deepEqual(markGuess('LEISTUNG', 'EEEEEEEE'), ['none', 'right', 'none', 'none', 'none', 'none', 'none', 'none']);
  assert.deepEqual(markGuess('ADER', 'EAAA'), ['place', 'place', 'none', 'none']);
  const keys = keyMarks('STROM', ['MASTS', 'STROM']);
  assert.equal(keys.get('S'), 'right');
  assert.equal(keys.get('A'), 'none');
});

test('keyboard: umlauts on German courses, and any letter the answer needs', () => {
  assert.ok(keyboardRows('de').flat().includes('Ä'));
  assert.ok(!keyboardRows('en').flat().includes('Ä'));
  assert.ok(keyboardRows('en', 'MÜLL').flat().includes('Ü'));
});

// ---------- Hangman ----------

test('hangman: letters open as guessed, other signs show from the start', () => {
  assert.deepEqual(hangmanMask('ER-Modell 2', []), [null, null, '-', null, null, null, null, null, null, ' ', '2']);
  assert.deepEqual(hangmanMask('Maß', ['S', 'M']), ['M', null, 'ß']);
  assert.ok(hangmanWon('Maß', ['M', 'A', 'S']));
  assert.equal(hangmanMisses('MASS', ['M', 'X', 'Q']), 2);
  assert.equal(hintLetter('MASS', ['M', 'A'], () => 0), 'S');
  assert.equal(hintLetter('MASS', ['M', 'A', 'S']), undefined);
});

// ---------- record ----------

test('records: help rounds only count as played; streaks break on a loss', () => {
  let r = emptyStudy();
  r = recordStudy(r, 'wordguess', { won: true, help: false, ms: 1 }).next;
  r = recordStudy(r, 'wordguess', { won: true, help: false, ms: 1 }).next;
  r = recordStudy(r, 'wordguess', { won: true, help: true, ms: 1 }).next;
  assert.deepEqual([r.wordguess.played, r.wordguess.won, r.wordguess.streak, r.wordguess.bestStreak], [3, 2, 2, 2]);
  r = recordStudy(r, 'wordguess', { won: false, help: false, ms: 1 }).next;
  assert.deepEqual([r.wordguess.streak, r.wordguess.bestStreak], [0, 2]);
});

test('records: Memory best is fewest moves then time, full rounds only; word search best is time', () => {
  let r = emptyStudy();
  let res = recordStudy(r, 'memory', { won: true, help: false, ms: 9000, moves: 10, full: false });
  assert.equal(res.newBest, false);
  res = recordStudy(res.next, 'memory', { won: true, help: false, ms: 9000, moves: 10, full: true });
  assert.ok(res.newBest);
  res = recordStudy(res.next, 'memory', { won: true, help: false, ms: 5000, moves: 12, full: true });
  assert.equal(res.newBest, false);
  res = recordStudy(res.next, 'memory', { won: true, help: false, ms: 8000, moves: 10, full: true });
  assert.ok(res.newBest);
  assert.deepEqual([res.next.memory.bestMoves, res.next.memory.bestMs], [10, 8000]);
  r = recordStudy(res.next, 'wordsearch', { won: true, help: true, ms: 100, full: true }).next;
  assert.equal(r.wordsearch.bestMs, undefined);
  r = recordStudy(r, 'wordsearch', { won: true, help: false, ms: 60000, full: true }).next;
  assert.equal(r.wordsearch.bestMs, 60000);
});

test('records: an unfinished round is saved, read back the same, and finishing clears it', () => {
  const ws = makeWordSearch(words, seededRng(2));
  const r = emptyStudy();
  r.course = 'c';
  r.wordsearch.current = { courseId: 'c', terms: words, help: false, ms: 1200, at: '2026-12-10T10:00:00Z', search: { ...ws, found: [ws.placed[0]!.id] } };
  r.memory.current = { courseId: 'c', moduleId: 'm1', terms: words.slice(0, 2), help: true, ms: 0, at: 'x', memory: { order: [3, 0, 2, 1], matched: [1], up: [0], moves: 2 } };
  r.wordguess.current = { courseId: 'c', terms: [words[0]!], help: false, ms: 0, at: 'x', guesses: ['SPANNUNG'], hints: [2] };
  r.hangman.current = { courseId: 'c', terms: [words[1]!], help: false, ms: 0, at: 'x', tried: ['E', 'A'] };
  const back = readStudy(JSON.parse(JSON.stringify(r)));
  assert.deepEqual(back, r);
  assert.equal(recordStudy(r, 'hangman', { won: true, help: false, ms: 1 }).next.hangman.current, undefined);
});

test('records: broken saved rounds are dropped, not fatal', () => {
  const back = readStudy({ memory: { played: 3, current: { courseId: 'c', at: 'x', terms: [{ id: 'a' }] } }, wordguess: { current: { courseId: 'c', at: 'x', terms: [words[0]], guesses: ['AB'] } } });
  assert.equal(back?.memory.played, 3);
  assert.equal(back?.memory.current, undefined);
  assert.equal(back?.wordguess.current, undefined);
  assert.equal(readStudy(null), undefined);
});

test('records: two devices merge to the most played and the best results', () => {
  const a = emptyStudy();
  a.memory = { played: 5, won: 4, streak: 0, bestStreak: 0, bestMoves: 9, bestMs: 50000 };
  a.wordguess = { played: 10, won: 8, streak: 3, bestStreak: 6 };
  a.wordsearch = { played: 1, won: 1, streak: 1, bestStreak: 1, bestMs: 90000 };
  const b = emptyStudy();
  b.memory = { played: 2, won: 2, streak: 0, bestStreak: 0, bestMoves: 9, bestMs: 40000 };
  b.wordguess = { played: 4, won: 4, streak: 4, bestStreak: 4 };
  b.wordsearch = { played: 2, won: 2, streak: 2, bestStreak: 2, bestMs: 70000 };
  b.course = 'x';
  const m = mergeStudy(a, b)!;
  assert.deepEqual([m.memory.played, m.memory.bestMoves, m.memory.bestMs], [5, 9, 40000]);
  assert.deepEqual([m.wordguess.played, m.wordguess.streak, m.wordguess.bestStreak], [10, 3, 6]);
  assert.equal(m.wordsearch.bestMs, 70000);
  assert.equal(m.course, 'x');
  // The merge is the same both ways round for everything but the course.
  const back = mergeStudy(b, a)!;
  assert.deepEqual({ ...back, course: 'x' }, m);
});

test('the games record keeps study results through other games, saving and sync', () => {
  let arc = emptyArcade();
  arc.study = recordStudy(emptyStudy(), 'memory', { won: true, help: false, ms: 1, moves: 6, full: true }).next;
  arc = recordMines(arc, 'easy', true, 1000, false).next;
  assert.equal(arc.study?.memory.won, 1);
  assert.deepEqual(readArcade(JSON.parse(JSON.stringify(arc)))?.study, arc.study);
  assert.equal(mergeArcade(arc, emptyArcade())?.study?.memory.won, 1);
  assert.equal(mergeArcade(emptyArcade(), arc)?.study?.memory.bestMoves, 6);
});

test('study achievements come from help-free results only', () => {
  const arc = emptyArcade();
  let st = emptyStudy();
  for (let i = 0; i < 12; i++) st = recordStudy(st, 'hangman', { won: true, help: true, ms: 1 }).next;
  for (let i = 0; i < 5; i++) st = recordStudy(st, 'wordguess', { won: true, help: false, ms: 1 }).next;
  st = recordStudy(st, 'memory', { won: true, help: false, ms: 1, moves: 8, full: false }).next;
  arc.study = st;
  const earned = earnedAchievements([], { endgames: {}, arcade: arc });
  assert.ok(earned.has('memory-first'));
  assert.ok(earned.has('guess-streak-5'));
  assert.ok(!earned.has('hangman-10'));
  assert.ok(!earned.has('words-first'));
});
