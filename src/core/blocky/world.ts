// A world in memory: generated chunks with the player's changes laid over them.

import { AIR, DEEPROCK } from './blocks.ts';
import { CHUNK, HEIGHT, generateChunk, index } from './terrain.ts';

export const chunkKey = (cx: number, cz: number) => `${cx},${cz}`;
export const editKey = (x: number, y: number, z: number) => `${x},${y},${z}`;

export function parseEditKey(key: string): [number, number, number] | null {
  const m = /^(-?\d+),(\d+),(-?\d+)$/.exec(key);
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

export class World {
  readonly seed: number;
  /** Changed blocks, "x,y,z" -> block id. */
  readonly edits: Map<string, number>;
  private chunks = new Map<string, Uint8Array>();
  /** Edits sorted by chunk, so a freshly generated chunk gets them in one pass. */
  private byChunk = new Map<string, Map<number, number>>();

  constructor(seed: number, edits: Record<string, number> | Map<string, number> = {}) {
    this.seed = seed;
    this.edits = new Map(edits instanceof Map ? edits : Object.entries(edits));
    for (const [k, id] of this.edits) {
      const p = parseEditKey(k);
      if (p) this.file(p[0], p[1], p[2], id);
    }
  }

  private file(x: number, y: number, z: number, id: number) {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const key = chunkKey(cx, cz);
    let m = this.byChunk.get(key);
    if (!m) this.byChunk.set(key, (m = new Map()));
    m.set(index(x - cx * CHUNK, y, z - cz * CHUNK), id);
  }

  chunk(cx: number, cz: number): Uint8Array {
    const key = chunkKey(cx, cz);
    let c = this.chunks.get(key);
    if (!c) {
      c = generateChunk(this.seed, cx, cz);
      const own = this.byChunk.get(key);
      if (own) for (const [i, id] of own) c[i] = id;
      this.chunks.set(key, c);
    }
    return c;
  }

  hasChunk(cx: number, cz: number): boolean {
    return this.chunks.has(chunkKey(cx, cz));
  }

  /** Forgets a far-away chunk; it is generated again (with its edits) when needed. */
  drop(cx: number, cz: number): void {
    this.chunks.delete(chunkKey(cx, cz));
  }

  get chunkCount(): number {
    return this.chunks.size;
  }

  get(x: number, y: number, z: number): number {
    if (y < 0) return DEEPROCK;
    if (y >= HEIGHT) return AIR;
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    return this.chunk(cx, cz)[index(x - cx * CHUNK, y, z - cz * CHUNK)]!;
  }

  set(x: number, y: number, z: number, id: number): void {
    if (y < 0 || y >= HEIGHT) return;
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    this.chunk(cx, cz)[index(x - cx * CHUNK, y, z - cz * CHUNK)] = id;
    this.edits.set(editKey(x, y, z), id);
    this.file(x, y, z, id);
  }

  /** The chunks whose look changes when the block at x, y, z changes (its own and the touching ones). */
  touched(x: number, z: number): [number, number][] {
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const lx = x - cx * CHUNK;
    const lz = z - cz * CHUNK;
    const out: [number, number][] = [[cx, cz]];
    if (lx === 0) out.push([cx - 1, cz]);
    if (lx === CHUNK - 1) out.push([cx + 1, cz]);
    if (lz === 0) out.push([cx, cz - 1]);
    if (lz === CHUNK - 1) out.push([cx, cz + 1]);
    return out;
  }

  /** The highest non-air block in a column, or 0. */
  top(x: number, z: number): number {
    for (let y = HEIGHT - 1; y > 0; y--) if (this.get(x, y, z) !== AIR) return y;
    return 0;
  }
}
