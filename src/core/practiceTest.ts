// A practice test for a school test that is learned for by topics. Everything the app has on a topic
// is used: questions from the courses, problems from the drills, the learner's own cards. A topic
// with nothing to ask from gets a question answered in own words and marked by the learner.

import { isPlain } from './cardPictures.ts';
import { DRILLS, makeProblem, seededRng, type DrillProblem, type Level, type Rng } from './drills.ts';
import { courseSkills, isMasterable } from './mastery.ts';
import { subjectKey } from './subjects.ts';
import type { MarkScale, OwnCard } from './types.ts';
import type { Course, Known, Paper, PaperPart, Question, StudyLog, Task, Topic } from './types.ts';

export const PAPER_SIZES = [8, 15, 25] as const;

// ---------- What there is on a topic ----------

export interface LessonSource {
  kind: 'lesson';
  courseId: string;
  lessonId: string;
  title: string;
  questions: Question[];
}
export interface DrillSource {
  kind: 'drill';
  drill: string;
}
export interface CardSource {
  kind: 'cards';
  deck: string;
  cards: OwnCard[];
}
export type Source = LessonSource | DrillSource | CardSource;

/** Words that say nothing about what is asked. */
const EMPTY = new Set(
  'klausur klassenarbeit arbeit test exam prüfung vokabeltest kapitel thema themen chapter unit topic lektion seite seiten page pages über about with und and oder der die das des dem den ein eine einer eines von vom zur zum mit für the for aufgaben aufgabe übung übungen grundlagen einführung wiederholung allgemein basics introduction exercises revision teil part alles alle'.split(' ')
);
/** Words many topics share: worth less than the rest. */
const COMMON = /^(gesetz|laws?$|regel|rule|formel|formula|rechn|berech|calcul|system|modell|model|verfahren|method|begriff|term|vokabel|vocab|wörter|words$)/;

/** "V-Modell" and "ER-Modell" are one word each, or both would only be a model. */
const wordsOf = (text: string): string[] => text.toLocaleLowerCase('de').normalize('NFC').replace(/(?<![\p{L}-])(\p{L}{1,2})-(?=\p{L}{3})/gu, '$1').match(/[\p{L}\p{N}]+/gu) ?? [];

/** Names a teacher and a course may not share. */
const ALSO: [RegExp, string[]][] = [
  [/^kirchhof/, ['maschenreg', 'knotenreg']],
  [/^normalisier/, ['normalform']],
  [/^subnetti/, ['subnetz', 'subnetma']],
  [/^(erm|ermodell|ermodelle)$/, ['kardinali', 'entität']],
  [/^dualzahl/, ['binär', 'dualsyst']],
  [/^binärzahl/, ['dualzahl', 'dualsyst']]
];

interface Wanted {
  stem: string;
  weight: number;
  also?: string[];
}

/** The words a topic is found by, cut so that other endings fit too. Numbers count: "Unit 4" is not "Unit 5". */
export function topicWords(name: string): Wanted[] {
  // "Reihen- und Parallelschaltung" means Reihenschaltung as well.
  const whole = name.replace(/([\p{L}]{3,})-\s+(?:und|and|&|\/)\s+[\p{L}]+?(schaltung|gleichung|funktion|rechnung|system|spannung|kalkulation)(\p{L}*)/giu, (all, first: string, ending: string) => `${first}${ending} ${all}`);
  const words = [...new Set(wordsOf(whole))].filter((w) => !EMPTY.has(w) && (w.length > 2 || /\d/.test(w)));
  return words.map((w) => ({ stem: w.length > 6 ? w.slice(0, Math.max(5, Math.min(9, w.length - 3))) : w.length > 4 ? w.slice(0, w.length - 1) : w, weight: COMMON.test(w) || /^\d+$/.test(w) ? 0.4 : 1, also: ALSO.find(([about]) => about.test(w))?.[1] }));
}

const has = (words: readonly string[], stem: string) => words.some((w) => w.startsWith(stem) || (stem.length > 5 && w.includes(stem)));

/** 0-1: how much of the topic stands in a text. */
function fit(wanted: readonly Wanted[], text: string): number {
  const words = wordsOf(text);
  const all = wanted.reduce((n, w) => n + w.weight, 0);
  return all > 0 ? wanted.reduce((n, w) => n + ([w.stem, ...(w.also ?? [])].some((stem) => has(words, stem)) ? w.weight : 0), 0) / all : 0;
}

