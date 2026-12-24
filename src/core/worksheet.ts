// Worksheets from the drills: the same problems as on the screen, for paper. A sheet is described by its
// address alone, so a link or its number brings back exactly this one, with its solutions.

import { drillById, makeProblem, seededRng, type DrillProblem, type Level, type Rng } from './drills.ts';
import { splitCommas } from './commas.ts';
import { DRILL_SHELVES, mixOf, type DrillShelf } from './places.ts';
import { SPELLING_DRILLS, spellingTasks, withoutCapitals, type SpellingDrill, type SpellingTask } from './spelling.ts';
import { verbsOf, type Verb } from './verbs.ts';

export const SHEET_COUNTS = [6, 10, 16, 24] as const;
const LEVELS: readonly Level[] = [1, 2, 3];

export interface SheetSpec {
  shelf: DrillShelf;
  /** The kinds of problem on it, at least one of the shelf. */
  drills: string[];
  level: Level;
  count: number;
  /** Decides the numbers; printed on the sheet. */
  seed: string;
}

export type SheetItem =
  | { kind: 'problem'; drill: string; problem: DrillProblem }
  | { kind: 'verb'; drill: 'verbs'; verb: Verb }
  /** `shown` is what stands on the sheet, `right` the solution. */
  | { kind: 'sentence'; drill: SpellingDrill; task: SpellingTask; shown: string; right: string };

const WORDS = ['verbs', ...SPELLING_DRILLS];
/** Asks to type a number from a list. */
const SCREEN_ONLY = ['ipv6-type'];
/** What a topic has that works on paper. */
export const sheetDrills = (shelf: DrillShelf): string[] => (shelf === 'languages' ? DRILL_SHELVES.languages.filter((id) => WORDS.includes(id)) : mixOf(shelf).filter((id) => !SCREEN_ONLY.includes(id)));
export const SHEET_SHELVES = (Object.keys(DRILL_SHELVES) as DrillShelf[]).filter((s) => sheetDrills(s).length > 0);

export const sheetShelfOf = (drill: string): DrillShelf | undefined => SHEET_SHELVES.find((s) => sheetDrills(s).includes(drill));

// Without letters that are easily mixed up when read off paper.
const LETTERS = 'ACDEFHKMNPRTUVWXY34679';
export const newSeed = (rng: Rng = Math.random): string => Array.from({ length: 4 }, () => LETTERS[Math.floor(rng() * LETTERS.length)]).join('');
const SEED = /^[A-Z0-9]{4}$/;

/** "sheet.maths.2.10.K3F9.linear_percent", what follows `#/drills/`. */
export function sheetId(s: SheetSpec): string {
  const all = sheetDrills(s.shelf);
  const some = all.filter((id) => s.drills.includes(id));
  return ['sheet', s.shelf, s.level, s.count, s.seed, ...(some.length === all.length ? [] : [some.join('_')])].join('.');
}

/** Reads such an address. Anything missing or unknown is filled in; `made` says whether it named a finished sheet. */
export function readSheet(id: string, seed: string): { spec: SheetSpec; made: boolean } {
  const [, first = '', level, count, code = '', drills = ''] = id.split('.');
  const one = sheetShelfOf(first);
  const shelf = SHEET_SHELVES.find((s) => s === first) ?? one ?? 'maths';
  const all = sheetDrills(shelf);
  const some = one ? [first] : all.filter((x) => drills.split('_').includes(x));
  const made = SEED.test(code);
  return {
    spec: {
      shelf,
      drills: some.length > 0 ? some : all,
      level: LEVELS.find((l) => String(l) === level) ?? 1,
      count: SHEET_COUNTS.find((n) => String(n) === count) ?? 10,
      seed: made ? code : seed
    },
    made
  };
}

const seedNumber = (seed: string): number => [...seed].reduce((n, c) => (Math.imul(n, 31) + c.charCodeAt(0)) >>> 0, 7);

function shuffled<T>(list: readonly T[], rng: Rng): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

function sentence(drill: SpellingDrill, task: SpellingTask): SheetItem {
  if (drill === 'commas') return { kind: 'sentence', drill, task, shown: splitCommas(task.text).words.join(' '), right: task.text };
  if (drill === 'capitals') return { kind: 'sentence', drill, task, shown: withoutCapitals(task.text).words.join(' '), right: task.text };
  return { kind: 'sentence', drill, task, shown: task.text, right: task.text.replace('___', task.words?.[0] ?? '') };
}

/** Never the same problem twice on a sheet. */
function* source(drill: string, level: Level, rng: Rng): Generator<SheetItem> {
  if (drill === 'verbs') {
    for (const verb of shuffled(verbsOf(level), rng)) yield { kind: 'verb', drill, verb };
    return;
  }
  const spelling = SPELLING_DRILLS.find((d) => d === drill);
  if (spelling) {
    for (const task of shuffled(spellingTasks(spelling, level), rng)) yield sentence(spelling, task);
    return;
  }
  if (!drillById(drill)) return;
  const seen = new Set<string>();
  for (let tries = 0; tries < 400; tries += 1) {
    const problem = makeProblem(drill, level, rng)!;
    const key = JSON.stringify(problem.prompt);
    if (seen.has(key)) continue;
    seen.add(key);
    yield { kind: 'problem', drill, problem };
  }
}

/** The problems of a sheet: the chosen kinds take turns. */
export function makeSheet(spec: SheetSpec): SheetItem[] {
  const rng = seededRng(seedNumber(spec.seed));
  let sources = spec.drills.map((drill) => source(drill, spec.level, rng));
  const out: SheetItem[] = [];
  while (out.length < spec.count && sources.length > 0) {
    const round = shuffled(sources, rng);
    for (const s of round) {
      if (out.length >= spec.count) break;
      const next = s.next();
      if (next.done) sources = sources.filter((x) => x !== s);
      else out.push(next.value);
    }
  }
  return out;
}

/** Room to work in: harder problems need more lines. */
export const roomFor = (item: SheetItem): number => (item.kind === 'problem' ? Math.min(7, 2 + item.problem.steps.filter((l) => !('k' in l)).length) : 0);
