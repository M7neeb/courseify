import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { decompress } from 'fzstd';
import { courseNotes, deckTitle, fieldHtml, htmlToText, notesToTerms, readApkg, readZip, writeApkg, writeZip, type SqlJs } from './anki.ts';
import type { Course } from './types.ts';

// sql-wasm.js is a CommonJS file inside an ES module package, so it is loaded by hand.
const require = createRequire(import.meta.url);
const sqlFile = new URL('../../public/sql/sql-wasm.js', import.meta.url);
const holder: { exports: unknown } = { exports: {} };
new Function('module', 'exports', 'require', '__dirname', readFileSync(sqlFile, 'utf8'))(holder, holder.exports, require, new URL('.', sqlFile).pathname);
const initSqlJs = holder.exports as (o: { locateFile: (f: string) => string }) => Promise<SqlJs>;
const sql = () => initSqlJs({ locateFile: (f) => new URL(`../../public/sql/${f}`, import.meta.url).pathname });
const fixture = (name: string) => new Uint8Array(readFileSync(new URL(`../../tests/fixtures/anki/${name}`, import.meta.url)));

// Both fixtures were exported by Anki itself: six Basic notes (one with HTML, one with a picture)
// and a cloze note, in the deck "Elektrotechnik::Grundlagen".
for (const name of ['old-format.apkg', 'new-format.apkg']) {
  test(`reads a real Anki deck (${name})`, async () => {
    const deck = await readApkg(fixture(name), await sql(), decompress);
    assert.equal(deck.title, 'Elektrotechnik: Grundlagen');
    assert.equal(deck.terms.length, 6);
    assert.equal(deck.cloze, 1);
    assert.deepEqual(deck.terms[0], { term: 'Ohm', meaning: 'Einheit des elektrischen Widerstands' });
    assert.equal(deck.terms.find((t) => t.term === 'Watt')?.meaning, 'Einheit der Leistung P = U · I');
    assert.equal(deck.terms.find((t) => t.term === 'Henry')?.meaning, 'Einheit der Induktivität');
  });
}

test('HTML from Anki fields becomes plain text', () => {
  assert.equal(htmlToText('A<br>B&nbsp;&amp;&#252;&#x41; <i>c</i> [sound:x.mp3]'), 'A B &üA c');
  assert.equal(deckTitle('A\x1fB'), 'A: B');
});

test('cloze, empty and repeated notes are counted, not turned into terms', () => {
  const r = notesToTerms(['a\x1fb', 'A\x1fc', '{{c1::x}}\x1f', '<img src="p.png">\x1fd']);
  assert.deepEqual(r.terms, [{ term: 'a', meaning: 'b' }]);
  assert.deepEqual([r.cloze, r.empty, r.duplicates], [1, 1, ['A']]);
});

test('a zip written here reads back the same', async () => {
  const files = await readZip(writeZip([['a.txt', new TextEncoder().encode('hello')], ['b', new Uint8Array([0, 1, 2])]]));
  assert.equal(new TextDecoder().decode(files.get('a.txt')), 'hello');
  assert.deepEqual([...files.get('b')!], [0, 1, 2]);
});

const course = {
  schemaVersion: 2,
  id: 'et',
  title: 'ET',
  modules: [
    {
      id: 'm',
      title: 'M',
      lessons: [
        {
          id: 'l',
          title: 'L',
          blocks: [
            { id: 'f', type: 'flashcards', cards: [{ front: 'Ohm', back: 'Widerstand' }], i18n: { de: { cards: [{ front: 'Ohm', back: 'Widerstand (de)' }] } } },
            {
              id: 'q',
              type: 'quiz',
              questions: [
                { id: 'q1', kind: 'multiple-choice', prompt: 'Unit of voltage?', options: ['Volt', 'Watt'], answer: 0, explanation: 'U in V.' },
                { id: 'q2', kind: 'true-false', prompt: 'P = U * I', answer: true },
                { id: 'q3', kind: 'matching', prompt: 'Match', pairs: [] },
                { id: 'q4', kind: 'short-answer', prompt: 'Unit of <current>?', answer: ['Ampere', 'A'] }
              ]
            }
          ]
        }
      ]
    }
  ]
} as unknown as Course;

test('a course becomes Anki notes: flashcards and one-line answers, HTML escaped', () => {
  const notes = courseNotes(course, 'de');
  assert.deepEqual(notes.map((n) => n.front), ['Ohm', 'Unit of voltage?', 'P = U * I', 'Unit of &lt;current&gt;?']);
  assert.equal(notes[0].back, 'Widerstand (de)');
  assert.equal(notes[1].back, 'Volt<br><br>U in V.');
  assert.equal(notes[2].back, 'Wahr');
});

test('an exported deck reads back as the same cards', async () => {
  const SQL = await sql();
  const apkg = writeApkg(course, 'en', 'Elektrotechnik', SQL, new Date('2026-12-15T10:00:00Z'))!;
  const deck = await readApkg(apkg, SQL, decompress);
  assert.equal(deck.title, 'Elektrotechnik');
  assert.deepEqual(deck.terms.map((t) => t.term), ['Ohm', 'Unit of voltage?', 'P = U * I', 'Unit of <current>?']);
  assert.equal(writeApkg({ ...course, modules: [] }, 'en', 'x', SQL), null);
});

test('Markdown and formulas become what Anki shows', () => {
  assert.equal(fieldHtml('**Ohm**: $R = U / I$'), '<strong>Ohm</strong>: \\(R = U / I\\)');
  assert.equal(fieldHtml('a\n$$x^2$$'), 'a<br>\\[x^2\\]');
  assert.equal(fieldHtml('<script>'), '&lt;script&gt;');
});
