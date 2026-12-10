// The block pictures, drawn pixel by pixel into one 8 x 3 sheet of 16 px tiles. Nothing is loaded: each
// tile is a few colours and a fixed random pattern, so the sheet looks the same on every device.

import { ATLAS_COLS, ATLAS_ROWS, TILE_PX } from '../../../core/blocky/mesh.ts';
import { TILE } from '../../../core/blocky/blocks.ts';
import { hash3 } from '../../../core/blocky/noise.ts';

type RGB = [number, number, number];
type Paint = (x: number, y: number, r: (salt?: number) => number) => RGB | null;

const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, k: number): RGB => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
const shade = (c: RGB, k: number): RGB => [c[0] * k, c[1] * k, c[2] * k];
/** One of a few tones of a colour, picked by the pixel's random number. */
const speckle = (c: RGB, r: number, spread = 0.16): RGB => shade(c, 1 - spread + Math.floor(r * 4) * (spread * 2) / 3);

const GRASS = hex('#5f9a3c');
const DIRT = hex('#8a6240');
const STONE = hex('#8d8f8c');
const SAND = hex('#ddcb94');
const WATER = hex('#3f7fb8');
const BARK = hex('#6b4f33');
const WOOD = hex('#b48a56');
const LEAF = hex('#3f7f2e');
const DEEP = hex('#3b3a40');

const clay = (c: RGB): Paint => (_x, _y, r) => speckle(c, r(), 0.05);
const ore = (fleck: RGB): Paint => (x, y, r) => {
  const blob = hash3(7, Math.floor(x / 3), Math.floor(y / 3), 31) < 0.28 && r(2) < 0.75;
  return blob ? speckle(fleck, r(3), 0.12) : speckle(STONE, r(), 0.12);
};

