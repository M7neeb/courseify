// Turns a chunk into triangles: only faces that can be seen, each corner darkened by the blocks around
// it (soft shadows in corners), opaque and see-through blocks apart. Plain arrays, no 3D library here.

import { AIR, WATER, blockDef, isClear } from './blocks.ts';
import { CHUNK, HEIGHT, index } from './terrain.ts';
import type { World } from './world.ts';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;
export const TILE_PX = 16;

export interface MeshData {
  positions: Float32Array;
  uvs: Float32Array;
  /** Brightness per corner, as r, g, b. */
  colors: Float32Array;
  indices: Uint32Array;
}

type V3 = readonly [number, number, number];
interface Face {
  n: V3;
  corners: readonly [V3, V3, V3, V3];
  /** 0 top, 1 side, 2 bottom: which tile of the block. */
  tile: 0 | 1 | 2;
  shade: number;
}

/** Corners wind anticlockwise seen from outside; the uv of corner i is UV[i]. */
export const FACES: readonly Face[] = [
  { n: [1, 0, 0], corners: [[1, 0, 1], [1, 0, 0], [1, 1, 0], [1, 1, 1]], tile: 1, shade: 0.8 },
  { n: [-1, 0, 0], corners: [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0]], tile: 1, shade: 0.8 },
  { n: [0, 1, 0], corners: [[0, 1, 1], [1, 1, 1], [1, 1, 0], [0, 1, 0]], tile: 0, shade: 1 },
  { n: [0, -1, 0], corners: [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1]], tile: 2, shade: 0.55 },
  { n: [0, 0, 1], corners: [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]], tile: 1, shade: 0.68 },
  { n: [0, 0, -1], corners: [[1, 0, 0], [0, 0, 0], [0, 1, 0], [1, 1, 0]], tile: 1, shade: 0.68 }
];
const UV: readonly (readonly [number, number])[] = [[0, 0], [1, 0], [1, 1], [0, 1]];
const AO = [0.45, 0.62, 0.8, 1];
const INSET = 0.5 / (ATLAS_COLS * TILE_PX);

class Builder {
  pos: number[] = [];
  uv: number[] = [];
  col: number[] = [];
  idx: number[] = [];
  done(): MeshData {
    return { positions: new Float32Array(this.pos), uvs: new Float32Array(this.uv), colors: new Float32Array(this.col), indices: new Uint32Array(this.idx) };
  }
}

/** Does this neighbour let the face of `id` show? */
function shows(id: number, next: number): boolean {
  if (next === AIR) return true;
  if (!isClear(next)) return false;
  return !isClear(id) || next !== id;
}

export function meshChunk(world: World, cx: number, cz: number): { opaque: MeshData; clear: MeshData } {
  const data = world.chunk(cx, cz);
  const ox = cx * CHUNK;
  const oz = cz * CHUNK;
  const at = (lx: number, y: number, lz: number): number => {
    if (y < 0 || y >= HEIGHT) return world.get(ox + lx, y, oz + lz);
    if (lx >= 0 && lx < CHUNK && lz >= 0 && lz < CHUNK) return data[index(lx, y, lz)]!;
    return world.get(ox + lx, y, oz + lz);
  };
  const blocksLight = (lx: number, y: number, lz: number) => {
    const id = at(lx, y, lz);
    return id !== AIR && !isClear(id);
  };
  const opaque = new Builder();
  const clear = new Builder();

  for (let y = 0; y < HEIGHT; y++) {
    for (let lz = 0; lz < CHUNK; lz++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const id = data[index(lx, y, lz)]!;
        if (id === AIR) continue;
        const def = blockDef(id);
        const out = def.clear ? clear : opaque;
        const waterTop = id === WATER && at(lx, y + 1, lz) !== WATER;
        for (const f of FACES) {
          const [nx, ny, nz] = f.n;
          if (!shows(id, at(lx + nx, y + ny, lz + nz))) continue;
          const tile = def.tiles[f.tile];
          const u0 = (tile % ATLAS_COLS) / ATLAS_COLS + INSET;
          const v0 = 1 - (Math.floor(tile / ATLAS_COLS) + 1) / ATLAS_ROWS + INSET;
          const du = 1 / ATLAS_COLS - 2 * INSET;
          const dv = 1 / ATLAS_ROWS - 2 * INSET;
          const base = out.pos.length / 3;
          const ao: number[] = [];
          f.corners.forEach((c, i) => {
            // The three blocks around this corner, in the layer just outside the face.
            const sx = lx + nx;
            const sy = y + ny;
            const sz = lz + nz;
            const t = [c[0] ? 1 : -1, c[1] ? 1 : -1, c[2] ? 1 : -1];
            const along = [nx === 0 ? t[0]! : 0, ny === 0 ? t[1]! : 0, nz === 0 ? t[2]! : 0];
            const axes = [0, 1, 2].filter((a) => along[a] !== 0);
            const step = (a: number) => [a === 0 ? along[0]! : 0, a === 1 ? along[1]! : 0, a === 2 ? along[2]! : 0];
            const s1 = step(axes[0]!);
            const s2 = step(axes[1]!);
            const b1 = blocksLight(sx + s1[0]!, sy + s1[1]!, sz + s1[2]!) ? 1 : 0;
            const b2 = blocksLight(sx + s2[0]!, sy + s2[1]!, sz + s2[2]!) ? 1 : 0;
            const bc = blocksLight(sx + s1[0]! + s2[0]!, sy + s1[1]! + s2[1]!, sz + s1[2]! + s2[2]!) ? 1 : 0;
            const level = b1 && b2 ? 0 : 3 - (b1 + b2 + bc);
            ao.push(level);
            const light = AO[level]! * f.shade;
            const top = waterTop && c[1] === 1 ? 0.88 : c[1];
            out.pos.push(lx + c[0], y + top, lz + c[2]);
            out.uv.push(u0 + UV[i]![0] * du, v0 + UV[i]![1] * dv);
            out.col.push(light, light, light);
          });
          // Split the quad along the brighter diagonal so the shading has no crease.
          if (ao[0]! + ao[2]! >= ao[1]! + ao[3]!) out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          else out.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
        }
      }
    }
  }
  return { opaque: opaque.done(), clear: clear.done() };
}
