import { test } from 'node:test';
import assert from 'node:assert/strict';
import { goalTopic, testScope } from './examScope.ts';
import { fileKey, goalsIn, isScan, linesOf, MAX_TEXT, putSheet, readingOfOpenOffice, readingOfPages, readingOfSlides, readingOfText, readingOfWord, readSheets, sheetMaterial, type Line, type Piece, type Sheet } from './sheets.ts';

const piece = (text: string, x: number, y: number, more: Partial<Piece> = {}): Piece => ({ text, x, y, width: text.length * 5, size: 11, ...more });
const line = (text: string, size = 11): Line => ({ text, size });
const sheet = (name: string, more: Partial<Sheet> = {}): Sheet => ({ id: name, name, subject: 'ET', day: '2027-01-10', pages: 1, text: 'x', heads: [], goals: [], ...more });

test('pieces of a PDF become lines: words are joined, gaps are spaces, an index stays in its line', () => {
  const got = linesOf([piece('Span', 0, 700), piece('nung', 20, 700), piece('U', 45, 700), piece('1', 50, 697, { size: 7 }), piece('= 5 V', 60, 700, { last: true }), piece('Nächste', 0, 685), piece('Zeile', 40, 685), piece('Titel', 0, 650, { size: 18 })]);
  assert.deepEqual(got.map((l) => l.text), ['Spannung U1 = 5 V', 'Nächste Zeile', 'Titel']);
  assert.equal(got[2]!.size, 18);
  // A second column starts at the top again.
  assert.deepEqual(linesOf([piece('links', 0, 100), piece('rechts', 300, 700)]).map((l) => l.text), ['links', 'rechts']);
});

test('headings are what is bigger; what stands on every page, forms and "Merke" are none', () => {
  const page = (n: number, ...lines: Line[]) => [line('Berufskolleg Nord, ET', 9), ...lines, line(`Seite ${n} von 3`, 9)];
  const r = readingOfPages([
    page(1, line('Name: ______ Datum: ______', 14), line('Der Kondensator', 18), line('Ein Kondensator speichert Ladung und wird in vielen Schal-'), line('tungen gebraucht, zum Beispiel in Netzteilen.')),
    page(2, line('Laden und Entladen', 14), line('Beim Laden steigt die Spannung erst schnell und dann langsam.'), line('Merke', 14), line('Nach fünf Zeitkonstanten ist er voll und es fließt kein Strom.')),
    page(3, line('Reihenschaltung von', 14), line('mehreren Kondensatoren', 14), line('Die Gesamtkapazität wird dabei kleiner als die kleinste einzelne.'))
  ]);
  assert.deepEqual(r.heads, ['Der Kondensator', 'Laden und Entladen', 'Reihenschaltung von mehreren Kondensatoren']);
  assert.match(r.text, /^\[p\. 1\]\n/);
  assert.match(r.text, /in vielen Schaltungen gebraucht/);
  assert.match(r.text, /\[p\. 3\]/);
  assert.doesNotMatch(r.text, /Berufskolleg|Seite 2/);
  assert.equal(r.pages, 3);
});

test('without bigger letters the first line that can be one is the heading; a scan has hardly any text', () => {
  assert.deepEqual(readingOfPages([[line('Klasse: ___'), line('Ohmsches Gesetz'), line('Der Strom ist proportional zur Spannung.')]]).heads, ['Ohmsches Gesetz']);
  assert.ok(isScan(readingOfPages([[], [line('scan 2')]])));
  assert.ok(!isScan(readingOfPages([[line('Der Strom ist proportional zur Spannung.')]])));
  assert.deepEqual(readingOfPages([]), { pages: 0, text: '', heads: [], goals: [] });
});

test('learning goals: "Ich kann", points under a heading, and goals that run over two lines', () => {
  assert.deepEqual(goalsIn('Ich kann die Zeitkonstante berechnen.\n☐ Ich kann die Ladekurve eines Kondensators\nzeichnen und erklären.\nIch habe das gemacht.'), ['die Zeitkonstante berechnen', 'die Ladekurve eines Kondensators zeichnen und erklären']);
  assert.deepEqual(goalsIn('Lernziele:\n- Subnetzmaske bestimmen\n- Broadcast berechnen\nUnd jetzt geht es los mit dem Text.\n- kein Ziel'), ['Subnetzmaske bestimmen', 'Broadcast berechnen']);
  assert.deepEqual(goalsIn('Das musst du für die Klausur können:\nOhmsches Gesetz\nLeistung\nViel Erfolg!'), ['Ohmsches Gesetz', 'Leistung']);
  assert.deepEqual(goalsIn('Ein Text ohne Ziele.\n- ein Punkt'), []);
  for (const [goal, topic] of [['die Zeitkonstante berechnen', 'Zeitkonstante'], ['die Ladekurve eines Kondensators zeichnen und erklären', 'Ladekurve eines Kondensators'], ['den Ersatzwiderstand bestimmen, wenn mehrere Widerstände parallel liegen', 'Ersatzwiderstand'], ['erklären', null]] as const) assert.equal(goalTopic(goal), topic, goal);
});

