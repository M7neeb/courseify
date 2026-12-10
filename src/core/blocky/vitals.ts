// Survival health, hunger and air. Health and hunger run 0..20 (shown as 10 icons), air 0..10 seconds.

export const MAX_HEALTH = 20;
export const MAX_HUNGER = 20;
export const MAX_AIR = 10;
/** Seconds between a point healed (well fed) or lost (starving). */
const SLOW = 4;
/** Timers add up tenths of a second; without this, ten of them come to 0.9999 and a point lands late. */
const EPS = 1e-6;

export type DeathCause = 'fall' | 'drown' | 'creature';

export interface Vitals {
  health: number;
  hunger: number;
  air: number;
}

/** Timers that need no saving: they only shift a point by a few seconds. */
export interface VitalClocks {
  /** Builds up with time and effort; each whole point costs one hunger point. */
  tired: number;
  heal: number;
  drown: number;
}

export const fullVitals = (): Vitals => ({ health: MAX_HEALTH, hunger: MAX_HUNGER, air: MAX_AIR });
export const freshClocks = (): VitalClocks => ({ tired: 0, heal: 0, drown: 0 });

export interface Activity {
  /** The player's head is in water. */
  underwater: boolean;
  running: boolean;
  /** Jumps since the last tick. */
  jumps: number;
}

/** Advances by dt seconds. Returns the cause when this tick killed the player. */
export function tick(v: Vitals, c: VitalClocks, dt: number, act: Activity): DeathCause | null {
  if (v.health <= 0) return null;
  c.tired += dt * (act.running ? 0.06 : 0.025) + act.jumps * 0.05;
  while (c.tired >= 1 - EPS) {
    c.tired = Math.max(0, c.tired - 1);
    v.hunger = Math.max(0, v.hunger - 1);
  }

  if (act.underwater) {
    v.air = Math.max(0, v.air - dt);
    if (v.air === 0) {
      c.drown += dt;
      while (c.drown >= 1 - EPS) {
        c.drown = Math.max(0, c.drown - 1);
        v.health = Math.max(0, v.health - 2);
      }
      if (v.health === 0) return 'drown';
    }
  } else {
    v.air = Math.min(MAX_AIR, v.air + dt * 4);
    c.drown = 0;
  }

  if (v.hunger >= 18 && v.health < MAX_HEALTH) {
    c.heal += dt;
    if (c.heal >= SLOW - EPS) {
      c.heal = Math.max(0, c.heal - SLOW);
      v.health += 1;
      c.tired += 0.5;
    }
  } else if (v.hunger === 0 && v.health > 1) {
    // Hunger hurts but never kills on its own.
    c.heal += dt;
    if (c.heal >= SLOW - EPS) {
      c.heal = Math.max(0, c.heal - SLOW);
      v.health -= 1;
    }
  } else c.heal = 0;
  return null;
}

/** A landing after falling `blocks` blocks. Returns 'fall' when it killed. */
export function land(v: Vitals, blocks: number): DeathCause | null {
  const hurt = Math.floor(blocks - 3);
  if (hurt <= 0 || v.health <= 0) return null;
  v.health = Math.max(0, v.health - hurt);
  return v.health === 0 ? 'fall' : null;
}

/** A hit from a creature. Returns 'creature' when it killed. */
export function hurt(v: Vitals, points: number): DeathCause | null {
  if (points <= 0 || v.health <= 0) return null;
  v.health = Math.max(0, v.health - points);
  return v.health === 0 ? 'creature' : null;
}

/** Eats food worth `points`. False when already full. */
export function eat(v: Vitals, points: number): boolean {
  if (v.hunger >= MAX_HUNGER) return false;
  v.hunger = Math.min(MAX_HUNGER, v.hunger + points);
  return true;
}