/** What each drill trains, in the words a teacher would use. */
const DRILL_WORDS: Record<string, RegExp> = {
  'bin-dec': /bin[äa]r|dual|zahlensystem|number system/i,
  'dec-bin': /bin[äa]r|dual|zahlensystem|number system/i,
  'hex-dec': /hex|zahlensystem|number system/i,
  'dec-hex': /hex|zahlensystem|number system/i,
  'bin-hex': /hex|zahlensystem|number system/i,
  kmh: /\bgeschwindigkeit(en)?\b|gleichf[öo]rmige bewegung|(constant|average) speed|\bvelocity\b/i,
  motion: /\bgeschwindigkeit(en)?\b|gleichf[öo]rmige bewegung|(constant|average) speed|\bvelocity\b/i,
  acceleration: /\bbeschleunig(te|ung)|bremsweg|anhalteweg|\baccelerat(ion|ed)|(braking|stopping) distance/i,
  'free-fall': /\bfreie[rn]? fall\b|fallbewegung|\bfree fall\b/i,
  // Not the forces between charges, nor "Kaufkraft" or a task force.
  force: /(?<!(coulomb|elektrische|magnetische|lorentz|electric|magnetic|task)[ -])\b(kraft|kr[äa]fte|forces?)\b|gewichtskraft|reibung(skraft)?\b|\bfriction\b|\bnewton(s|sche[ns]?|'s)? (gesetz|axiom|law|second)/i,
  lever: /\bhebel(gesetz)?\b|drehmoment|\blevers?\b|\btorque\b/i,
  'work-power': /mechanische (arbeit|leistung)|hubarbeit|\bwork and power\b|mechanical (work|power)/i,
  'mech-energy': /bewegungsenergie|lageenergie|kinetische energie|poten[tz]ielle energie|energieerhaltung|kinetic energy|potential energy|conservation of energy/i,
  density: /\bdichte\b(?! (netz|bebau))|\bdensity\b/i,
  pressure: /\b(schwere|wasser)?druck\b(?!er)|hydrauli|\bpressure\b/i,
  heat: /w[äa]rme(menge|kapazit|lehre)|specific heat|heat capacity/i,
  units: /speicher(einheit|gr[öo]ß|platz)|kib|mib|storage unit|bits? und bytes?/i,
  transfer: /download|[üu]bertragungs(zeit|rate|dauer)|datenrate|transfer (time|rate)/i,
  cidr: /subnet|subnetz|cidr|netzmaske/i,
  'subnet-hosts': /subnet|subnetz|cidr/i,
  'subnet-network': /subnet|subnetz|netzadresse|ipv4/i,
  'subnet-broadcast': /subnet|subnetz|broadcast/i,
  'ipv6-short': /ipv6/i,
  'ipv6-long': /ipv6/i,
  'ipv6-type': /ipv6/i,
  ohm: /\bohm/i,
  prefixes: /pr[äa]fix(e|en)?\b(?!.*netz)|vors[äa]tze|zehnerpotenz.*einheit|si-einheit|prefixes/i,
  series: /reihen-|reihenschalt|series circuit|resistors? in series/i,
  parallel: /parallel-|parallelschalt|parallel circuit|resistors? in parallel/i,
  power: /elektrische leistung|\bleistung(en)? (p|und (arbeit|spannung|strom))|electric(al)? power/i,
  'energy-cost': /stromkosten|elektrische (arbeit|energie)|energiekosten|energy cost/i,
  efficiency: /wirkungsgrad|\befficiency/i,
  wire: /leiterwiderstand|leitungswiderstand|spezifischer widerstand|wire resistance|resistivity/i,
  'voltage-drop': /spannungs(fall|abfall)|voltage drop/i,
  'load-current': /betriebsstrom|leitungsschutz|sicherung(en)?\b|circuit breaker/i,
  sine: /sinus|wechselspannung|effektivwert|wechselstrom|alternating|\bsine\b/i,
  purchase: /bezugskalkulation|bezugspreis|einstandspreis|purchase price/i,
  vat: /umsatzsteuer|mehrwertsteuer|vorsteuer|\bvat\b/i,
  'selling-price': /verkaufskalkulation|verkaufspreis|handelskalkulation|selling price/i,
  'break-even': /gewinnschwelle|break.?even|deckungsbeitrag/i,
  interest: /\bzins/i,
  depreciation: /abschreibung|\bafa\b|depreciation/i,
  linear: /lineare gleichung(?!s-?system)|linear equation|gleichungen (l[öo]sen|umstellen)/i,
  percent: /prozent|percent/i,
  fractions: /bruchrechn|br[üu]che|fractions/i,
  scientific: /zehnerpotenz|wissenschaftliche schreibweise|powers? of ten|scientific notation/i,
  quadratic: /quadratische (gleichung|funktion)|pq-formel|mitternachtsformel|quadratic/i,
  line: /lineare funktion|geraden(gleichung)?\b|steigung|linear function|straight lines?|\bslope\b/i
};

export interface Shelf {
  courses: readonly Course[];
  cards: readonly OwnCard[];
}

/** Subjects that teach each other's topics. */
const FAMILIES = [/informatik|\bit\b|datenbank|programm|software|netzwerk|network|hardware|betriebssystem|comput|anwendungsentw/i, /elektr|electr|physik|physics|\bET\b/i, /wirtschaft|wiso|\bbwl\b|rechnungswesen|business|economics/i];
const related = (a: string, b: string): boolean => FAMILIES.some((f) => f.test(a) && f.test(b));

/** How timetables shorten subjects that the courses write out. */
const SHORT: Record<string, string> = { et: 'elektrotechnik', elektro: 'elektrotechnik', db: 'datenbanken', sw: 'softwareentwicklung', swe: 'softwareentwicklung', se: 'softwareentwicklung' };
const fullKey = (subject: string): string => SHORT[subjectKey(subject)] ?? subjectKey(subject);

const sameSubject = (course: Course, subject: string): boolean => {
  const key = fullKey(subject);
  return key !== '' && (fullKey(course.subject ?? '') === key || ` ${wordsOf(course.title).join(' ')} `.includes(` ${wordsOf(subject).join(' ')} `));
};

/** Everything the app has on a topic, the best fit first. */
export function sourcesFor(topic: Pick<Topic, 'name'>, subject: string, { courses, cards }: Shelf): Source[] {
  const wanted = topicWords(topic.name).filter((w) => !wordsOf(subject).some((s) => s.startsWith(w.stem)));
  // "Klausur" in Electronics: the subject as a whole.
  const everything = wanted.every((w) => /^\d+$/.test(w.stem));
  const strong = wanted.filter((w) => w.weight === 1);
  const lessons: { source: LessonSource; score: number; own: number }[] = [];
  for (const course of courses) {
    const same = sameSubject(course, subject);
    if (everything && !same) continue;
    // One word can mean something else in another subject ("Functions" in programming), two hardly.
    if (!same && strong.length < 2 && !(strong.length > 0 && related(subject, course.subject ?? ''))) continue;
    const skills = new Map(courseSkills(course).filter(isMasterable).map((s) => [s.id, new Set(s.questionIds)]));
    for (const unit of course.modules) {
      for (const lesson of unit.lessons) {
        const ids = skills.get(lesson.id);
        if (!ids) continue;
        const own = everything ? 1 : fit(wanted, lesson.title);
        const score = Math.max(own, everything ? 1 : fit(wanted, `${lesson.title} ${unit.title}`) * 0.9);
        const all = lesson.blocks.flatMap((b) => (b.type === 'quiz' && Array.isArray(b.questions) ? (b.questions as Question[]) : [])).filter((q) => ids.has(q.id));
        // A lesson on something else may still ask about it.
        const questions = score > 0.5 ? all : same && strong.length > 0 ? all.filter((q) => fit(wanted, q.prompt) >= 0.99) : [];
        if (questions.length > 0) lessons.push({ source: { kind: 'lesson', courseId: course.id, lessonId: lesson.id, title: lesson.title, questions }, own, score: score > 0.5 ? score + (same ? 1 : 0) + 0.5 / wordsOf(lesson.title).length : 0.4 });
      }
    }
  }
  // Where a lesson has the topic for its name, the rest of its unit is about something else.
  const units = lessons.some((x) => x.own > 0.5) ? lessons.filter((x) => x.own > 0.5 || x.score < 0.5) : lessons;
  const drills: Source[] = everything ? [] : drillsFor(topic.name).map((drill) => ({ kind: 'drill', drill }));
  return [...units.sort((a, b) => b.score - a.score).map((x) => x.source), ...drills, ...cardsFor(wanted, subject, cards)];
}

/** Drills that practise a topic of this name. */
export const drillsFor = (topic: string): string[] => DRILLS.filter((d) => DRILL_WORDS[d.id]?.test(topic)).map((d) => d.id);

const numbers = (text: string) => (text.match(/\d+/g) ?? []).map(Number);

function cardsFor(wanted: readonly Wanted[], subject: string, cards: readonly OwnCard[]): CardSource[] {
  const decks = new Map<string, OwnCard[]>();
  for (const card of cards) decks.set(card.deck, [...(decks.get(card.deck) ?? []), card]);
  const key = fullKey(subject);
  const wantedNumbers = wanted.flatMap((w) => numbers(w.stem));
  return [...decks].flatMap(([deck, all]): CardSource[] => {
    const inSubject = key !== '' && (fullKey(deck) === key || wordsOf(deck).some((w) => fullKey(w) === key && w.length > 1));
    const other = numbers(deck);
    if (wantedNumbers.length > 0 && other.length > 0 && !other.some((n) => wantedNumbers.includes(n))) return [];
    const named = wanted.length > 0 && fit(wanted, deck) > 0.5;
    if (named || (inSubject && wanted.every((w) => w.weight < 1))) return [{ kind: 'cards', deck, cards: all }];
    const about = inSubject ? all.filter((c) => fit(wanted, `${c.front} ${c.back}`) > 0.5) : [];
    return about.length > 0 ? [{ kind: 'cards', deck, cards: about }] : [];
  });
}

// ---------- Putting the test together ----------

export type PaperItem = { id: string; topicId: string } & (
  | { from: 'course'; courseId: string; lessonId: string; question: Question }
  | { from: 'drill'; problem: DrillProblem }
  | { from: 'card'; card: OwnCard }
  | { from: 'own' }
);

const shuffled = <T>(list: readonly T[], rng: Rng): T[] => {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
};

/** An address that may be written in many ways, which only the drill itself can check, stays in the drills. */
const TYPED = new Set<DrillProblem['type']>(['int', 'number', 'bin', 'hex', 'ip', 'fraction', 'set', 'ipv6short', 'ipv6full']);
/** New problems from one drill in a test: a few beside other sources, more when it is all there is. */
const PER_DRILL = 3;
const ALONE = 8;

function* pool(topic: Topic, sources: readonly Source[], rng: Rng, taken: Set<string>): Generator<PaperItem> {
  const key = (i: number) => `${topic.id}#${i}`;
  let n = 0;
  const lessons = sources.filter((s) => s.kind === 'lesson');
  const queues: PaperItem[][] = [];
  for (const s of lessons) {
    const groups = new Set<string>();
    queues.push(shuffled(s.questions, rng).flatMap((question): PaperItem[] => {
      if (question.variantGroup && groups.has(question.variantGroup)) return [];
      if (question.variantGroup) groups.add(question.variantGroup);
      return [{ id: '', topicId: topic.id, from: 'course', courseId: s.courseId, lessonId: s.lessonId, question }];
    }));
  }
  for (const s of sources) {
    if (s.kind === 'drill') {
      const made = new Map<string, DrillProblem>();
      const most = sources.length === 1 ? ALONE : PER_DRILL;
      for (let i = 0; i < most * 3 && made.size < most; i += 1) {
        const problem = makeProblem(s.drill, topic.hard as Level, rng);
        if (problem && TYPED.has(problem.type)) made.set(JSON.stringify(problem.prompt), problem);
      }
      queues.push([...made.values()].map((problem) => ({ id: '', topicId: topic.id, from: 'drill', problem })));
    }
    if (s.kind === 'cards') queues.push(shuffled(s.cards.filter(isPlain), rng).map((card) => ({ id: '', topicId: topic.id, from: 'card', card })));
  }
  // One from each in turn, so a test is not all from the first lesson.
  for (let round = 0; queues.some((q) => q.length > round); round += 1) {
    for (const queue of queues) {
      const item = queue[round];
      if (!item) continue;
      const mark = item.from === 'course' ? `${item.courseId}/${item.question.id}` : item.from === 'card' ? `card/${item.card.id}` : '';
      if (mark && taken.has(mark)) continue;
      if (mark) taken.add(mark);
      yield { ...item, id: key(n) };
      n += 1;
    }
  }
}

export interface TopicSources {
  topic: Topic;
  sources: readonly Source[];
}

/** Hard topics and shaky ones are asked about more. Each topic gets at least one question, in the order they were listed. */
export function buildPaper(parts: readonly TopicSources[], size: number, seed: number): PaperItem[] {
  const rng = seededRng(seed);
  const taken = new Set<string>();
  const rows = parts.map(({ topic, sources }) => ({ topic, weight: topic.hard + (3 - topic.known) * 0.5, items: [] as PaperItem[], source: pool(topic, sources, rng, taken), empty: false }));
  let count = 0;
  for (const row of rows) {
    const first = row.source.next();
    if (first.done) row.empty = true;
    row.items.push(first.done ? { id: `${row.topic.id}#own`, topicId: row.topic.id, from: 'own' } : first.value);
    count += 1;
  }
  while (count < size) {
    const next = rows.filter((r) => !r.empty).sort((a, b) => a.items.length / a.weight - b.items.length / b.weight)[0];
    if (!next) break;
    const item = next.source.next();
    if (item.done) next.empty = true;
    else {
      next.items.push(item.value);
      count += 1;
    }
  }
  return rows.flatMap((r) => r.items);
}

/** Minutes for the whole test. */
export function paperMinutes(items: readonly PaperItem[]): number {
  const seconds = (item: PaperItem) => {
    if (item.from === 'own') return 300;
    if (item.from === 'card') return 40;
    if (item.from === 'drill') return 120;
    return { written: 240, chess: 120, numeric: 120, code: 300, sql: 240, shell: 120, trace: 180 }[item.question.kind as string] ?? 70;
  };
  return Math.max(5, Math.ceil(items.reduce((n, x) => n + seconds(x), 0) / 60));
}

// ---------- Marking it ----------

/** Cards and answers in own words are marked by the learner, with the answer next to them. */
export const isSelfMarked = (item: PaperItem): boolean => item.from === 'card' || item.from === 'own';

/** What a question counts for: right, half or nothing. Missing ones count for nothing. */
export type Scores = Readonly<Record<string, number>>;

export function markPaper(items: readonly PaperItem[], scores: Scores, now: Date = new Date()): Paper {
  const parts = new Map<string, PaperPart>();
  for (const item of items) {
    const part = parts.get(item.topicId) ?? { topic: item.topicId, right: 0, total: 0 };
    parts.set(item.topicId, { ...part, right: part.right + (scores[item.id] ?? 0), total: part.total + 1 });
  }
  const list = [...parts.values()];
  return { at: now.toISOString(), right: list.reduce((n, p) => n + p.right, 0), total: items.length, parts: list };
}

export const percentOf = ({ right, total }: Pick<Paper, 'right' | 'total'>): number => (total > 0 ? Math.round((right / total) * 100) : 0);

/** German mark for a share of the points, on the common key: 92, 81, 67, 50, 30. */
export function markOf(percent: number): number {
  const at = [92, 81, 67, 50, 30].findIndex((n) => percent >= n);
  return at < 0 ? 6 : at + 1;
}

/** 15 to 0 points, as the upper classes are marked. */
export function pointsOf(percent: number): number {
  const at = [95, 90, 85, 80, 75, 70, 65, 60, 55, 50, 45, 40, 33, 27, 20].findIndex((n) => percent >= n);
  return at < 0 ? 0 : 15 - at;
}

export const scoreIn = (scale: MarkScale, percent: number): number => (scale === 'points' ? pointsOf(percent) : scale === 'percent' ? percent : markOf(percent));

export const wentBy = (share: number): StudyLog['went'] => (share >= 0.8 ? 'good' : share >= 0.5 ? 'ok' : 'bad');

/** One question says little, so the rating only moves a step for it. */
export function knownBy(known: Known, { right, total }: Pick<PaperPart, 'right' | 'total'>): Known {
  if (total === 0) return known;
  const share = right / total;
  const shown: Known = share >= 0.95 && total >= 5 ? 3 : share >= 0.8 ? 2 : share >= 0.5 ? 1 : 0;
  const step = total >= 3 ? 3 : 1;
  // Knowing it well is a claim one good test does not prove, but does not deny either.
  if (shown === 2 && known === 3) return 3;
  return Math.max(0, Math.min(3, Math.max(known - step, Math.min(known + step, shown)))) as Known;
}

/** Keeps the result with the test and lets the plan follow it. */
export function applyPaper(tasks: readonly Task[], id: string, paper: Paper, topics: readonly Topic[]): Task[] {
  return tasks.map((t) => {
    if (t.id !== id || t.kind !== 'test') return t;
    const part = new Map(paper.parts.map((p) => [p.topic, p]));
    const log: StudyLog[] = paper.parts.map((p) => ({ topic: p.topic, at: paper.at, went: wentBy(p.right / p.total) }));
    return {
      ...t,
      topics: topics.map((x) => ({ ...x, known: part.has(x.id) ? knownBy(x.known, part.get(x.id)!) : x.known })),
      log: [...(t.log ?? []), ...log, { topic: '', at: paper.at, went: wentBy(paper.right / paper.total) }],
      papers: [...(t.papers ?? []), paper],
      changedAt: paper.at
    };
  });
}
