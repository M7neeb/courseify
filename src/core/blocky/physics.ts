// Moving the player: walking, sprinting, jumping, swimming and flying, stopped by solid blocks.

export const PLAYER_WIDTH = 0.6;
export const PLAYER_HEIGHT = 1.8;
export const EYE = 1.62;

export const WALK = 4.3;
export const SPRINT = 5.6;
export const FLY = 10.8;
export const GRAVITY = 28;
/** Lifts the feet about 1.25 blocks. */
export const JUMP = 8.4;

export interface Player {
  /** Feet, centre. */
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Looking direction in radians: yaw turns left and right, pitch up and down. */
  yaw: number;
  pitch: number;
  onGround: boolean;
  flying: boolean;
  inWater: boolean;
}

export interface MoveInput {
  /** -1..1: back to forward. */
  forward: number;
  /** -1..1: left to right. */
  strafe: number;
  jump: boolean;
  down: boolean;
  sprint: boolean;
}

export function newPlayer(x: number, y: number, z: number): Player {
  return { x, y, z, vx: 0, vy: 0, vz: 0, yaw: 0, pitch: 0, onGround: false, flying: false, inWater: false };
}

/** The view direction as a unit vector. Yaw 0 looks along -z. */
export function lookDir(p: Pick<Player, 'yaw' | 'pitch'>): [number, number, number] {
  const c = Math.cos(p.pitch);
  return [-Math.sin(p.yaw) * c, Math.sin(p.pitch), -Math.cos(p.yaw) * c];
}

type SolidAt = (x: number, y: number, z: number) => boolean;
type WaterAt = (x: number, y: number, z: number) => boolean;

/** The size of a moving body: half its width and its height. Creatures move with the same rules. */
export interface Body {
  half: number;
  height: number;
}

const HALF = PLAYER_WIDTH / 2;
const PLAYER_BODY: Body = { half: HALF, height: PLAYER_HEIGHT };
const EPS = 1e-4;

function overlaps(p: Player, solid: SolidAt, b: Body): boolean {
  const x0 = Math.floor(p.x - b.half + EPS);
  const x1 = Math.floor(p.x + b.half - EPS);
  const y0 = Math.floor(p.y + EPS);
  const y1 = Math.floor(p.y + b.height - EPS);
  const z0 = Math.floor(p.z - b.half + EPS);
  const z1 = Math.floor(p.z + b.half - EPS);
  for (let y = y0; y <= y1; y++) for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (solid(x, y, z)) return true;
  return false;
}

/** Would a block at x, y, z overlap the player? (Placing one there is refused.) */
export function blockOverlapsPlayer(p: Player, x: number, y: number, z: number): boolean {
  return x + 1 > p.x - HALF && x < p.x + HALF && y + 1 > p.y && y < p.y + PLAYER_HEIGHT && z + 1 > p.z - HALF && z < p.z + HALF;
}

function touchesBelow(p: Player, solid: SolidAt, b: Body): boolean {
  p.y -= 0.01;
  const hit = overlaps(p, solid, b);
  p.y += 0.01;
  return hit;
}

/** Moves along one axis and backs off to the block edge on a collision. Returns true when stopped. */
function moveAxis(p: Player, axis: 'x' | 'y' | 'z', amount: number, solid: SolidAt, b: Body): boolean {
  if (amount === 0) return false;
  p[axis] += amount;
  if (!overlaps(p, solid, b)) return false;
  if (axis === 'y') {
    p.y = amount > 0 ? Math.floor(p.y + b.height) - b.height - EPS : Math.floor(p.y) + 1;
  } else {
    const edge = amount > 0 ? Math.floor(p[axis] + b.half) - b.half - EPS : Math.floor(p[axis] - b.half) + 1 + b.half + EPS;
    p[axis] = edge;
  }
  if (overlaps(p, solid, b)) p[axis] -= amount; // still stuck (a corner): stay where we were
  return true;
}

export function step(p: Player, input: MoveInput, dt: number, solid: SolidAt, water: WaterAt, body: Body = PLAYER_BODY): void {
  // Long frames are split so a fast fall never passes through a block.
  let left = Math.min(dt, 0.25);
  // The 1e-6 stops float leftovers (0.1 - 6/60) from running a near-zero tick.
  while (left > 1e-6) {
    const h = Math.min(left, 1 / 60);
    tick(p, input, h, solid, water, body);
    left -= h;
  }
}

function tick(p: Player, input: MoveInput, dt: number, solid: SolidAt, water: WaterAt, b: Body): void {
  p.inWater = water(Math.floor(p.x), Math.floor(p.y + 0.4), Math.floor(p.z));
  const speed = p.flying ? FLY : (input.sprint ? SPRINT : WALK) * (p.inWater ? 0.55 : 1);
  const f = Math.max(-1, Math.min(1, input.forward));
  const s = Math.max(-1, Math.min(1, input.strafe));
  const len = Math.hypot(f, s);
  const k = len > 1 ? 1 / len : 1;
  const sin = Math.sin(p.yaw);
  const cos = Math.cos(p.yaw);
  // Forward is -z at yaw 0; right is +x.
  const wantX = (-sin * f + cos * s) * k * speed;
  const wantZ = (-cos * f - sin * s) * k * speed;
  // Quick to start and stop on the ground, a little drift in the air.
  const grip = p.onGround || p.flying ? 1 : p.inWater ? 0.15 : 0.08;
  const blend = 1 - Math.pow(1 - grip, dt * 60);
  p.vx += (wantX - p.vx) * blend;
  p.vz += (wantZ - p.vz) * blend;

  if (p.flying) {
    p.vy = (input.jump ? 1 : 0) * FLY * 0.75 - (input.down ? 1 : 0) * FLY * 0.75;
  } else if (p.inWater) {
    p.vy -= GRAVITY * 0.25 * dt;
    if (input.jump) p.vy = Math.min(p.vy + 30 * dt, 3.2);
    p.vy = Math.max(p.vy, -3.5);
  } else {
    if (input.jump && p.onGround) p.vy = JUMP;
    p.vy = Math.max(p.vy - GRAVITY * dt, -60);
  }

  if (moveAxis(p, 'x', p.vx * dt, solid, b)) p.vx = 0;
  if (moveAxis(p, 'z', p.vz * dt, solid, b)) p.vz = 0;
  const falling = p.vy <= 0;
  const hitY = moveAxis(p, 'y', p.vy * dt, solid, b);
  if (hitY) p.vy = 0;
  // Resting on a block counts as standing even on a frame that moved too little to touch it.
  p.onGround = falling && (hitY || (!p.flying && touchesBelow(p, solid, b)));
  if (p.onGround && p.flying) p.flying = false;
}