test('Word, slides, OpenDocument and plain text', () => {
  const p = (text: string, props = '') => `<w:p><w:pPr>${props}</w:pPr><w:r><w:t xml:space="preserve">${text}</w:t></w:r></w:p>`;
  const styles = '<w:style w:type="paragraph" w:styleId="berschrift1"><w:name w:val="heading 1"/></w:style>';
  const word = readingOfWord(p('Der Kaufvertrag', '<w:pStyle w:val="berschrift1"/>') + p('Angebot &amp; Annahme') + p('Lernziele') + p('Rechte des Käufers nennen', '<w:numPr></w:numPr>') + '<w:p><w:r><w:t>Preis</w:t><w:tab/><w:t>5 €</w:t></w:r></w:p>', styles);
  assert.deepEqual([word.heads, word.goals], [['Der Kaufvertrag'], ['Rechte des Käufers nennen']]);
  assert.match(word.text, /Angebot & Annahme\n[\s\S]*Preis 5 €$/);
  assert.deepEqual(readingOfWord(`<w:p><w:r><w:rPr><w:sz w:val="36"/></w:rPr><w:t>Groß</w:t></w:r></w:p>${p('klein')}`).heads, ['Groß']);
  const slide = (title: string, text: string) => `<p:sp><p:nvPr><p:ph type="title"/></p:nvPr><a:p><a:r><a:t>${title}</a:t></a:r></a:p></p:sp><p:sp><a:p><a:r><a:t>${text}</a:t></a:r></a:p></p:sp>`;
  const slides = readingOfSlides([slide('OSI-Modell', 'Sieben Schichten'), slide('Router', 'Schicht 3')]);
  assert.deepEqual([slides.heads, slides.pages, slides.text], [['OSI-Modell', 'Router'], 2, '[p. 1]\nOSI-Modell\nSieben Schichten\n\n[p. 2]\nRouter\nSchicht 3']);
  assert.deepEqual(readingOfOpenOffice('<text:h text:style-name="a">Fotosynthese</text:h><text:p>Licht<text:s/>und <text:span>Wasser</text:span></text:p>'), { pages: 1, text: 'Fotosynthese\nLicht und Wasser', heads: ['Fotosynthese'], goals: [] });
  assert.deepEqual(readingOfText('# Drama\r\nText.\r\n\r\nDie Figuren\r\nFaust und Mephisto reden.').heads, ['Drama', 'Die Figuren']);
});

test('worksheets bring topics to a test: goals, headings, and what they go on about', () => {
  const at = '2027-01-01T10:00:00.000Z';
  const exam = { id: 't', kind: 'test' as const, subject: 'ET', text: 'Klausur', due: '2027-01-20', createdAt: at, changedAt: at };
  const run = (sheets: Sheet[], more = {}) => testScope({ test: exam, tasks: [], notes: [], news: [], rooms: [], lessons: [], pages: [], courses: [], sheets, ...more });
  const one = sheet('AB_4_Kondensator (1).pdf', { test: 't', heads: ['Aufgabe 1', 'Laden und Entladen'], goals: ['die Zeitkonstante berechnen'], text: 'Spule Spulen spule' });
  const s = run([one], { notes: [{ id: 'n', subject: 'ET', text: 'Spule', date: '2027-01-10', createdAt: at, changedAt: at }] });
  assert.deepEqual(s.topics.map((x) => x.name).sort(), ['Kondensator', 'Laden und Entladen', 'Spule', 'Zeitkonstante']);
  assert.ok(s.topics.every((x) => x.sure === 'likely'), JSON.stringify(s.topics));
  assert.deepEqual(s.sheets, [one.id]);
  assert.deepEqual(s.read.find((x) => x.from === 'sheet'), { from: 'sheet', n: 1 });
  // Picked for another test, for another subject, or before the last test: not for this one.
  const other = { ...exam, id: 'u', text: 'Test', due: '2027-01-25' };
  assert.deepEqual(run([sheet('a.pdf', { test: 'u' })], { tasks: [other] }).sheets, []);
  assert.deepEqual(run([sheet('b.pdf', { subject: 'Deutsch' }), sheet('c.pdf', { day: '2026-01-10' })]).sheets, []);
  // The test it was picked for is gone, for example because the school's app gave it a new id.
  assert.deepEqual(run([sheet('d.pdf', { test: 'gone' })]).sheets, ['d.pdf']);
});

test('the list on the device: read back, replaced by the same file, and cut to what a chat takes', () => {
  const s = sheet('AB 1.pdf');
  assert.deepEqual(readSheets(JSON.parse(JSON.stringify([s, null, { id: 'x' }, { ...s, day: 'gestern' }]))), [s]);
  assert.equal(readSheets([{ ...s, text: 'a'.repeat(MAX_TEXT + 5) }])[0]!.text.length, MAX_TEXT);
  assert.equal(fileKey('AB_4 Kondensator.pdf'), fileKey('AB 4 kondensator (1).PDF'));
  assert.deepEqual(putSheet([s, sheet('B.pdf')], { ...sheet('ab_1 (2).pdf'), text: 'neu' }).map((x) => x.name), ['B.pdf', 'ab_1 (2).pdf']);
  assert.equal(putSheet([s], sheet('AB 1.pdf', { subject: 'Deutsch' })).length, 2);
  assert.deepEqual(sheetMaterial([s], 100), { text: '=== AB 1.pdf ===\nx', cut: false });
  const { text, cut } = sheetMaterial([sheet('lang', { text: 'wort '.repeat(400) }), sheet('kurz', { text: 'kurzer Text' })], 500);
  assert.ok(cut && text.length < 600 && text.includes('kurzer Text') && text.indexOf('lang') < text.indexOf('kurz'));
  assert.deepEqual(sheetMaterial([], 100), { text: '', cut: false });
});
