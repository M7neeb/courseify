// The version of the app. Shown in Settings so it is easy to tell which one is running.
// What is new in it stands in core/news.ts: every version has an entry there.

export const VERSION = '1.112.0';

/** The last version from before the "What's new" page. Who used the app without a note of what they saw starts from here. */
export const BEFORE_NEWS = '1.105.0';

const VERSION_FORM = /^\d+\.\d+\.\d+$/;

/** A version from a file, or nothing. */
export const readVersionText = (raw: unknown): string => (typeof raw === 'string' && VERSION_FORM.test(raw) ? raw : '');

/** Above 0 when `a` is newer than `b`. Anything that is no version counts as the oldest. */
export function compareVersions(a: string, b: string): number {
  const parts = (v: string) => (VERSION_FORM.test(v) ? v.split('.').map(Number) : [-1, 0, 0]);
  const [x, y] = [parts(a), parts(b)];
  for (let i = 0; i < 3; i += 1) if (x[i] !== y[i]) return x[i]! - y[i]!;
  return 0;
}

export const newerVersion = (a: string, b: string): string => (compareVersions(a, b) >= 0 ? a : b);
