// Which picture a course gets. The ready-made ones have theirs; any other goes by its subject and title.

import type { Course } from '../../core/types.ts';

export type Motif = 'functions' | 'network' | 'circuit' | 'sine' | 'cable' | 'tables' | 'search' | 'terminal' | 'lock' | 'bits' | 'chip' | 'steps' | 'document' | 'code' | 'bars' | 'checklist' | 'chess' | 'speech' | 'atom' | 'globe' | 'ball' | 'book';

const OWN: Record<string, Motif> = {
  'chess-to-1000': 'chess',
  'mathe-funktionen': 'functions',
  'netzwerke-grundlagen': 'network',
  'it-systeme-zahlen-einheiten': 'bits',
  'hardware-datendarstellung': 'chip',
  'hardware-datendarstellung-uebung': 'checklist',
  'softwareentwicklung-vorgehensmodelle-gui': 'steps',
  'softwareentwicklung-kompakt': 'checklist',
  'elektrotechnik-leistung-leitungen': 'cable',
  'elektrotechnik-gesamtwiederholung': 'checklist',
  'elektrotechnik-grundlagen': 'circuit',
  'et-kompakt-praefixe-arbstaettv-sinus': 'sine',
  'datenbanken-erm': 'tables',
  'sql-detektiv': 'search',
  pflichtenheft: 'document',
  'programmieren-grundlagen': 'code',
  'linux-kommandozeile': 'terminal',
  'it-sicherheit-grundlagen': 'lock',
  'ap1-wiso-rechnen': 'bars',
  // Decks that come with the app.
  'ready-linking': 'steps',
  'ready-operators': 'checklist',
  'ready-charts': 'bars',
  'ready-emails': 'document',
  'ready-job': 'checklist',
  'ready-business': 'bars',
  'ready-computers': 'chip',
  'ready-workshop': 'circuit',
  'ready-environment': 'globe',
  'ready-society': 'globe',
  'ready-false-friends': 'speech',
  'ready-devices': 'book',
  'ready-tasks': 'checklist',
  'ready-foreign-words': 'speech',
  'ready-abbreviations': 'chip',
  'ready-ports': 'network',
  'ready-units': 'atom',
  'ready-economy': 'bars'
};

const BY_WORDS: [Motif, RegExp][] = [
  ['chess', /chess|schach/],
  ['functions', /mathe|maths?\b|algebra|geometr|funktion|statisti/],
  ['network', /netzwerk|network|subnet|cisco|ccna/],
  ['tables', /datenbank|database|\bsql\b/],
  ['terminal', /linux|bash|shell|betriebssystem|operating system/],
  ['lock', /sicherheit|security|datenschutz|privacy/],
  ['code', /programm|python|java|coding|software|web|html/],
  ['chip', /hardware|\bit\b|informat|computer/],
  ['circuit', /elektr|electr|mechatronik/],
  ['atom', /physi|chemi|biolog|science|naturwissen/],
  ['bars', /wirtschaft|business|econom|bwl|rechnungswesen|marketing|finan/],
  ['globe', /geogra|erdkunde|geschichte|history|politi|gesellschaft/],
  ['ball', /sport|fitness|turnen/],
  ['speech', /deutsch|german|englis|franz|french|spani|sprache|language|vokab|vocab|\b[abc][12]\b|kommunikation/]
];

export function motifOf(course: Pick<Course, 'id' | 'title' | 'subject'>): Motif {
  const own = OWN[course.id];
  if (own) return own;
  // The subject says more than the title, where both fit something.
  for (const text of [course.subject ?? '', course.title]) {
    const found = BY_WORDS.find(([, re]) => re.test(text.toLocaleLowerCase('de')));
    if (found) return found[0];
  }
  return 'book';
}
