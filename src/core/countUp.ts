// Numbers on Home and Stats move only when they changed since the learner last saw them: points
// after a lesson count up, a page opened twice in a row stays still.

/** Where to start counting from, or null to just show the number. */
export function countFrom(last: unknown, value: number): number | null {
  if (typeof last !== 'number' || !Number.isFinite(last) || last === value) return null;
  return last;
}

/** How long the count takes: longer for bigger jumps, never long enough to wait on. */
export function countMs(from: number, to: number): number {
  const jump = Math.abs(to - from);
  return Math.round(Math.min(1100, 450 + Math.log10(jump + 1) * 220));
}

/** The number partway through the count, eased so it slows down near the end. */
export function countAt(from: number, to: number, k: number): number {
  const t = Math.min(1, Math.max(0, k));
  return Math.round(from + (to - from) * (1 - (1 - t) ** 3));
}
