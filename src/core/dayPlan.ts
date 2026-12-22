// A day with times: school, the way home, what is fixed, then what has to be done, then free time.

export interface DayPrefs {
  /** Minutes from the last lesson until home. */
  way: number;
  /** When to start on a school day, and on a day without school. */
  from: string;
  freeFrom: string;
  /** Nothing is planned after this. */
  to: string;
}

export const DAY_PREFS: DayPrefs = { way: 45, from: '17:00', freeFrom: '11:00', to: '21:00' };

export interface Work {
  key: string;
  minutes: number;
}

export interface Slot {
  start: string;
  end?: string;
}

export type PlanEntry =
  | { kind: 'school'; from: string; to: string }
  | { kind: 'home'; from: string }
  | { kind: 'fixed'; from: string; to: string; index: number }
  | { kind: 'work'; from: string; to: string; key: string }
  | { kind: 'free'; from: string };

export interface DayTimes {
  entries: PlanEntry[];
  /** What the day has no room for. */
  left: Work[];
}

/** A pause between two things, and after coming home before starting early. */
const PAUSE = 10;
const REST = 30;
/** Shorter gaps before something fixed are left alone. */
const SHORTEST = 20;
/** How long something without an end is taken to last. */
const OPEN_END = 60;
const EARLIEST = 9 * 60;

export const toMinutes = (time: string): number => Number(time.slice(0, 2)) * 60 + Number(time.slice(3, 5));
export const toTime = (n: number): string => `${String(Math.floor(Math.min(n, 1439) / 60)).padStart(2, '0')}:${String(Math.min(n, 1439) % 60).padStart(2, '0')}`;
const five = (n: number) => Math.ceil(n / 5) * 5;

interface Placed {
  key: string;
  from: number;
  to: number;
}

function place(work: readonly Work[], busy: readonly { from: number; to: number }[], begin: number, end: number): { placed: Placed[]; left: Work[] } {
  const placed: Placed[] = [];
  const left: Work[] = [];
  let at = begin;
  const skip = () => {
    for (let b = busy.find((x) => at >= x.from && at < x.to); b; b = busy.find((x) => at >= x.from && at < x.to)) at = five(b.to + PAUSE);
  };
  for (const w of work) {
    let rest = Math.max(5, five(w.minutes));
    while (rest > 0) {
      skip();
      const next = busy.reduce((n, b) => (b.from >= at && b.from < n ? b.from : n), Infinity);
      const room = Math.min(next, end) - at;
      if (room >= rest) {
        placed.push({ key: w.key, from: at, to: at + rest });
        at += rest + PAUSE;
        rest = 0;
      } else if (next < end) {
        // The part that fits before it, unless either piece would be too short to be worth it.
        if (room >= SHORTEST && rest - room >= SHORTEST) {
          placed.push({ key: w.key, from: at, to: at + room });
          rest -= room;
        }
        at = next;
      } else {
        left.push({ key: w.key, minutes: rest });
        rest = 0;
      }
    }
  }
  return { placed, left };
}

export function dayTimes({ lessons, fixed, work, prefs, now }: { lessons: readonly Slot[]; fixed: readonly Slot[]; work: readonly Work[]; prefs: DayPrefs; now?: string }): DayTimes {
  const school = lessons.length > 0 ? { from: Math.min(...lessons.map((l) => toMinutes(l.start))), to: Math.max(...lessons.map((l) => toMinutes(l.end ?? l.start))) } : null;
  const home = school ? school.to + prefs.way : 0;
  const slots = fixed.map((f, index) => {
    const from = toMinutes(f.start);
    const to = f.end ? toMinutes(f.end) : from + OPEN_END;
    return { from, to: to > from ? to : 1439, index };
  });
  const busy = [...slots, ...(school ? [{ from: 0, to: home }] : [])];
  const end = toMinutes(prefs.to);
  const wanted = school ? Math.max(home, toMinutes(prefs.from)) : toMinutes(prefs.freeFrom);
  const first = Math.min(wanted, five(school ? home + REST : EARLIEST));

  // A full day starts earlier, rather than leaving something out.
  let begin = five(wanted);
  let result = place(work, busy, begin, end);
  while (result.left.length > 0 && begin - 15 >= first) {
    begin -= 15;
    result = place(work, busy, begin, end);
  }
  // What should have been over by now is put after now; something just begun keeps its time.
  const at = now ? toMinutes(now) : 0;
  if (now && result.placed.some((p) => p.to <= at)) result = place(work, busy, five(at), end);

  const timed: { at: number; entry: PlanEntry }[] = [
    ...(school ? [{ at: school.from, entry: { kind: 'school', from: toTime(school.from), to: toTime(school.to) } as PlanEntry }] : []),
    ...(school && prefs.way > 0 ? [{ at: home, entry: { kind: 'home', from: toTime(home) } as PlanEntry }] : []),
    ...slots.map((s) => ({ at: s.from, entry: { kind: 'fixed', from: toTime(s.from), to: toTime(s.to), index: s.index } as PlanEntry })),
    ...result.placed.map((p) => ({ at: p.from, entry: { kind: 'work', from: toTime(p.from), to: toTime(p.to), key: p.key } as PlanEntry }))
  ].sort((a, b) => a.at - b.at);
  const over = Math.max(home, ...slots.map((s) => s.to), ...result.placed.map((p) => p.to), 0);
  const entries = timed.map((x) => x.entry);
  if (entries.length > 0 && result.left.length === 0 && over < end) entries.push({ kind: 'free', from: toTime(over) });
  return { entries, left: result.left };
}
