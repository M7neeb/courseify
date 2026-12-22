import type { QuestionRun } from '../tests/questionnaire.ts';
import type { SpeedRun } from '../tests/speed.ts';
import type { ReactionRun } from '../tests/reaction.ts';
import type { TypingRun } from '../tests/typing.ts';
import type { SureRun } from '../tests/sure.ts';
import type { IqAttempt } from './attempt.ts';

/** Everything the Tests pages save. */
export interface IqRecord {
  attempts: IqAttempt[];
  /** Puzzle ids this device has shown, so a retake can prefer new ones. */
  seen: string[];
  /** Left out while empty, as in records from before these tests existed. */
  speed?: SpeedRun[];
  personality?: QuestionRun[];
  interests?: QuestionRun[];
  typing?: TypingRun[];
  reaction?: ReactionRun[];
  sure?: SureRun[];
}

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

function looksLikeAttempt(v: unknown): v is IqAttempt {
  return (
    isObject(v) &&
    typeof v.id === 'string' &&
    typeof v.startedAt === 'string' &&
    isObject(v.form) &&
    Array.isArray(v.responses) &&
    Array.isArray(v.partOrder) &&
    (v.lang === 'en' || v.lang === 'de')
  );
}

const looksLikeSpeed = (v: unknown): v is SpeedRun =>
  isObject(v) && typeof v.id === 'string' && typeof v.at === 'string' && Number.isFinite(v.right) && Number.isFinite(v.wrong);

const looksLikeTyping = (v: unknown): v is TypingRun =>
  isObject(v) && typeof v.id === 'string' && typeof v.at === 'string' && (v.on === 'keyboard' || v.on === 'touch') && Number.isFinite(v.wpm) && Number.isFinite(v.errors);

const looksLikeReaction = (v: unknown): v is ReactionRun =>
  isObject(v) && typeof v.id === 'string' && typeof v.at === 'string' && [v.simple, v.side, v.wrong].every(Number.isFinite);

const looksLikeSure = (v: unknown): v is SureRun =>
  isObject(v) && typeof v.id === 'string' && typeof v.at === 'string' && Array.isArray(v.answers) &&
  v.answers.every((a) => isObject(a) && typeof a.q === 'string' && typeof a.sure === 'number' && a.sure >= 50 && a.sure <= 100 && typeof a.right === 'boolean');

const looksLikeAnswers = (v: unknown): v is QuestionRun =>
  isObject(v) && typeof v.id === 'string' && typeof v.startedAt === 'string' && Array.isArray(v.answers);

const list = <T>(v: unknown, ok: (x: unknown) => x is T): T[] => (Array.isArray(v) ? v.filter(ok) : []);

type Extras = Pick<IqRecord, 'speed' | 'personality' | 'interests' | 'typing' | 'reaction' | 'sure'>;
const extras = ({ speed, personality, interests, typing, reaction, sure }: Extras): Extras => ({
  ...(speed?.length ? { speed } : {}),
  ...(personality?.length ? { personality } : {}),
  ...(interests?.length ? { interests } : {}),
  ...(typing?.length ? { typing } : {}),
  ...(reaction?.length ? { reaction } : {}),
  ...(sure?.length ? { sure } : {})
});

/** One of each id, sorted; the first list wins where both have it, unless only the other is finished. */
function union<T extends { id: string; finishedAt?: string }>(mine: T[], theirs: T[]): T[] {
  const out = new Map(mine.map((x) => [x.id, x]));
  for (const x of theirs) {
    const have = out.get(x.id);
    if (!have || (x.finishedAt && !have.finishedAt)) out.set(x.id, x);
  }
  return [...out.values()].sort((a, b) => (a.id < b.id ? -1 : 1));
}

/** Like the attempts: an open questionnaire stays on the device where it was started. */
const answered = (mine: QuestionRun[] = [], theirs: QuestionRun[] = []) => union(mine, theirs.filter((r) => r.finishedAt));
const mergeExtras = (mine: IqRecord, theirs: IqRecord) =>
  extras({
    speed: union(mine.speed ?? [], theirs.speed ?? []),
    personality: answered(mine.personality, theirs.personality),
    interests: answered(mine.interests, theirs.interests),
    typing: union(mine.typing ?? [], theirs.typing ?? []),
    reaction: union(mine.reaction ?? [], theirs.reaction ?? []),
    sure: union(mine.sure ?? [], theirs.sure ?? [])
  });

export function readIq(raw: unknown): IqRecord {
  if (!isObject(raw)) return { attempts: [], seen: [] };
  const attempts = Array.isArray(raw.attempts) ? raw.attempts.filter(looksLikeAttempt) : [];
  const seen = Array.isArray(raw.seen) ? raw.seen.filter((s): s is string => typeof s === 'string') : [];
  return {
    attempts,
    seen,
    ...extras({
      speed: list(raw.speed, looksLikeSpeed),
      personality: list(raw.personality, looksLikeAnswers),
      interests: list(raw.interests, looksLikeAnswers),
      typing: list(raw.typing, looksLikeTyping),
      reaction: list(raw.reaction, looksLikeReaction),
      sure: list(raw.sure, looksLikeSure)
    })
  };
}

const sorted = (r: IqRecord): IqRecord => ({
  attempts: [...r.attempts].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)),
  seen: [...new Set(r.seen)].sort()
});

/**
 * Finished attempts from both sides are kept. An attempt still in progress stays on the device where
 * it started, since only that device can carry on with it.
 */
export function mergeIq(local: IqRecord | undefined, remote: IqRecord | undefined): IqRecord {
  const l = readIq(local);
  const r = readIq(remote);
  const out = new Map<string, IqAttempt>();
  for (const a of l.attempts) out.set(a.id, a);
  for (const a of r.attempts) {
    if (!a.finishedAt) continue;
    const mine = out.get(a.id);
    if (!mine || !mine.finishedAt) out.set(a.id, a);
  }
  return { ...sorted({ attempts: [...out.values()], seen: [...l.seen, ...r.seen] }), ...mergeExtras(l, r) };
}

/** A restored backup adds its attempts; one from before the IQ test existed changes nothing. */
export function restoreIq(current: IqRecord | undefined, fromBackup: IqRecord | undefined): IqRecord {
  if (fromBackup === undefined) return readIq(current);
  const c = readIq(current);
  const b = readIq(fromBackup);
  const out = new Map<string, IqAttempt>();
  for (const a of b.attempts) if (a.finishedAt) out.set(a.id, a);
  for (const a of c.attempts) out.set(a.id, a);
  return { ...sorted({ attempts: [...out.values()], seen: [...c.seen, ...b.seen] }), ...mergeExtras(c, b) };
}
