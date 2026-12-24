// Every page, drill, game and test by name, so the search can open them.

import { TOOLS } from './calc/tools.ts';
import { DRILLS } from './drills.ts';
import { shelfOf } from './formulas/find.ts';
import { READY } from './readyIndex.ts';
import { FORMULAS } from './formulas/list.ts';
import { mainSubject } from './subjects.ts';
import { OTHER_TESTS, TEST_IDS } from './types.ts';

export interface Place {
  href: string;
  /** UI text with the page's name. */
  key: string;
  /** Its name when it is kept with the thing itself, as for formulas and tools. */
  own?: { de: string; en: string };
  /** UI text with the section it belongs to. */
  area?: string;
  /** Other words people look for, in English and German. */
  words?: string;
}

/** Drills with their own page, by the section they are listed under. */
export const HAND_MADE = {
  it: ['subnet', 'bits', 'walk', 'terminal', 'capture', 'hash', 'password', 'netzplan'],
  electric: ['resistor'],
  mind: ['nback', 'sprint'],
  languages: ['commas', 'capitals', 'wordpairs', 'verbs', 'dictation', 'listening']
} as const;

export type DrillShelf = 'numbers' | 'nets' | 'planning' | 'electric' | 'physics' | 'business' | 'maths' | 'languages' | 'mind';
/** The drills as the page sorts them. A test makes sure none is missing. */
export const DRILL_SHELVES: Record<DrillShelf, readonly string[]> = {
  numbers: ['bits', 'bin-dec', 'dec-bin', 'hex-dec', 'dec-hex', 'bin-hex', 'units', 'transfer'],
  nets: ['subnet', 'cidr', 'subnet-hosts', 'subnet-network', 'subnet-broadcast', 'ipv6-short', 'ipv6-long', 'ipv6-type', 'ipv6-split', 'walk', 'terminal', 'capture'],
  planning: ['netzplan', 'hash', 'password'],
  electric: ['ohm', 'series', 'parallel', 'power', 'energy-cost', 'efficiency', 'wire', 'voltage-drop', 'load-current', 'sine', 'prefixes', 'resistor'],
  physics: ['kmh', 'motion', 'acceleration', 'free-fall', 'force', 'lever', 'work-power', 'mech-energy', 'density', 'pressure', 'heat'],
  business: ['purchase', 'vat', 'selling-price', 'break-even', 'interest', 'depreciation'],
  maths: ['linear', 'percent', 'fractions', 'scientific', 'quadratic', 'line', 'graph'],
  languages: ['commas', 'capitals', 'wordpairs', 'verbs', 'dictation', 'listening'],
  mind: ['nback', 'sprint']
};
/** One-answer drills of a shelf, which can be mixed. */
export const mixOf = (shelf: DrillShelf): string[] => DRILL_SHELVES[shelf].filter((id) => DRILLS.some((d) => d.id === id));

/** The shelf that trains a school subject, or none ("Sport"). */
export function drillShelfOf(subject: string): DrillShelf | null {
  const main = mainSubject(subject);
  if (main === 'deutsch' || main === 'englisch') return 'languages';
  const name = main.normalize('NFC');
  if (/netzwerk|network/.test(name)) return 'nets';
  if (/sicherheit|security|projekt/.test(name)) return 'planning';
  const of = { electric: 'electric', maths: 'maths', business: 'business', it: 'numbers', physics: 'physics' } as const;
  const shelf = shelfOf(name);
  return shelf && of[shelf];
}

const ON_LANGUAGE: readonly (readonly [id: string, words: RegExp])[] = [
  ['commas', /komma|zeichensetzung|interpunktion/i],
  ['capitals', /gro(ß|ss)-? ?(und |oder )?-?(klein|schreib)|rechtschreib/i],
  ['wordpairs', /\bdass\b|rechtschreib/i],
  ['listening', /h[öo]rverst|listening/i],
  ['dictation', /diktat|dictation|h[öo]rverst|listening/i],
  ['verbs', /irregular|unregelm[äa]|simple past|past participle/i]
];
/** Language drills that practise a topic of this name. */
export const languageDrillsFor = (topic: string): string[] => ON_LANGUAGE.flatMap(([id, words]) => (words.test(topic) ? [id] : []));

