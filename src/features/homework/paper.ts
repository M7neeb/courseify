import { cardMarkdown, compareTyped, type CardGrade } from '../../core/ownCards.ts';
import { localDecimals, type DrillProblem, type Line } from '../../core/drills.ts';
import type { PaperItem } from '../../core/practiceTest.ts';
import type { Question } from '../../core/types.ts';
import { tIn } from '../../i18n/i18n.ts';

function lineText(line: Line, lang: string): string {
  if ('tex' in line) return `$$${localDecimals(line.tex, lang, true)}$$`;
  if ('mono' in line) return `\`${line.mono}\``;
  return tIn(lang, line.k, Object.fromEntries(Object.entries(line.v ?? {}).map(([k, v]) => [k, localDecimals(String(v), lang)])));
}

/** Other ways to write the same answer. */
function spellings({ answer, type }: DrillProblem): string[] {
  const bare = answer.replace(/\s/g, '');
  if (type === 'bin') return [bare, answer, bare.replace(/^0+(?=\d)/, ''), `0b${bare}`];
  if (type === 'hex') return [bare, answer, bare.replace(/^0+(?=.)/, ''), `0x${bare}`, `${bare}h`];
  if (type === 'set') {
    // "2; -3", "-3 und 2", "x1 = 2, x2 = -3": the order and the way to join them are free.
    const [a, b] = bare.split(',') as [string, string];
    const joins = [', ', ',', '; ', ';', ' und ', ' and ', ' oder ', ' or ', ' '];
    return [answer, ...[[a, b], [b, a]].flatMap(([p, q]) => [...joins.map((j) => `${p}${j}${q}`), ...[', ', '; ', ' und ', ' and '].flatMap((j) => [`x1 = ${p}${j}x2 = ${q}`, `x1=${p}${j}x2=${q}`])])];
  }
  return [answer, bare];
}

function drillQuestion(id: string, problem: DrillProblem, lang: string): Question {
  const prompt = problem.prompt.map((line) => lineText(line, lang)).join('\n\n');
  const explanation = problem.steps.map((line) => lineText(line, lang)).join('\n\n');
  if (problem.type === 'int' || problem.type === 'number' || (problem.type === 'set' && !problem.answer.includes(','))) {
    return { id, kind: 'numeric', prompt: problem.unit ? `${prompt}\n\n${tIn(lang, 'paper.inUnit', { unit: problem.unit })}` : prompt, answer: Number(problem.answer), tolerance: problem.tolerance ?? Math.abs(Number(problem.answer)) * 1e-9, explanation };
  }
  return { id, kind: 'short-answer', prompt, answer: [...new Set(spellings(problem))], explanation };
}

/** A question of the test as the quiz shows it. */
export function questionOf(item: PaperItem, topic: string, lang: string): Question {
  if (item.from === 'course') return { ...item.question, id: item.id };
  if (item.from === 'drill') return drillQuestion(item.id, item.problem, lang);
  if (item.from === 'card') return { id: item.id, kind: 'written', prompt: cardMarkdown(item.card.front), answer: '', points: [] };
  return { id: item.id, kind: 'written', prompt: tIn(lang, 'paper.ownWords', { topic }), answer: '', points: [] };
}

/** What the learner's own marking starts from. Only a card has something to compare with. */
export const firstGuess = (item: PaperItem, given: string): number | undefined =>
  !given.trim() ? 0 : item.from === 'card' && compareTyped(given, item.card.back) === 'right' ? 1 : undefined;

export const cardGrade = (score: number): CardGrade => (score >= 1 ? 'good' : score > 0 ? 'hard' : 'again');
