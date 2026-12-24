// Dictation: the app says a sentence, the learner writes it down, and every word is compared.

import type { Level } from './drills.ts';
import { spellingTasks } from './spelling.ts';

export type DictationLang = 'de' | 'en';

export interface Dictated {
  id: string;
  text: string;
  /** What it means or which rule is in it, shown afterwards. */
  note?: string;
}

const EN: Record<Level, readonly (readonly [text: string, de: string])[]> = {
  1: [
    ['I have two brothers and one sister.', 'Ich habe zwei Brüder und eine Schwester.'],
    ['We usually have lunch at half past twelve.', 'Wir essen gewöhnlich um halb eins zu Mittag.'],
    ['The train leaves at quarter to eight.', 'Der Zug fährt um Viertel vor acht.'],
    ['Could you open the window, please?', 'Könntest du bitte das Fenster öffnen?'],
    ['She is looking for her keys.', 'Sie sucht ihre Schlüssel.'],
    ['My father works in a small factory.', 'Mein Vater arbeitet in einer kleinen Fabrik.'],
    ['It was cold and it rained all day.', 'Es war kalt und es regnete den ganzen Tag.'],
    ['There are three computers in this room.', 'In diesem Raum stehen drei Computer.'],
    ['He does not like tea or coffee.', 'Er mag weder Tee noch Kaffee.'],
    ['Where did you buy those shoes?', 'Wo hast du diese Schuhe gekauft?'],
    ['I will call you back tomorrow morning.', 'Ich rufe dich morgen früh zurück.'],
    ['The children are playing in the garden.', 'Die Kinder spielen im Garten.']
  ],
  2: [
    ['I have been waiting for more than an hour.', 'Ich warte schon über eine Stunde.'],
    ['If it rains tomorrow, we will stay at home.', 'Wenn es morgen regnet, bleiben wir zu Hause.'],
    ['Although he was tired, he finished his homework.', 'Obwohl er müde war, machte er seine Hausaufgaben fertig.'],
    ['The meeting was cancelled because nobody was available.', 'Die Besprechung fiel aus, weil niemand Zeit hatte.'],
    ['You should have told me earlier.', 'Du hättest es mir früher sagen sollen.'],
    ['Their new flat is quite close to the station.', 'Ihre neue Wohnung liegt recht nah am Bahnhof.'],
    ['We are looking forward to hearing from you.', 'Wir freuen uns, von Ihnen zu hören.'],
    ['She asked me whether I knew the answer.', 'Sie fragte mich, ob ich die Antwort wüsste.'],
    ['Whose jacket is this, and who left it here?', 'Wessen Jacke ist das, und wer hat sie hier gelassen?'],
    ['The more I practise, the easier it gets.', 'Je mehr ich übe, desto leichter wird es.'],
    ['He used to live in the countryside.', 'Er hat früher auf dem Land gewohnt.'],
    ['Please send the invoice to the following address.', 'Bitte senden Sie die Rechnung an die folgende Adresse.']
  ],
  3: [
    ['The company has recently introduced flexible working hours.', 'Die Firma hat vor Kurzem flexible Arbeitszeiten eingeführt.'],
    ['Had I known about the problem, I would have helped you.', 'Hätte ich von dem Problem gewusst, hätte ich dir geholfen.'],
    ['It is necessary to separate private and professional matters.', 'Man muss Privates und Berufliches trennen.'],
    ['The research was carried out by an independent institute.', 'Die Untersuchung wurde von einem unabhängigen Institut durchgeführt.'],
    ['In my opinion, the advantages outweigh the disadvantages.', 'Meiner Meinung nach überwiegen die Vorteile.'],
    ['The device automatically receives the latest security updates.', 'Das Gerät erhält automatisch die neuesten Sicherheitsupdates.'],
    ['We apologise for any inconvenience this may cause.', 'Wir entschuldigen uns für mögliche Unannehmlichkeiten.'],
    ['Neither the manager nor the employees were satisfied.', 'Weder der Leiter noch die Mitarbeiter waren zufrieden.'],
    ['Customers increasingly prefer environmentally friendly products.', 'Kunden bevorzugen zunehmend umweltfreundliche Produkte.'],
    ['Despite the heavy traffic, everybody arrived on time.', 'Trotz des dichten Verkehrs kamen alle pünktlich an.'],
    ['The headquarters will be moved to a different neighbourhood.', 'Die Zentrale wird in ein anderes Viertel verlegt.'],
    ['According to the survey, unemployment has decreased slightly.', 'Laut der Umfrage ist die Arbeitslosigkeit leicht gesunken.']
  ]
};

/** The German ones are the sentences of the spelling drills, as they should be written. */
export const dictationsOf = (lang: DictationLang, level: Level): Dictated[] =>
  lang === 'en'
    ? EN[level].map(([text, note], i) => ({ id: `en-${level}-${i}`, text, note }))
    : (['commas', 'capitals', 'wordpairs'] as const).flatMap((drill) => spellingTasks(drill, level).map((x) => ({ id: `de-${x.id}`, text: x.text.replace('___', x.words?.[0] ?? ''), note: x.why })));

export interface HeardWord {
  text: string;
  /** What was written in its place; empty when it was left out. */
  typed?: string;
  ok: boolean;
}

export interface Heard {
  words: HeardWord[];
  /** Words that are not in the sentence. */
  extra: string[];
  /** Commas that are missing or too many. They are shown, but do not decide. */
  commas: number;
  right: boolean;
}

const bare = (word: string) => word.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
const split = (text: string) => text.normalize('NFC').replace(/[\u2018\u2019\u02BC\u00B4`]/g, "'").trim().split(/\s+/).filter((w) => bare(w) !== '');

/**
 * Lines the written words up with the sentence. In German capital letters count, in English only
 * the letters do. The first word may start either way: a phone decides that by itself.
 */
export function compareHeard(typed: string, wanted: string, lang: string): Heard {
  const strict = lang.startsWith('de');
  const [mine, right] = [split(typed), split(wanted)];
  const form = (w: string, i: number) => (strict && i > 0 ? bare(w) : bare(w).toLocaleLowerCase(lang));
  const [a, b] = [mine.map(form), right.map(form)];
  // What it costs to get from what was written to the sentence, word by word.
  const cost = Array.from({ length: a.length + 1 }, (_, i) => Array.from({ length: b.length + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
  for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) cost[i]![j] = Math.min(cost[i - 1]![j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1), cost[i - 1]![j]! + 1, cost[i]![j - 1]! + 1);
  const words: HeardWord[] = [];
  const extra: string[] = [];
  let [i, j] = [a.length, b.length];
  while (i > 0 || j > 0) {
    const same = i > 0 && j > 0 && a[i - 1] === b[j - 1];
    if (i > 0 && j > 0 && cost[i]![j] === cost[i - 1]![j - 1]! + (same ? 0 : 1)) {
      words.unshift(same ? { text: right[j - 1]!, ok: true } : { text: right[j - 1]!, typed: bare(mine[i - 1]!), ok: false });
      i--;
      j--;
    } else if (j > 0 && cost[i]![j] === cost[i]![j - 1]! + 1) words.unshift({ text: right[--j]!, typed: '', ok: false });
    else extra.unshift(bare(mine[--i]!));
  }
  const ok = words.every((w) => w.ok) && extra.length === 0;
  const count = (list: string[]) => list.map((w) => (w.endsWith(',') ? 1 : 0));
  const [x, y] = [count(mine), count(right)];
  const commas = ok ? y.filter((n, k) => n !== x[k]).length : 0;
  return { words, extra, commas, right: ok };
}
