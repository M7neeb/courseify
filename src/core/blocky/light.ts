// Light levels, 0..15 as in the genre. Sky light falls straight down through air and glass (each leaf block
// takes 1 off, water 2) and spreads sideways from there, 1 less per block (more through leaves and water).
// Torches spread the same way.
// Worked out for one chunk at a time, from the chunk and a margin around it, so light from just over the
// edge still counts.

import { AIR, blockDef, isOpaque, LEAVES, WATER } from './blocks.ts';
import { CHUNK, HEIGHT, index } from './terrain.ts';
import type { World } from './world.ts';

export const MAX_LIGHT = 15;
/** Blocks of neighbouring land taken into account; light from further away would be faint anyway. */
export const MARGIN = 12;
const SIDE = CHUNK + 2 * MARGIN;
const LAYER = SIDE * SIDE;

/** Cells per side kept for a chunk: the chunk plus one on each side. */
const LIT = CHUNK + 2;

/** Light for a chunk and the ring of cells around it; read it with lightIndex. */
export interface ChunkLight {
  sky: Uint8Array;
  torch: Uint8Array;
}

// Per block id, looked up for every cell, so kept in flat tables: stops light, costs to pass, gives off.
const OPAQUE = new Uint8Array(256);
const COST = new Uint8Array(256).fill(1);
const GIVES = new Uint8Array(256);
for (let id = 0; id < 256; id++) {
  OPAQUE[id] = isOpaque(id) ? 1 : 0;
  GIVES[id] = blockDef(id).light ?? 0;
}
COST[LEAVES] = 2;
COST[WATER] = 3;

/** Copies the blocks of the chunk and its margin into one array (x fastest, then z, then y). */
function region(world: World, cx: number, cz: number): Uint8Array {
  const out = new Uint8Array(LAYER * HEIGHT);
  const ox = cx * CHUNK - MARGIN;
  const oz = cz * CHUNK - MARGIN;
  // MARGIN is less than a chunk, so the region spans at most 3 x 3 chunks: fetch each once.
  for (let dcz = -1; dcz <= 1; dcz++) {
    for (let dcx = -1; dcx <= 1; dcx++) {
      const data = world.chunk(cx + dcx, cz + dcz);
      const bx = (cx + dcx) * CHUNK;
      const bz = (cz + dcz) * CHUNK;
      const x0 = Math.max(bx, ox);
      const x1 = Math.min(bx + CHUNK, ox + SIDE);
      const z0 = Math.max(bz, oz);
      const z1 = Math.min(bz + CHUNK, oz + SIDE);
      for (let y = 0; y < HEIGHT; y++) {
        for (let z = z0; z < z1; z++) {
          const src = index(0, y, z - bz) - bx;
          const dst = y * LAYER + (z - oz) * SIDE - ox;
          for (let x = x0; x < x1; x++) out[dst + x] = data[src + x]!;
        }
      }
    }
  }
  return out;
}

/**
 * Spreads light outwards from the seeds through anything that is not opaque, no higher than row `top`.
 * Brightest first, so each cell gets its final level the first time it is reached.
 */
function spread(level: Uint8Array, ids: Uint8Array, seeds: number[], top: number): void {
  const buckets: number[][] = Array.from({ length: MAX_LIGHT + 1 }, () => []);
  for (const i of seeds) buckets[level[i]!]!.push(i);
  const visit = (j: number, l: number) => {
    const id = ids[j]!;
    if (OPAQUE[id]) return;
    const next = l - COST[id]!;
    if (next > level[j]!) {
      level[j] = next;
      if (next > 1) buckets[next]!.push(j);
    }
  };
  for (let l = MAX_LIGHT; l > 1; l--) {
    const bucket = buckets[l]!;
    for (let k = 0; k < bucket.length; k++) {
      const i = bucket[k]!;
      if (level[i] !== l) continue;
      const x = i % SIDE;
      const z = ((i - x) / SIDE) % SIDE;
      const y = (i - x - z * SIDE) / LAYER;
      if (x > 0) visit(i - 1, l);
      if (x < SIDE - 1) visit(i + 1, l);
      if (z > 0) visit(i - SIDE, l);
      if (z < SIDE - 1) visit(i + SIDE, l);
      if (y > 0) visit(i - LAYER, l);
      if (y < top) visit(i + LAYER, l);
    }
  }
}

export function lightChunk(world: World, cx: number, cz: number): ChunkLight {
  const ids = region(world, cx, cz);
  // Above the highest block everything is open sky: nothing up there needs working out.
  let top = 0;
  for (let i = ids.length - 1; i >= 0; i--) {
    if (ids[i] !== AIR) {
      top = Math.min(HEIGHT - 1, Math.floor(i / LAYER) + 1);
      break;
    }
  }
  const sky = new Uint8Array(ids.length);
  const torch = new Uint8Array(ids.length);
  sky.fill(MAX_LIGHT, (top + 1) * LAYER);

  // Straight down from the sky.
  for (let c = 0; c < LAYER; c++) {
    let l = MAX_LIGHT;
    for (let y = top; y >= 0 && l > 0; y--) {
      const i = y * LAYER + c;
      const id = ids[i]!;
      if (OPAQUE[id]) break;
      if (id === LEAVES) l--;
      else if (id === WATER) l = Math.max(0, l - 2);
      sky[i] = l;
    }
  }
  // Then sideways: only lit cells next to darker open cells need to pass anything on.
  const seeds: number[] = [];
  const torches: number[] = [];
  const end = (top + 1) * LAYER;
  for (let i = 0; i < end; i++) {
    const g = GIVES[ids[i]!]!;
    if (g) {
      torch[i] = g;
      torches.push(i);
    }
    const l = sky[i]!;
    if (l <= 1) continue;
    const x = i % SIDE;
    const z = ((i - x) / SIDE) % SIDE;
    const dim = l - 1;
    if (
      (x > 0 && !OPAQUE[ids[i - 1]!] && sky[i - 1]! < dim) ||
      (x < SIDE - 1 && !OPAQUE[ids[i + 1]!] && sky[i + 1]! < dim) ||
      (z > 0 && !OPAQUE[ids[i - SIDE]!] && sky[i - SIDE]! < dim) ||
      (z < SIDE - 1 && !OPAQUE[ids[i + SIDE]!] && sky[i + SIDE]! < dim) ||
      (i >= LAYER && !OPAQUE[ids[i - LAYER]!] && sky[i - LAYER]! < dim)
    ) {
      seeds.push(i);
    }
  }
  spread(sky, ids, seeds, top);
  if (torches.length) spread(torch, ids, torches, HEIGHT - 1);

  // Keep the chunk and a ring of one cell around it (faces on the chunk edge look into the next chunk).
  const keep = (src: Uint8Array) => {
    const out = new Uint8Array(LIT * LIT * HEIGHT);
    for (let y = 0; y < HEIGHT; y++) {
      for (let z = 0; z < LIT; z++) {
        const from = y * LAYER + (z + MARGIN - 1) * SIDE + MARGIN - 1;
        out.set(src.subarray(from, from + LIT), y * LIT * LIT + z * LIT);
      }
    }
    return out;
  };
  return { sky: keep(sky), torch: keep(torch) };
}

/** Where a cell of the chunk (lx, lz from -1 to CHUNK) is in ChunkLight. */
export const lightIndex = (lx: number, y: number, lz: number) => lx + 1 + (lz + 1) * LIT + y * LIT * LIT;