const TILES: Record<number, Paint> = {
  [TILE.grassTop]: (x, y, r) => speckle(GRASS, (r() + hash3(4, x >> 1, y >> 1, 0)) / 2, 0.1),
  [TILE.grassSide]: (x, y, r) => {
    // A green lip of uneven depth over dirt.
    const lip = 3 + Math.floor(hash3(3, x, 0, 0) * 3);
    return y < lip ? speckle(GRASS, r(), 0.12) : speckle(DIRT, r(), 0.14);
  },
  [TILE.dirt]: (_x, _y, r) => speckle(DIRT, r(), 0.14),
  [TILE.stone]: (x, y, r) => {
    const crack = hash3(11, Math.floor(x / 4), Math.floor(y / 2), 0) < 0.18 && r(1) < 0.5;
    return crack ? shade(STONE, 0.72) : speckle(STONE, r(), 0.08);
  },
  [TILE.sand]: (_x, _y, r) => speckle(SAND, r(), 0.06),
  [TILE.water]: (x, y, r) => {
    const ripple = (x + y * 2) % 7 === 0 && r(1) < 0.6;
    const c = ripple ? mix(WATER, hex('#9cc8ea'), 0.5) : speckle(WATER, r(), 0.06);
    return c;
  },
  [TILE.logSide]: (x, _y, r) => {
    // Vertical bark ridges.
    const ridge = x % 4 === 0 || (x % 4 === 1 && r(1) < 0.3);
    return ridge ? shade(BARK, 0.7) : speckle(BARK, r(), 0.1);
  },
  [TILE.logTop]: (x, y) => {
    const d = Math.hypot(x - 7.5, y - 7.5);
    if (d > 7) return BARK;
    return Math.floor(d) % 3 === 0 ? shade(WOOD, 0.78) : WOOD;
  },
  [TILE.leaves]: (_x, _y, r) => (r(1) < 0.2 ? null : speckle(LEAF, r(), 0.2)),
  [TILE.planks]: (x, y, r) => {
    const board = Math.floor(y / 4);
    const seam = y % 4 === 3 || (x === (board * 5 + 3) % 16 && y % 4 !== 3);
    return seam ? shade(WOOD, 0.62) : speckle(shade(WOOD, 1 - (board % 2) * 0.06), r(), 0.05);
  },
  [TILE.cobble]: (x, y, r) => {
    // Rounded stones: the distance to the nearest of a few fixed centres.
    let best = 9;
    let second = 9;
    for (let i = 0; i < 9; i++) {
      const cx = (i % 3) * 5.3 + 2.6 + (hash3(5, i, 0, 0) - 0.5) * 2.4;
      const cy = Math.floor(i / 3) * 5.3 + 2.6 + (hash3(5, i, 1, 0) - 0.5) * 2.4;
      const d = Math.hypot(x - cx, y - cy);
      if (d < best) [second, best] = [best, d];
      else if (d < second) second = d;
    }
    if (second - best < 0.9) return shade(STONE, 0.55);
    return speckle(shade(STONE, 0.95 + (best < 1.5 ? 0.12 : 0)), r(), 0.08);
  },
  [TILE.glass]: (x, y) => {
    if (x === 0 || y === 0 || x === 15 || y === 15) return hex('#d7e9ee');
    if ((x === y + 3 || x === y + 4) && x > 4 && x < 13) return hex('#ffffff');
    return null;
  },
  [TILE.brick]: (x, y, r) => {
    const row = Math.floor(y / 4);
    const offset = row % 2 ? 4 : 0;
    const mortar = y % 4 === 3 || (x + offset) % 8 === 7;
    return mortar ? hex('#c9beae') : speckle(hex('#a4503b'), r(), 0.08);
  },
  [TILE.coalOre]: ore(hex('#2b2b2e')),
  [TILE.ironOre]: ore(hex('#c79a76')),
  [TILE.deeprock]: (x, y, r) => (r(1) < 0.3 ? shade(DEEP, 0.6 + 0.6 * hash3(2, x, y, 9)) : speckle(DEEP, r(), 0.12)),
  [TILE.clayRed]: clay(hex('#b5523f')),
  [TILE.clayBlue]: clay(hex('#3e6a9a')),
  [TILE.clayYellow]: clay(hex('#d9a93d')),
  [TILE.clayWhite]: clay(hex('#e4e0d6')),
  [TILE.gravel]: (_x, _y, r) => speckle(r(1) < 0.5 ? hex('#7d7975') : hex('#9c958c'), r(), 0.16)
};

/** Draws the whole sheet. Transparent pixels stay clear (leaves, glass). */
export function drawAtlas(): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = ATLAS_COLS * TILE_PX;
  canvas.height = ATLAS_ROWS * TILE_PX;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(canvas.width, canvas.height);
  for (const [n, paint] of Object.entries(TILES)) {
    const tile = Number(n);
    const ox = (tile % ATLAS_COLS) * TILE_PX;
    const oy = Math.floor(tile / ATLAS_COLS) * TILE_PX;
    for (let y = 0; y < TILE_PX; y++) {
      for (let x = 0; x < TILE_PX; x++) {
        const c = paint(x, y, (salt = 0) => hash3(tile + 1, x, y, salt));
        if (!c) continue;
        const i = ((oy + y) * canvas.width + ox + x) * 4;
        img.data[i] = Math.round(Math.min(255, c[0]));
        img.data[i + 1] = Math.round(Math.min(255, c[1]));
        img.data[i + 2] = Math.round(Math.min(255, c[2]));
        img.data[i + 3] = tile === TILE.water ? 200 : tile === TILE.glass ? 230 : 255;
      }
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

/** CSS for showing one tile of the sheet as a small square (hotbar and picker). */
export function tileStyle(url: string, tile: number): string {
  const col = tile % ATLAS_COLS;
  const row = Math.floor(tile / ATLAS_COLS);
  return `background-image:url(${url});background-size:${ATLAS_COLS * 100}% ${ATLAS_ROWS * 100}%;background-position:${(col / (ATLAS_COLS - 1)) * 100}% ${(row / (ATLAS_ROWS - 1)) * 100}%`;
}
