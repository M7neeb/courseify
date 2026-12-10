// Seeded value noise. Small and deterministic, so the same seed always grows the same world.

/** A 32-bit hash of integer coordinates and a seed, as a number in [0, 1). */
export function hash3(seed: number, x: number, y: number, z: number): number {
  let h = (seed | 0) ^ Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967296;
}

const fade = (t: number) => t * t * (3 - 2 * t);
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Smooth noise in [0, 1). */
export function noise2(seed: number, x: number, z: number): number {
  const x0 = Math.floor(x);
  const z0 = Math.floor(z);
  const tx = fade(x - x0);
  const tz = fade(z - z0);
  const a = lerp(hash3(seed, x0, 0, z0), hash3(seed, x0 + 1, 0, z0), tx);
  const b = lerp(hash3(seed, x0, 0, z0 + 1), hash3(seed, x0 + 1, 0, z0 + 1), tx);
  return lerp(a, b, tz);
}

export function noise3(seed: number, x: number, y: number, z: number): number {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const z0 = Math.floor(z);
  const tx = fade(x - x0);
  const ty = fade(y - y0);
  const tz = fade(z - z0);
  const c = (dx: number, dy: number, dz: number) => hash3(seed, x0 + dx, y0 + dy, z0 + dz);
  const y00 = lerp(lerp(c(0, 0, 0), c(1, 0, 0), tx), lerp(c(0, 0, 1), c(1, 0, 1), tx), tz);
  const y11 = lerp(lerp(c(0, 1, 0), c(1, 1, 0), tx), lerp(c(0, 1, 1), c(1, 1, 1), tx), tz);
  return lerp(y00, y11, ty);
}

/** Several octaves of noise2, in [0, 1). */
export function fbm2(seed: number, x: number, z: number, octaves = 4): number {
  let sum = 0;
  let amp = 1;
  let total = 0;
  let f = 1;
  for (let i = 0; i < octaves; i++) {
    sum += noise2(seed + i * 101, x * f, z * f) * amp;
    total += amp;
    amp *= 0.5;
    f *= 2;
  }
  return sum / total;
}
