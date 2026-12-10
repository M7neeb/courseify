// The creatures of Blocky. Mossbacks are calm animals with moss on their backs that wander the grass;
// glooms are dark hopping cubes that come out where it is dark and go for the player. They are not saved:
// they come and go around wherever the player is.

import { GRASS, WATER, isOpaque, isSolid } from './blocks.ts';
import { MOSS, RAW_MEAT } from './items.ts';
import { HEIGHT } from './terrain.ts';
import { newPlayer, step, type Body, type MoveInput, type Player } from './physics.ts';

export type Kind = 'mossback' | 'gloom';

export interface KindDef {
  body: Body;
  health: number;
  /** Walking speed as a share of the player's. */
  pace: number;
}

export const KINDS: Record<Kind, KindDef> = {
  mossback: { body: { half: 0.45, height: 0.95 }, health: 8, pace: 0.4 },
  gloom: { body: { half: 0.4, height: 0.85 }, health: 10, pace: 0.6 }
};

/** A gloom notices the player this close along the ground, when the player is no more than REACH above or below. */
export const SIGHT = 24;
const REACH = 10;
/** Damage of a gloom's touch, and the seconds between touches. */
export const BITE = 3;
const BITE_EVERY = 1;
/** Seconds a gloom lasts in daylight. */
const FADE = 2;

export interface Creature extends Player {
  id: number;
  kind: Kind;
  health: number;
  /** Seconds left of the red flash after a hit. */
  hurt: number;
  /** Seconds left of running away (mossbacks, after a hit). */
  flee: number;
  /** Seconds until the next change of mind. */
  think: number;
  walking: boolean;
  cooldown: number;
  /** 0..1: how far a gloom has faded in daylight. */
  fade: number;
  /** Seconds left of going sideways round something in the way of a chase, and which way (1 or -1). */
  detour: number;
  side: number;
}

export interface Surroundings {
  solid: (x: number, y: number, z: number) => boolean;
  water: (x: number, y: number, z: number) => boolean;
  /** The player's feet, or null when there is nobody to go after (dead, or building mode for glooms). */
  target: { x: number; y: number; z: number } | null;
  /** Daylight falls on this spot now. */
  sunlit: (x: number, y: number, z: number) => boolean;
  rand: () => number;
}

export function newCreature(id: number, kind: Kind, x: number, y: number, z: number, yaw = 0): Creature {
  return { ...newPlayer(x, y, z), yaw, id, kind, health: KINDS[kind].health, hurt: 0, flee: 0, think: 0, walking: false, cooldown: 0, fade: 0, detour: 0, side: 1 };
}

/** The yaw that faces from a to b (yaw 0 looks along -z, as for the player). */
export const yawTo = (ax: number, az: number, bx: number, bz: number) => Math.atan2(-(bx - ax), -(bz - az));

/** One step of a creature's life. Returns 'bite' when a gloom touched the player, 'gone' when it faded away. */
export function update(c: Creature, dt: number, s: Surroundings): 'bite' | 'gone' | null {
  const def = KINDS[c.kind];
  c.hurt = Math.max(0, c.hurt - dt);
  c.flee = Math.max(0, c.flee - dt);
  c.cooldown = Math.max(0, c.cooldown - dt);
  c.think -= dt;
  c.detour = Math.max(0, c.detour - dt);
  const t = s.target;
  const near = t && Math.hypot(t.x - c.x, t.z - c.z) < SIGHT && Math.abs(t.y - c.y) <= REACH;

  // Wandering is slower than a chase or an escape.
  let pace = def.pace * 0.6;
  if (c.kind === 'mossback' && c.flee > 0 && t) {
    c.yaw = yawTo(t.x, t.z, c.x, c.z);
    c.walking = true;
    pace = 0.75;
  } else if (c.kind === 'gloom' && near) {
    c.yaw = yawTo(c.x, c.z, t.x, t.z);
    // A hop clears one block, not two: go sideways for a while, and try the other way if that is blocked too.
    if (c.detour === 0 && tall(c, c.yaw, s)) {
      c.detour = 1.5;
      c.side = s.rand() < 0.5 ? 1 : -1;
    }
    if (c.detour > 0) {
      if (tall(c, c.yaw + (c.side * Math.PI) / 2, s)) c.side = -c.side;
      c.yaw += (c.side * Math.PI) / 2;
    }
    c.walking = true;
    pace = def.pace;
  } else if (c.think <= 0) {
    // Stand a while or set off somewhere.
    c.walking = s.rand() < 0.6;
    if (c.walking) c.yaw = s.rand() * Math.PI * 2;
    c.think = 2 + s.rand() * 3;
  }

  const input: MoveInput = { forward: c.walking ? pace : 0, strafe: 0, jump: false, down: false, sprint: false };
  if (c.walking && c.onGround) {
    // Glooms move in hops; mossbacks hop only up a step in their way.
    const ax = c.x - Math.sin(c.yaw) * (def.body.half + 0.3);
    const az = c.z - Math.cos(c.yaw) * (def.body.half + 0.3);
    input.jump = c.kind === 'gloom' || s.solid(Math.floor(ax), Math.floor(c.y + 0.1), Math.floor(az));
  }
  if (c.inWater) input.jump = true;
  step(c, input, dt, s.solid, s.water, def.body);

  if (c.kind !== 'gloom') return null;
  if (s.sunlit(Math.floor(c.x), Math.floor(c.y + 0.5), Math.floor(c.z))) {
    c.fade = Math.min(1, c.fade + dt / FADE);
    if (c.fade >= 1) return 'gone';
  } else c.fade = Math.max(0, c.fade - dt / FADE);
  if (t && c.cooldown <= 0 && touches(c, t)) {
    c.cooldown = BITE_EVERY;
    return 'bite';
  }
  return null;
}