const DRILL_WORDS: Record<string, string> = {
  subnet: 'ip cidr network netzwerk',
  bits: 'binary binär dual',
  walk: 'osi packet paket',
  terminal: 'linux bash shell command befehl konsole',
  capture: 'wireshark',
  hash: 'sha md5 encryption verschlüsselung',
  password: 'passwort kennwort',
  netzplan: 'gantt critical path kritischer pfad project projekt',
  commas: 'komma kommas zeichensetzung rechtschreibung german punctuation deutsch',
  capitals: 'gross klein grossschreibung großschreibung rechtschreibung nomen german spelling deutsch',
  wordpairs: 'das dass seit seid wieder wider rechtschreibung german spelling deutsch',
  verbs: 'irregular verbs english englisch unregelmäßige verben past participle simple past grammar grammatik',
  listening: 'listening comprehension understand english exam hörverstehen hörverständnis englisch klausur prüfung',
  dictation: 'dictation listening hören hörverstehen diktat schreiben english deutsch englisch',
  nback: 'working memory brain iq arbeitsgedächtnis gehirn gedächtnis',
  sprint: 'maths brain calculate rechnen mathe gehirn',
  kmh: 'convert speed umrechnen geschwindigkeit physik physics',
  motion: 'speed distance time average geschwindigkeit weg zeit durchschnitt physik physics',
  acceleration: 'braking distance beschleunigung bremsweg bremsen physik physics',
  'free-fall': 'gravity height fallzeit fallhöhe erdbeschleunigung physik physics',
  force: 'newton weight mass friction kraft gewichtskraft masse reibung physik physics',
  lever: 'torque balance seesaw hebelgesetz drehmoment gleichgewicht wippe physik physics',
  'work-power': 'lift crane watt joule mechanische arbeit leistung wirkungsgrad heben physik physics',
  'mech-energy': 'kinetic potential conservation bewegungsenergie lageenergie energieerhaltung kinetische potentielle physik physics',
  density: 'mass volume masse volumen physik physics',
  pressure: 'pascal bar hydraulic water depth hydraulik schweredruck wasserdruck physik physics',
  heat: 'temperature water kettle wärmemenge wärmekapazität temperatur wasser physik physics',
  purchase: 'discount cost business rabatt skonto listenpreis einkauf bwl kalkulation',
  vat: 'tax gross net mwst mehrwertsteuer brutto netto',
  'selling-price': 'margin overhead profit handlungskosten selbstkosten gewinn kalkulation bwl',
  'break-even': 'fixed costs contribution margin deckungsbeitrag fixkosten stückkosten',
  interest: 'rate loan supplier credit kredit zinssatz skonto lieferantenkredit',
  depreciation: 'book value asset afa buchwert restwert anlage',
  resistor: 'ohm colour color code farbringe widerstand electronics elektronik'
};

export const drillWords = (id: string): string => DRILL_WORDS[id] ?? '';

const drill = (id: string): Place => ({ href: `#/drills/${id}`, key: `drill.${id}.name`, area: 'drills.nav', words: DRILL_WORDS[id] });
const game = (id: string, key: string, words?: string): Place => ({ href: `#/games/${id}`, key, area: 'games.nav', words });
const chess = (view: string, key: string, words?: string): Place => ({ href: view ? `#/play/${view}` : '#/play', key, area: view ? 'play.title' : 'games.nav', words });

