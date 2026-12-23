// Where things that last several days lie in a row of days.

export interface Span {
  id: string;
  title: string;
  first: string;
  last: string;
}

export interface Bar extends Span {
  /** Column it starts in, and how many it covers. */
  from: number;
  size: number;
  /** Rows from the top, so that two at once don't lie on each other. */
  lane: number;
  /** Goes on before or after this row. */
  before: boolean;
  after: boolean;
}

/** `days` in order, but not always without gaps: a week can leave its weekend out. */
export function barsIn(days: readonly string[], spans: readonly Span[], most = 3): Bar[] {
  const out: Bar[] = [];
  const [start, end] = [days[0], days.at(-1)];
  if (start === undefined || end === undefined) return out;
  for (const s of [...spans].sort((a, b) => a.first.localeCompare(b.first) || b.last.localeCompare(a.last))) {
    const from = days.findIndex((d) => d >= s.first && d <= s.last);
    if (from < 0) continue;
    const size = days.filter((d) => d >= s.first && d <= s.last).length;
    let lane = 0;
    while (out.some((b) => b.lane === lane && b.from < from + size && from < b.from + b.size)) lane += 1;
    if (lane < most) out.push({ ...s, from, size, lane, before: s.first < start, after: s.last > end });
  }
  return out;
}
