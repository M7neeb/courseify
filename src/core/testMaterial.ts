// What there is to practise with for a test, from its subject, its name and its topics: decks that come with the
// app, drills, and a worksheet from those drills. Lessons and own cards are found by practiceTest.ts.

import { drillsFor } from './practiceTest.ts';
import { languageDrillsFor } from './places.ts';
import { READY, type ReadyInfo } from './readyIndex.ts';
import { mainSubject, subjectKey } from './subjects.ts';
import type { Task } from './types.ts';
import { sheetDrills, sheetShelfOf } from './worksheet.ts';

/** Which school subjects a deck is for, and the words a test on it is called by. */
const FITS: Record<string, readonly [subjects: RegExp, words: RegExp]> = {
  linking: [/^englisch$/, /linking words|connect(ive|or)s?|verbindungsw|\bcomment\b|\bsummar(y|ies)\b|\bessays?\b|mediation/i],
  operators: [/^englisch$/, /operator|\bcomment\b|\bsummar(y|ies)\b|analys[ie]s|textarbeit|klausur|\bexam\b/i],
  charts: [/^englisch$/, /\bcharts?\b|\bgraphs?\b|diagram|grafik|statisti/i],
  emails: [/^englisch$/, /e-?mails?\b|business letters?|correspondence|korrespondenz|gesch[äa]ftsbrief|enquir/i],
  job: [/^englisch$/, /\bjobs?\b|applications?\b|bewerbung|berufs|arbeitswelt|world of work|interview/i],
  business: [/^englisch$/, /business|econom|wirtschaft|\bcompan(y|ies)\b|globali[sz]|\btrade\b|marketing/i],
  computers: [/^englisch$/, /computer|network|\bIT\b|software|hardware|technical english|technisches englisch/i],
  workshop: [/^englisch$/, /electri|elektro|workshop|werkstatt|technical english|technisches englisch/i],
  environment: [/^englisch$/, /environment|climate|\benergy\b|umwelt|klima|sustainab|nachhaltig|global warming/i],
  society: [/^englisch$/, /\bmedia\b|\bmedien\b|society|gesellschaft|immigration|democracy|social/i],
  'false-friends': [/^englisch$/, /false friends?|falsche freunde/i],
  devices: [/^deutsch$/, /stilmittel|rhetori|gedicht|lyrik|poesie|redeanalyse|textanalyse|sprachliche mittel/i],
  tasks: [/^deutsch$/, /operator|klausur|er[öo]rterung|textanalyse|sachtext/i],
  'foreign-words': [/^deutsch$/, /fremdw[öo]rt|sachtext|wortschatz/i],
  abbreviations: [/^(informatik|it|it-systeme|informationstechnik|netzwerke|hardware|computing)$/, /abk[üu]rzung|abbreviation|protokoll|protocol|\bosi\b|hardware|fachbegriff/i],
  ports: [/^(informatik|it|it-systeme|informationstechnik|netzwerke|it-sicherheit|computing)$/, /\bports?\b|protokoll|protocol|\bosi\b|\btcp\b|firewall|netzwerkdienst/i],
  units: [/^(physik|elektrotechnik|et|electronics)$/, /einheit|\bunits?\b|gr[öo](ß|ss)en|quantities/i],
  economy: [/^(wirtschaft|wirtschafts- und sozialkunde|wirtschaftslehre|bwl|business)$/, /grundbegriff|kostenrechnung|deckungsbeitrag|markt|konjunktur|inflation|unternehmen|basics|\bcosts?\b|vertrag|vertr[äa]ge/i]
};

const MOST_DECKS = 3;
const MOST_DRILLS = 4;

type Test = Pick<Task, 'subject' | 'text' | 'topics'>;
const namesOf = (test: Test): string[] => [test.text, ...(test.topics ?? []).map((x) => x.name)].filter((x) => x.trim() !== '');

export function readyFor(test: Test): ReadyInfo[] {
  const subject = subjectKey(mainSubject(test.subject) || test.subject);
  const names = namesOf(test);
  return READY.filter((r) => {
    const fits = FITS[r.id];
    return fits !== undefined && fits[0].test(subject) && names.some((n) => fits[1].test(n));
  }).slice(0, MOST_DECKS);
}

export const drillsForTest = (test: Test): string[] => [...new Set(namesOf(test).flatMap((x) => [...languageDrillsFor(x), ...drillsFor(x)]))].slice(0, MOST_DRILLS);

/** The decks of a school subject, for its page: the name their shelf has, or nothing. */
export function readySubject(subject: string): string {
  const key = subjectKey(mainSubject(subject) || subject);
  return READY.find((r) => FITS[r.id]![0].test(key))?.subject ?? '';
}

/** The address of a worksheet with these drills. They have to be of one topic, so the first decides. */
export function sheetFor(drills: readonly string[]): string | null {
  const first = drills.find((d) => sheetShelfOf(d) !== undefined);
  if (!first) return null;
  const shelf = sheetShelfOf(first)!;
  // Without a number the sheet makes one up when it opens.
  return `#/drills/sheet.${shelf}.2.10..${sheetDrills(shelf).filter((d) => drills.includes(d)).join('_')}`;
}

/** For the test that every deck is known here. */
export const MATERIAL_IDS = Object.keys(FITS);