/** Something two blocks high just ahead, too tall to hop. */
function tall(c: Creature, yaw: number, s: Surroundings): boolean {
  const ax = Math.floor(c.x - Math.sin(yaw) * (KINDS[c.kind].body.half + 0.3));
  const az = Math.floor(c.z - Math.cos(yaw) * (KINDS[c.kind].body.half + 0.3));
  const y = Math.floor(c.y + 0.1);
  return s.solid(ax, y + 1, az) && (s.solid(ax, y, az) || s.solid(ax, y + 2, az));
}

/** A gloom close enough to the player to touch. */
export function touches(c: Creature, p: { x: number; y: number; z: number }): boolean {
  const reach = KINDS[c.kind].body.half + 0.3 + 0.25;
  return Math.hypot(p.x - c.x, p.z - c.z) < reach && p.y < c.y + KINDS[c.kind].body.height && c.y < p.y + 1.8;
}

/** A hit from the player at (fromX, fromZ). Returns true when it ended the creature. */
export function strike(c: Creature, damage: number, fromX: number, fromZ: number): boolean {
  c.health = Math.max(0, c.health - damage);
  c.hurt = 0.4;
  if (c.kind === 'mossback') c.flee = 4;
  const dx = c.x - fromX;
  const dz = c.z - fromZ;
  const d = Math.hypot(dx, dz) || 1;
  c.vx = (dx / d) * 6;
  c.vz = (dz / d) * 6;
  c.vy = 5;
  c.onGround = false;
  return c.health === 0;
}

/** What a creature leaves behind: [item, count] pairs. */
export function drops(kind: Kind, rand: () => number): [number, number][] {
  if (kind === 'mossback') return [[RAW_MEAT, 1 + Math.floor(rand() * 2)], [MOSS, 1 + Math.floor(rand() * 2)]];
  return [];
}

/** Light at a cell: sky and torch levels 0..15, or null when not worked out yet. */
export type LightAt = (x: number, y: number, z: number) => { sky: number; torch: number } | null;

/**
 * A place for a new creature, a ring of 12 to 24 blocks (mossbacks 16 to 40) around the player, or null.
 * Mossbacks stand on sunlit grass. Glooms need a dark spot (light 3 or less, the sky counting as much as the
 * time of day lets it), at any height: outside at night, in caves at any time.
 */
export function spawnSpot(kind: Kind, get: (x: number, y: number, z: number) => number, light: LightAt, daylight: number, from: { x: number; y: number; z: number }, rand: () => number): [number, number, number] | null {
  const [min, max] = kind === 'mossback' ? [16, 40] : [12, 23];
  const a = rand() * Math.PI * 2;
  const r = min + rand() * (max - min);
  const x = Math.floor(from.x + Math.cos(a) * r);
  const z = Math.floor(from.z + Math.sin(a) * r);
  const open = (y: number) => !isSolid(get(x, y, z)) && get(x, y, z) !== WATER;
  const stand = (y: number) => isOpaque(get(x, y - 1, z)) && isSolid(get(x, y - 1, z)) && open(y) && open(y + 1);

  if (kind === 'mossback') {
    let y = HEIGHT - 1;
    while (y > 1 && !isSolid(get(x, y, z)) && get(x, y, z) !== WATER) y--;
    if (get(x, y, z) !== GRASS || !stand(y + 1)) return null;
    const l = light(x, y + 1, z);
    return l && l.sky >= 13 ? [x + 0.5, y + 1, z + 0.5] : null;
  }
  // Glooms: a random height near the player, then down to the first floor.
  let y = Math.max(2, Math.min(HEIGHT - 3, Math.floor(from.y + (rand() * 2 - 1) * 16)));
  for (let k = 0; k < 10 && y > 1 && !stand(y); k++) y--;
  if (!stand(y)) return null;
  const l = light(x, y, z);
  if (!l || Math.max(l.sky * daylight, l.torch) > 3) return null;
  return [x + 0.5, y, z + 0.5];
}
