// Turns a chunk into triangles: only faces that can be seen, each corner darkened by the blocks around
// it (soft shadows in corners) and lit by the sky and torches, opaque and see-through blocks apart.
// Plain arrays, no 3D library here.

import { AIR, WATER, blockDef, isClear, isOpaque } from './blocks.ts';
import { MAX_LIGHT, lightChunk, lightIndex, type ChunkLight } from './light.ts';
import { CHUNK, HEIGHT, index } from './terrain.ts';
import type { World } from './world.ts';

export const ATLAS_COLS = 8;
export const ATLAS_ROWS = 4;
export const TILE_PX = 16;

export interface MeshData {
  positions: Float32Array;
  uvs: Float32Array;
  /** Per corner: corner shading (0..1), sky light (0..1), torch light (0..1). The shader mixes them with the time of day. */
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

export function meshChunk(world: World, cx: number, cz: number, light: ChunkLight = lightChunk(world, cx, cz)): { opaque: MeshData; clear: MeshData; light: ChunkLight } {
  const data = world.chunk(cx, cz);
  const ox = cx * CHUNK;
  const oz = cz * CHUNK;
  const at = (lx: number, y: number, lz: number): number => {
    if (y < 0 || y >= HEIGHT) return world.get(ox + lx, y, oz + lz);
    if (lx >= 0 && lx < CHUNK && lz >= 0 && lz < CHUNK) return data[index(lx, y, lz)]!;
    return world.get(ox + lx, y, oz + lz);
  };
  const blocksLight = (lx: number, y: number, lz: number) => isOpaque(at(lx, y, lz));
  const skyAt = (lx: number, y: number, lz: number) => (y >= HEIGHT ? MAX_LIGHT : y < 0 ? 0 : light.sky[lightIndex(lx, y, lz)]!);
  const torchAt = (lx: number, y: number, lz: number) => (y < 0 || y >= HEIGHT ? 0 : light.torch[lightIndex(lx, y, lz)]!);
  const opaque = new Builder();
  const clear = new Builder();

  for (let y = 0; y < HEIGHT; y++) {
    for (let lz = 0; lz < CHUNK; lz++) {
      for (let lx = 0; lx < CHUNK; lx++) {
        const id = data[index(lx, y, lz)]!;
        if (id === AIR) continue;
        const def = blockDef(id);
        if (def.box) {
          boxBlock(opaque, def.box, def.tiles, lx, y, lz, skyAt(lx, y, lz) / MAX_LIGHT, torchAt(lx, y, lz) / MAX_LIGHT, (nx, ny, nz) => blocksLight(lx + nx, y + ny, lz + nz));
          continue;
        }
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
            // Smooth light: the average of the open cells around the corner, the one in front always counting.
            let sky = skyAt(sx, sy, sz);
            let torch = torchAt(sx, sy, sz);
            let n = 1;
            const take = (x: number, y: number, z: number) => {
              if (blocksLight(x, y, z)) return;
              sky += skyAt(x, y, z);
              torch += torchAt(x, y, z);
              n++;
            };
            take(sx + s1[0]!, sy + s1[1]!, sz + s1[2]!);
            take(sx + s2[0]!, sy + s2[1]!, sz + s2[2]!);
            if (!(b1 && b2)) take(sx + s1[0]! + s2[0]!, sy + s1[1]! + s2[1]!, sz + s1[2]! + s2[2]!);
            const top = waterTop && c[1] === 1 ? 0.88 : c[1];
            out.pos.push(lx + c[0], y + top, lz + c[2]);
            out.uv.push(u0 + UV[i]![0] * du, v0 + UV[i]![1] * dv);
            out.col.push(AO[level]! * f.shade, sky / n / MAX_LIGHT, torch / n / MAX_LIGHT);
          });
          // Split the quad along the brighter diagonal so the shading has no crease.
          if (ao[0]! + ao[2]! >= ao[1]! + ao[3]!) out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
          else out.idx.push(base + 1, base + 2, base + 3, base + 1, base + 3, base);
        }
      }
    }
  }
  return { opaque: opaque.done(), clear: clear.done(), light };
}

/**
 * A block smaller than its cell (a torch, a bed), lit by its own cell. The texture is cut to the part of the
 * tile the box covers, so a thin torch shows the middle of its tile; the boxes are centred, so which way a face
 * reads does not matter.
 */
function boxBlock(out: Builder, box: readonly number[], tiles: readonly number[], lx: number, y: number, lz: number, sky: number, torch: number, solidNext: (nx: number, ny: number, nz: number) => boolean) {
  const [x0, y0, z0, x1, y1, z1] = box as [number, number, number, number, number, number];
  for (const f of FACES) {
    const [nx, ny, nz] = f.n;
    // A face flush with the cell edge is hidden by a solid neighbour, like any other.
    const flush = (nx === 1 && x1 === 1) || (nx === -1 && x0 === 0) || (ny === 1 && y1 === 1) || (ny === -1 && y0 === 0) || (nz === 1 && z1 === 1) || (nz === -1 && z0 === 0);
    if (flush && solidNext(nx, ny, nz)) continue;
    const tile = tiles[f.tile]!;
    const tu = (tile % ATLAS_COLS) / ATLAS_COLS;
    const tv = 1 - (Math.floor(tile / ATLAS_COLS) + 1) / ATLAS_ROWS;
    const w = 1 / ATLAS_COLS;
    const h = 1 / ATLAS_ROWS;
    const [ua, ub] = nx !== 0 ? [z0, z1] : [x0, x1];
    const [va, vb] = ny !== 0 ? [z0, z1] : [y0, y1];
    const base = out.pos.length / 3;
    f.corners.forEach((c, i) => {
      out.pos.push(lx + (c[0] ? x1 : x0), y + (c[1] ? y1 : y0), lz + (c[2] ? z1 : z0));
      const u = UV[i]![0] ? ub : ua;
      const v = UV[i]![1] ? vb : va;
      out.uv.push(tu + INSET + u * (w - 2 * INSET), tv + INSET + v * (h - 2 * INSET));
      out.col.push(f.shade, sky, torch);
    });
    out.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }
}
