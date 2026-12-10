// The time of day. A whole day takes 20 minutes: a long day, a short dusk, the night, then dawn.

/** Seconds in one day. */
export const DAY = 1200;
const DUSK = 540;
const NIGHT = 640;
const DAWN = 1100;

/** Seconds into the current day. */
export const timeOfDay = (time: number) => ((time % DAY) + DAY) % DAY;

/** How much the sky lights the world, 1 at noon and 0 at midnight, easing through dusk and dawn. */
export function daylight(time: number): number {
  const t = timeOfDay(time);
  if (t < DUSK) return 1;
  if (t < NIGHT) return ease(1 - (t - DUSK) / (NIGHT - DUSK));
  if (t < DAWN) return 0;
  return ease((t - DAWN) / (DAY - DAWN));
}

const ease = (k: number) => k * k * (3 - 2 * k);

/** Dark enough for glooms outside and for sleeping. */
export const isNight = (time: number) => daylight(time) < 0.3;

/** Day 1, 2, 3 ... */
export const dayNumber = (time: number) => Math.floor(Math.max(0, time) / DAY) + 1;

/** The next morning after `time`: the start of the following day. */
export const nextMorning = (time: number) => (Math.floor(time / DAY) + 1) * DAY;

/** How strongly sky light counts at this time: full by day, a little under half under the night sky. */
export const skyStrength = (time: number) => 0.45 + 0.55 * daylight(time);

/**
 * On-screen brightness (0..1) of a spot with these sky and torch levels. Each level less is 15% darker, as
 * the mesh shader does it; the two must agree, or creatures would glow against the land.
 */
export function brightness(sky: number, torch: number, strength: number): number {
  return Math.max(0.03, Math.pow(0.85, 15 - Math.max(sky * strength, torch)));
}
