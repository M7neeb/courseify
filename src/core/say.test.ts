import { test } from 'node:test';
import assert from 'node:assert/strict';
import { courseVoice, isAllTaught, lineParts, rankVoices, rightSentence, sayAll, secondVoice, sayRuns, spoken, dialogueLines } from './say.ts';
import type { Course, Question } from './types.ts';

const says = (text: string) => sayRuns(text).map((r) => r.say);
const q = (over: Partial<Question>): Question => ({ id: 'q', kind: 'short-answer', prompt: '', ...over });

test('German stretches are found in Urdu text, the Urdu is never handed to the voice', () => {
  assert.deepEqual(says('صبح کو \u2066Guten Morgen!\u2069 کہیں، شام کو \u2066Guten Abend\u2069۔'), ['Guten Morgen!', 'Guten Abend']);
  assert.deepEqual(says('Bis später! / Bis morgen!'), ['Bis später!', 'Bis morgen!']);
  assert.deepEqual(says('gehen → ging'), ['gehen', 'ging']);
  assert.deepEqual(says('Ali: Guten Tag!'), ['Ali', 'Guten Tag!']);
  assert.deepEqual(says('صرف اردو'), []);
});

test('endings, bare consonants and codes are left alone, single letters and abbreviations are said', () => {
  assert.deepEqual(says('-en اور -n'), []);
  assert.deepEqual(says('sch = ش'), []);
  assert.deepEqual(says('E = اے'), ['E']);
  assert.deepEqual(says('DTZ کا امتحان'), ['DTZ']);
});

test('a run points at its own place in the text', () => {
  const text = 'کہیں Guten Tag, Frau Khan. پھر';
  const [run] = sayRuns(text);
  assert.equal(text.slice(run!.start, run!.end), 'Guten Tag, Frau Khan.');
});

test('a gap is a pause, a plural ending is not read', () => {
  assert.equal(spoken('Ich ___ aus Pakistan.'), 'Ich … aus Pakistan.');
  assert.equal(sayAll('der Tisch, -e'), 'der Tisch');
  assert.equal(sayAll('**die Frau** → die Frauen'), 'die Frau, die Frauen');
  assert.equal(sayAll('صبح بخیر'), '');
});

test('an answered question gives its whole right sentence', () => {
  assert.equal(rightSentence(q({ kind: 'fill-blank', prompt: 'خالی جگہ بھریں:\nIch ___ aus Pakistan.', answer: ['komme'] })), 'Ich komme aus Pakistan.');
  assert.equal(rightSentence(q({ kind: 'fill-blank', prompt: 'Ich ___ um 7 ___.', answer: ['stehe, auf'] })), 'Ich stehe um 7 auf.');
  assert.equal(rightSentence(q({ kind: 'fill-blank', prompt: 'Ich ___ um 7 ___.', answer: ['stehe'] })), '');
  assert.equal(rightSentence(q({ kind: 'multiple-choice', options: ['صبح', 'Guten Tag!'], answer: 1 })), 'Guten Tag!');
  assert.equal(rightSentence(q({ kind: 'multiple-choice', options: ['صبح', 'Guten Tag!'], answer: 0 })), '');
  assert.equal(rightSentence(q({ kind: 'ordering', items: ['Ich', 'komme', 'morgen.'] })), 'Ich komme morgen.');
  assert.equal(rightSentence(q({ say: 'Wo ist der Bahnhof?', answer: 'x' })), 'Wo ist der Bahnhof?');
  assert.equal(rightSentence(q({ kind: 'true-false', answer: true })), '');
});

test('an option counts as German only when all of it is', () => {
  assert.equal(isAllTaught('Guten Tag!'), true);
  assert.equal(isAllTaught('Guten Tag = سلام'), false);
  assert.equal(isAllTaught('12'), false);
});

test('bold and code are cut out, lone stars stay', () => {
  assert.deepEqual(lineParts('**v = ف** اور `x`').map((p) => [p.text, p.bold, p.code]), [['v = ف', true, false], [' اور ', false, false], ['x', false, true]]);
  assert.deepEqual(lineParts('2 ** 3 ** 4').map((p) => p.text), ['2 ** 3 ** 4']);
  assert.deepEqual(lineParts('`a**b**`').map((p) => [p.text, p.code]), [['a**b**', true]]);
});

test('formulas in a line are found, prices are not', () => {
  const parts = (text: string) => lineParts(text).map((p) => [p.text, p.tex ?? (p.bold ? 'bold' : p.code ? 'code' : '')]);
  assert.deepEqual(parts('**Merke:** $U = R \\cdot I$, also $$\\frac{4}{3}$$'), [['Merke:', 'bold'], [' ', ''], ['U = R \\cdot I', 'inline'], [', also ', ''], ['\\frac{4}{3}', 'display']]);
  assert.deepEqual(parts('**Das $U$**'), [['Das ', 'bold'], ['U', 'inline']]);
  assert.deepEqual(parts('It costs $5 and then $10.'), [['It costs $5 and then $10.', '']]);
  assert.deepEqual(parts('`$x$` and \\(y\\)'), [['$x$', 'code'], [' and ', ''], ['y', 'inline']]);
});

test('a real voice comes before the novelty ones, and the better recording first', () => {
  const voices = [
    { name: 'Eddy (German (Germany))', lang: 'de-DE', localService: true },
    { name: 'Anna', lang: 'de-DE', localService: true },
    { name: 'Anna (Enhanced)', lang: 'de_DE', localService: true },
    { name: 'Laura', lang: 'de-AT', localService: true },
    { name: 'Samantha', lang: 'en-US', localService: true }
  ];
  assert.deepEqual(rankVoices(voices, 'de-DE').map((v) => v.name), ['Anna (Enhanced)', 'Anna', 'Laura', 'Eddy (German (Germany))']);
  assert.deepEqual(rankVoices(voices, 'fr-FR'), []);
  // The second speaker is another person, not Anna in a better recording and not a novelty voice.
  assert.equal(secondVoice(rankVoices(voices, 'de-DE'))?.name, 'Laura');
  assert.equal(secondVoice(rankVoices(voices.slice(0, 3), 'de-DE')), undefined);
});

test('only a course that names a voice speaks, and words in running text only when the scripts differ', () => {
  const course = (over: Partial<Course>): Course => ({ schemaVersion: 2, id: 'c', title: 'Deutsch', modules: [], ...over });
  assert.equal(courseVoice(course({})), null);
  assert.equal(courseVoice(course({ voice: 'not a tag!' })), null);
  assert.deepEqual(courseVoice(course({ voice: 'de-DE' })), { lang: 'de-DE', inline: false });
  assert.deepEqual(courseVoice(course({ voice: 'de-DE', title: 'جرمن A1' })), { lang: 'de-DE', inline: true });
});

test('dialogue lines without a text are left out', () => {
  assert.deepEqual(dialogueLines([{ who: 'Ali', text: 'Hallo!', translation: 'ہیلو' }, { who: 'B' }, null, { text: 'Ja.' }]), [
    { who: 'Ali', text: 'Hallo!', translation: 'ہیلو' },
    { who: '', text: 'Ja.' }
  ]);
  assert.deepEqual(dialogueLines('x'), []);
});
