// The generated landscape: hills and a few high peaks, beaches and lakes at sea level, caves, ore in the
// stone, trees and the odd berry bush on the grass. A chunk is 16 x 16 columns, 64 blocks high.

import { BERRY_BUSH, COAL_ORE, DEEPROCK, DIRT, GRASS, GRAVEL, IRON_ORE, LEAVES, LOG, SAND, STONE, WATER } from './blocks.ts';
import { fbm2, hash3, noise3 } from './noise.ts';

export const CHUNK = 16;
export const HEIGHT = 64;
export const SEA = 20;

export const index = (x: number, y: number, z: number) => x + z * CHUNK + y * CHUNK * CHUNK;

/** The height of the ground (the top solid block) at a column. */
export function heightAt(seed: number, x: number, z: number): number {
  const hills = (fbm2(seed, x / 96, z / 96, 4) - 0.5) * 2;
  const m = Math.max(0, fbm2(seed + 7, x / 220, z / 220, 3) - 0.52) * 2.4;
  const h = SEA + 2 + hills * 13 + m * m * 34;
  return Math.max(3, Math.min(HEIGHT - 8, Math.floor(h)));
}

/** Where a tree grows: on grass above the beach, not too high up. Returns the trunk height, or 0. */
export function treeAt(seed: number, x: number, z: number, h = heightAt(seed, x, z)): number {
  if (h <= SEA + 1 || h > HEIGHT - 16) return 0;
  const r = hash3(seed + 77, x, 0, z);
  if (r >= 0.011) return 0;
  return 4 + (r < 0.0045 ? 1 : 0);
}

function isCave(seed: number, x: number, y: number, z: number): boolean {
  // Tunnels where two noise fields are both near their middle value.
  const a = noise3(seed + 11, x / 18, y / 12, z / 18);
  if (Math.abs(a - 0.5) > 0.045) return false;
  const b = noise3(seed + 23, x / 18, y / 12, z / 18);
  return Math.abs(b - 0.5) < 0.06;
}

export function generateChunk(seed: number, cx: number, cz: number): Uint8Array {
  const out = new Uint8Array(CHUNK * CHUNK * HEIGHT);
  const ox = cx * CHUNK;
  const oz = cz * CHUNK;
  for (let lz = 0; lz < CHUNK; lz++) {
    for (let lx = 0; lx < CHUNK; lx++) {
      const x = ox + lx;
      const z = oz + lz;
      const h = heightAt(seed, x, z);
      const shore = h <= SEA + 1;
      const deep = h < SEA - 4 && hash3(seed + 5, x >> 2, 0, z >> 2) < 0.5;
      for (let y = 0; y <= Math.max(h, SEA); y++) {
        let id: number;
        if (y === 0) id = DEEPROCK;
        else if (y > h) id = WATER;
        else if (y === h) id = shore ? (deep ? GRAVEL : SAND) : GRASS;
        else if (y > h - 4) id = shore ? (deep ? GRAVEL : SAND) : DIRT;
        else id = STONE;
        if (id === STONE || id === DIRT) {
          if (y >= 2 && y < h - 4 && isCave(seed, x, y, z)) id = 0;
          else if (id === STONE) {
            const r = hash3(seed + 31, x, y, z);
            if (r < 0.004 && y < 30) id = IRON_ORE;
            else if (r < 0.013 && y < h - 5) id = COAL_ORE;
          }
        }
        out[index(lx, y, lz)] = id;
      }
      if (!shore && h + 1 < HEIGHT && out[index(lx, h, lz)] === GRASS && bushAt(seed, x, z, h)) out[index(lx, h + 1, lz)] = BERRY_BUSH;
    }
  }
  // Trees, including those rooted in the next chunk whose leaves reach into this one.
  for (let z = oz - 2; z < oz + CHUNK + 2; z++) {
    for (let x = ox - 2; x < ox + CHUNK + 2; x++) {
      const h = heightAt(seed, x, z);
      const trunk = treeAt(seed, x, z, h);
      if (!trunk) continue;
      const put = (bx: number, by: number, bz: number, id: number) => {
        const lx = bx - ox;
        const lz = bz - oz;
        if (lx < 0 || lz < 0 || lx >= CHUNK || lz >= CHUNK || by <= 0 || by >= HEIGHT) return;
        const i = index(lx, by, lz);
        if (id === LEAVES && out[i] !== 0) return;
        out[i] = id;
      };
      const top = h + trunk;
      for (let dy = -2; dy <= 1; dy++) {
        const r = dy <= -1 ? 2 : 1;
        for (let dz = -r; dz <= r; dz++) {
          for (let dx = -r; dx <= r; dx++) {
            const corner = Math.abs(dx) === r && Math.abs(dz) === r;
            if (corner && (dy === 1 || hash3(seed + 91, x + dx, top + dy, z + dz) < 0.5)) continue;
            put(x + dx, top + dy, z + dz, LEAVES);
          }
        }
      }
      for (let y = h + 1; y <= top; y++) put(x, y, z, LOG);
    }
  }
  return out;
}

/** A berry bush stands on this grass column (never under a tree). */
export function bushAt(seed: number, x: number, z: number, h = heightAt(seed, x, z)): boolean {
  if (h <= SEA + 1 || treeAt(seed, x, z, h)) return false;
  return hash3(seed + 57, x, 7, z) < 0.006;
}

/** No trunk or leaves within two blocks, so the start point is never inside a tree. */
function clearOfTrees(seed: number, x: number, z: number): boolean {
  for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) if (treeAt(seed, x + dx, z + dz)) return false;
  return !bushAt(seed, x, z);
}

/** A dry place to start near the middle of the world: the feet position on top of the ground. */
export function findSpawn(seed: number): [number, number, number] {
  for (let r = 0; r < 200; r += 4) {
    for (let a = 0; a < 8; a++) {
      const x = Math.round(Math.cos((a / 8) * Math.PI * 2) * r);
      const z = Math.round(Math.sin((a / 8) * Math.PI * 2) * r);
      const h = heightAt(seed, x, z);
      if (h > SEA + 1 && clearOfTrees(seed, x, z)) return [x + 0.5, h + 1, z + 0.5];
      if (r === 0) break;
    }
  }
  return [0.5, Math.max(heightAt(seed, 0, 0), SEA) + 1, 0.5];
}