export const PLACES: readonly Place[] = [
  { href: '#/home', key: 'home.nav.today', words: 'home start dashboard startseite übersicht' },
  { href: '#/review', key: 'home.nav.review', words: 'mistakes repeat fehler wiederholen' },
  { href: '#/library', key: 'home.nav.courses', words: 'library bibliothek regal' },
  { href: '#/my-cards', key: 'mycards.title', words: 'flashcards anki vocabulary karteikarten vokabeln lernkarten' },
  { href: '#/my-cards/ready', key: 'ready.title', area: 'mycards.title', words: 'ready-made decks vocabulary flashcards fertige stapel vokabeln wortschatz karteikarten' },
  ...READY.map((r): Place => ({ href: `#/my-cards/ready/${r.id}`, key: 'ready.title', own: r, area: 'ready.title', words: `${r.about.de} ${r.about.en}`.toLocaleLowerCase() })),
  { href: '#/notes', key: 'mynotes.title', words: 'bookmarks saved lesezeichen gespeichert' },
  { href: '#/notebook', key: 'pages.title', words: 'notebook pages write summary exercise book heft hefte schreiben zusammenfassung mitschrift lernzettel' },
  { href: '#/calendar', key: 'calendar.title', words: 'calendar dates events appointments month week plan study time kalender termine monat woche lernplan lernzeit' },
  { href: '#/school', key: 'school.title', words: 'untis webuntis iserv moodle connect school app login timetable homework sync schule verbinden anmelden vertretungsplan stundenplan' },
  { href: '#/subjects', key: 'subjects.title', words: 'subjects average marks homework tests notes fächer fach durchschnitt noten zeugnis' },
  { href: '#/timetable', key: 'timetable.title', words: 'timetable schedule lessons school week stundenplan schule woche fächer' },
  { href: '#/homework', key: 'homework.title', words: 'homework tasks to do todo exam test due study plan lernplan hausaufgaben aufgaben arbeit klausur klassenarbeit' },
  { href: '#/grades', key: 'grades.title', words: 'marks average school noten durchschnitt schule zeugnis' },
  { href: '#/session', key: 'session.title', words: 'start study today evening jetzt lernen abend heute' },
  { href: '#/focus', key: 'focus.title', words: 'pomodoro break pause' },
  { href: '#/drills', key: 'drills.nav', words: 'practice training üben' },
  { href: '#/drills/sheet', key: 'worksheet.title', area: 'drills.nav', words: 'worksheet print paper exercises arbeitsblatt übungsblatt drucken papier aufgabenblatt' },
  { href: '#/calc', key: 'calc.title', words: 'calculator taschenrechner rechnen' },
  { href: '#/formulas', key: 'formulas.title', words: 'formula calculator equation sheet formeln formelbuch rechner umstellen tabellenbuch' },
  { href: '#/games', key: 'games.nav' },
  { href: '#/tests', key: 'tests.nav' },
  { href: '#/prompt', key: 'home.nav.create', words: 'prompt new neu' },
  { href: '#/import', key: 'home.nav.import', words: 'json file datei' },
  { href: '#/gallery', key: 'gallery.title', words: 'ready-made fertige' },
  { href: '#/stats', key: 'home.nav.progress', words: 'statistics streak level statistik serie' },
  { href: '#/profile', key: 'home.nav.profile', words: 'name avatar' },
  { href: '#/settings', key: 'home.nav.settings', words: 'reminders notifications push erinnerungen mitteilungen benachrichtigungen dark light theme language backup sync font size design dunkel hell sprache sicherung schrift' },
  { href: '#/settings/section/whats-new', key: 'whatsnew.title', area: 'home.nav.settings', words: 'news update version changelog neu neues neuigkeiten änderungen' },
  { href: '#/trash', key: 'trash.title', words: 'deleted gelöscht' },
  ...Object.values(HAND_MADE).flat().map(drill),
  ...DRILLS.map((d) => drill(d.id)),
  { href: '#/calc/plot', key: 'graph.plotter', area: 'calc.title', words: 'function funktion graph zeichnen nullstellen schnittpunkt' },
  ...TOOLS.map((x): Place => ({ href: `#/calc/${x.id}`, key: 'calc.title', own: x, area: 'calc.title', words: x.words })),
  ...FORMULAS.map((x): Place => ({ href: `#/formulas/${x.id}`, key: 'formulas.title', own: x, area: 'formulas.title', ...(x.words ? { words: x.words.toLocaleLowerCase() } : {}) })),
  ...TEST_IDS.map((id): Place => ({ href: `#/tests/${id}`, key: `tests.${id}.title`, area: 'tests.nav', words: id === 'iq' || id === 'short' ? 'intelligence intelligenz' : 'iq' })),
  ...OTHER_TESTS.map((id): Place => ({ href: `#/tests/${id}`, key: `tests.${id}.title`, area: 'tests.nav' })),
  chess('', 'play.title', 'bot'),
  chess('puzzles', 'play.tab.puzzles'),
  chess('rush', 'rush.title'),
  chess('daily', 'daily.title'),
  chess('friend', 'friend.title'),
  chess('analysis', 'play.tab.analysis'),
  chess('games', 'play.tab.games'),
  chess('endgames', 'play.tab.endgames'),
  chess('achievements', 'achievements.title'),
  game('minesweeper', 'mines.title'),
  game('sudoku', 'sudoku.title'),
  game('2048', 'g2048.title'),
  game('five', 'five.title', 'wordle'),
  game('blocky', 'blocky.title', 'minecraft blocks'),
  game('memory', 'memory.title', 'pairs paare'),
  game('wordsearch', 'words.title'),
  game('wordguess', 'guess.title'),
  game('hangman', 'hangman.title', 'galgenmännchen'),
  game('course', 'cday.title'),
  game('boss', 'boss.title'),
  game('duel', 'duel.title'),
  game('leaderboard', 'lb.title', 'ranking rangliste')
];

export const placeName = (p: Place, name: (key: string) => string, lang: string): string => p.own?.[lang === 'de' ? 'de' : 'en'] ?? name(p.key);

/** Places whose name holds every word typed. Names that start with it come first, other words last. */
export function findPlaces(query: string, name: (key: string) => string, lang = 'en', limit = 5): Place[] {
  const words = query.toLocaleLowerCase().split(/[\s-]+/).filter(Boolean);
  const q = words.join(' ');
  if (q.length < 2) return [];
  const rank = (p: Place): number => {
    const title = placeName(p, name, lang).toLocaleLowerCase().replace(/-/g, ' ');
    if (title.startsWith(q)) return 0;
    if (words.every((w) => title.includes(w))) return 1;
    const extra = (p.words ?? '').split(' ');
    return words.every((w) => title.includes(w) || (w.length > 1 && extra.some((x) => x.startsWith(w)))) ? 2 : 3;
  };
  return PLACES.map((p) => ({ p, r: rank(p) }))
    .filter((x) => x.r < 3)
    .sort((a, b) => a.r - b.r)
    .slice(0, limit)
    .map((x) => x.p);
}
