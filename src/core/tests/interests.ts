// The career interests questionnaire: the 48 activities of the public-domain RIASEC markers from the
// Interest Item Pool, eight for each of Holland's six areas. The German wording is this app's own.

import { AREA_NORMS } from './norms.ts';
import { outOf100, startRun, type QuestionRun } from './questionnaire.ts';

export type Area = 'practical' | 'research' | 'creative' | 'social' | 'business' | 'office';
export const AREAS: Area[] = ['practical', 'research', 'creative', 'social', 'business', 'office'];

const SETS: Record<Area, [string, string][]> = {
  practical: [
    ['Test the quality of parts before shipment', 'Vor dem Versand die Qualität von Teilen prüfen'],
    ['Lay brick or tile', 'Mauern oder Fliesen legen'],
    ['Work on an offshore oil-drilling rig', 'Auf einer Bohrinsel arbeiten'],
    ['Assemble electronic parts', 'Elektronische Bauteile zusammenbauen'],
    ['Operate a grinding machine in a factory', 'In einer Fabrik eine Schleifmaschine bedienen'],
    ['Fix a broken faucet', 'Einen kaputten Wasserhahn reparieren'],
    ['Assemble products in a factory', 'In einer Fabrik Produkte montieren'],
    ['Install flooring in houses', 'In Häusern Böden verlegen']
  ],
  research: [
    ['Study the structure of the human body', 'Den Aufbau des menschlichen Körpers untersuchen'],
    ['Study animal behavior', 'Das Verhalten von Tieren untersuchen'],
    ['Do research on plants or animals', 'Pflanzen oder Tiere erforschen'],
    ['Develop a new medical treatment or procedure', 'Eine neue medizinische Behandlung entwickeln'],
    ['Conduct biological research', 'In der Biologie forschen'],
    ['Study whales and other types of marine life', 'Wale und andere Meerestiere erforschen'],
    ['Work in a biology lab', 'In einem Biologielabor arbeiten'],
    ['Make a map of the bottom of an ocean', 'Eine Karte vom Meeresboden erstellen']
  ],
  creative: [
    ['Conduct a musical choir', 'Einen Chor leiten'],
    ['Direct a play', 'Bei einem Theaterstück Regie führen'],
    ['Design artwork for magazines', 'Grafiken für Zeitschriften gestalten'],
    ['Write a song', 'Ein Lied schreiben'],
    ['Write books or plays', 'Bücher oder Theaterstücke schreiben'],
    ['Play a musical instrument', 'Ein Instrument spielen'],
    ['Perform stunts for a movie or television show', 'Stunts für Film oder Fernsehen machen'],
    ['Design sets for plays', 'Bühnenbilder entwerfen']
  ],
  social: [
    ['Give career guidance to people', 'Menschen bei der Berufswahl beraten'],
    ['Do volunteer work at a non-profit organization', 'Ehrenamtlich in einem gemeinnützigen Verein arbeiten'],
    ['Help people who have problems with drugs or alcohol', 'Menschen mit Drogen- oder Alkoholproblemen helfen'],
    ['Teach an individual an exercise routine', 'Jemandem ein Trainingsprogramm beibringen'],
    ['Help people with family-related problems', 'Menschen bei Problemen in der Familie helfen'],
    ['Supervise the activities of children at a camp', 'Kinder in einem Ferienlager betreuen'],
    ['Teach children how to read', 'Kindern das Lesen beibringen'],
    ['Help elderly people with their daily activities', 'Älteren Menschen im Alltag helfen']
  ],
  business: [
    ['Sell restaurant franchises to individuals', 'Restaurant-Lizenzen an Einzelpersonen verkaufen'],
    ['Sell merchandise at a department store', 'In einem Kaufhaus Waren verkaufen'],
    ['Manage the operations of a hotel', 'Den Betrieb eines Hotels leiten'],
    ['Operate a beauty salon or barber shop', 'Einen Schönheits- oder Friseursalon führen'],
    ['Manage a department within a large company', 'In einem großen Unternehmen eine Abteilung leiten'],
    ['Manage a clothing store', 'Ein Bekleidungsgeschäft leiten'],
    ['Sell houses', 'Häuser verkaufen'],
    ['Run a toy store', 'Einen Spielzeugladen führen']
  ],
  office: [
    ['Generate the monthly payroll checks for an office', 'Die monatliche Lohnabrechnung für ein Büro machen'],
    ['Inventory supplies using a hand-held computer', 'Mit einem Handgerät den Lagerbestand erfassen'],
    ['Use a computer program to generate customer bills', 'Mit einem Programm Rechnungen für Kunden erstellen'],
    ['Maintain employee records', 'Personalakten führen'],
    ['Compute and record statistical and other numerical data', 'Statistiken und andere Zahlen berechnen und erfassen'],
    ['Operate a calculator', 'Mit einem Taschenrechner arbeiten'],
    ["Handle customers' bank transactions", 'Bankgeschäfte für Kunden abwickeln'],
    ['Keep shipping and receiving records', 'Über Wareneingang und Versand Buch führen']
  ]
};

/** One per area in turn. Answers are saved by position, so the order stays. */
export const ACTIVITIES = Array.from({ length: 48 }, (_, i) => {
  const area = AREAS[i % 6];
  const [en, de] = SETS[area][Math.floor(i / 6)];
  return { area, en, de };
});

export const ACTIVITIES_PER_PAGE = 12;

export const startInterests = (now: Date, rng: () => number): QuestionRun => startRun('i', ACTIVITIES.length, now, rng);

export interface AreaScore {
  area: Area;
  /** Average of the eight answers, 1 to 5. */
  mean: number;
  /** How many of 100 people who took it online scored lower. */
  above: number;
}

/** The six areas, strongest first. */
export function areaScores(run: QuestionRun): AreaScore[] {
  return AREAS.map((area) => {
    const total = ACTIVITIES.reduce((sum, a, i) => (a.area === area ? sum + (run.answers[i] ?? 3) : sum), 0);
    return { area, mean: total / 8, above: outOf100(AREA_NORMS[area], 8, total) };
  }).sort((a, b) => b.mean - a.mean || b.above - a.above);
}

/** Two areas closer than this could just as well be the other way round: the measuring error of a difference. */
const CLOSE = 0.5;

/**
 * The areas to name at the top: the strongest and whatever is close to it, up to three. None when
 * the six lie so close together that no area stands out, or when nothing was rated above the middle.
 */
export function topAreas(scores: AreaScore[]): Area[] {
  const best = scores[0].mean;
  if (best <= 3 || best - scores[scores.length - 1].mean < 2 * CLOSE) return [];
  const near = scores.filter((s) => s.mean > 3 && best - s.mean < CLOSE);
  return near.length > 3 ? [] : near.map((s) => s.area);
}
