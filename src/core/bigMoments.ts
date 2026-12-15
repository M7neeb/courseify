// The few moments that get a full-screen celebration: streak days 7, 30, 100 and 365, and
// finishing every lesson of a course. Each is shown once. The first time this runs it only takes
// note of what is already reached, so an update does not replay old milestones.

export const STREAK_MILESTONES = [7, 30, 100, 365] as const;

export interface MomentsSeen {
  streak: number[];
  courses: string[];
}

export type Moment = { kind: 'streak'; days: number } | { kind: 'course'; courseId: string };

export function nextMoment(
  seen: MomentsSeen | null,
  streak: number,
  finished: readonly string[]
): { moment: Moment | null; seen: MomentsSeen } {
  const reached = STREAK_MILESTONES.filter((m) => m <= streak);
  if (!seen) return { moment: null, seen: { streak: [...reached], courses: [...finished] } };

  // A broken streak can earn its milestones again.
  const streakSeen = seen.streak.filter((m) => m <= streak);
  const course = finished.find((id) => !seen.courses.includes(id));
  if (course) {
    return { moment: { kind: 'course', courseId: course }, seen: { streak: streakSeen, courses: [...seen.courses, course] } };
  }
  const fresh = reached.filter((m) => !streakSeen.includes(m));
  if (fresh.length > 0) {
    // After a long gap in opening the app only the highest new milestone is shown.
    const days = fresh[fresh.length - 1]!;
    return { moment: { kind: 'streak', days }, seen: { streak: [...streakSeen, ...fresh], courses: seen.courses } };
  }
  return { moment: null, seen: { streak: streakSeen, courses: seen.courses } };
}

/** Reads what was stored, or null when there is nothing usable. */
export function parseSeen(raw: string | null): MomentsSeen | null {
  if (!raw) return null;
  try {
    const v = JSON.parse(raw) as Partial<MomentsSeen>;
    if (!Array.isArray(v.streak) || !Array.isArray(v.courses)) return null;
    return {
      streak: v.streak.filter((n): n is number => typeof n === 'number'),
      courses: v.courses.filter((s): s is string => typeof s === 'string')
    };
  } catch {
    return null;
  }
}

/** Streak milestones the full-screen moment already announces; their toast would say it twice. */
const SHOWN_BIG = new Set(['streak-7', 'streak-30']);

/** The newly earned milestones that still get the small toast. */
export function milestonesToAnnounce(fresh: readonly string[], celebrations: boolean): string[] {
  return celebrations ? fresh.filter((id) => !SHOWN_BIG.has(id)) : [...fresh];
}
