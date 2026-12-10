// The block pictures, drawn pixel by pixel into one 8 x 4 sheet of 16 px tiles. Nothing is loaded: each
// tile is a few colours and a fixed random pattern, so the sheet looks the same on every device.

import { ATLAS_COLS, ATLAS_ROWS, TILE_PX } from '../../../core/blocky/mesh.ts';
import { TILE, blockDef } from '../../../core/blocky/blocks.ts';
import {
  APPLE,
  BERRIES,
  COAL,
  COOKED_MEAT,
  IRON,
  IRON_AXE,
  IRON_PICK,
  IRON_SHOVEL,
  IRON_SWORD,
  MOSS,
  RAW_IRON,
  RAW_MEAT,
  STICK,
  STONE_AXE,
  STONE_PICK,
  STONE_SHOVEL,
  STONE_SWORD,
  WOOD_AXE,
  WOOD_PICK,
  WOOD_SHOVEL,
  WOOD_SWORD,
  itemDef
} from '../../../core/blocky/items.ts';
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
  [TILE.benchTop]: (x, y, r) => {
    // Planks with a darker frame and a cross of work lines.
    if (x === 0 || y === 0 || x === 15 || y === 15) return shade(WOOD, 0.55);
    if (x === 7 || y === 7) return shade(WOOD, 0.68);
    return speckle(WOOD, r(), 0.06);
  },
  [TILE.benchSide]: (x, y, r) => {
    if (y < 3) return shade(WOOD, y === 2 ? 0.6 : 0.9);
    if ((x >= 1 && x <= 3) || (x >= 12 && x <= 14)) return speckle(shade(WOOD, 0.8), r(), 0.06);
    // Tools hanging on the back board.
    if (x === 6 && y >= 5 && y <= 12) return hex('#6b4f33');
    if (y === 5 && x >= 5 && x <= 8) return hex('#9a9c9a');
    if (x === 10 && y >= 6 && y <= 12) return hex('#6b4f33');
    if (y >= 6 && y <= 7 && x >= 9 && x <= 11) return hex('#9a9c9a');
    return speckle(shade(WOOD, 0.5), r(), 0.08);
  },
  [TILE.furnaceSide]: (x, y, r) => {
    const stone = speckle(shade(STONE, 0.85), r(), 0.08);
    if (x === 0 || x === 15 || y === 0 || y === 15) return shade(STONE, 0.6);
    // A mouth with embers in it.
    if (x >= 4 && x <= 11 && y >= 8 && y <= 12) return y >= 11 ? (r(2) < 0.5 ? hex('#e0742c') : hex('#f3b03d')) : hex('#1d1c1b');
    if (y === 7 && x >= 3 && x <= 12) return shade(STONE, 0.6);
    return stone;
  },
  [TILE.furnaceTop]: (x, y, r) => (x === 0 || x === 15 || y === 0 || y === 15 ? shade(STONE, 0.6) : speckle(shade(STONE, 0.85), r(), 0.08)),
  [TILE.berryBush]: (x, y, r) => {
    if (r(1) < 0.16) return null;
    if (hash3(9, x >> 1, y >> 1, 3) < 0.12) return x % 2 === y % 2 ? hex('#c2324b') : hex('#8e1f35');
    return speckle(hex('#356b2a'), r(), 0.2);
  },
  [TILE.gravel]: (_x, _y, r) => speckle(r(1) < 0.5 ? hex('#7d7975') : hex('#9c958c'), r(), 0.16),
  // A torch is a thin box over the two middle columns: its top rows burn, the rest is the stick.
  [TILE.torch]: (x, y, r) => {
    if (x < 7 || x > 8 || y < 6) return null;
    if (y < 9) return y === 6 ? hex('#fff1a8') : x === 7 ? hex('#ffc94a') : hex('#f29a2e');
    return speckle(BARK, r(), 0.1);
  },
  [TILE.bedTop]: (x, y, r) => {
    if (y < 5) return x === 0 || x === 15 || y === 0 ? hex('#cfc6ae') : speckle(hex('#ebe4d0'), r(), 0.04);
    return y === 5 ? hex('#4b7330') : speckle(hex('#5e8a37'), (r() + hash3(5, x >> 1, y >> 1, 1)) / 2, 0.1);
  },
  // The bed is 9 px high, so only the lower rows show: a band of blanket over the wooden frame.
  [TILE.bedSide]: (x, y, r) => {
    if (y < 11) return y === 10 ? hex('#4b7330') : speckle(hex('#5e8a37'), r(), 0.1);
    return y === 15 || x % 8 === 0 ? shade(WOOD, 0.62) : speckle(WOOD, r(), 0.08);
  }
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

// ---------- items that are not blocks ----------
// 8 x 8 pixel pictures, drawn twice as big into 16 px cells.
const PICK = ['dmmmmmmd', 'm..hh..m', '...hh...', '...hh...', '...hh...', '...hh...', '...hh...', '........'];
const AXE = ['..hmmm..', '..hmmmm.', '..hmmmmd', '..hmmmd.', '..h.....', '..h.....', '..h.....', '........'];
const SHOVEL = ['...mm...', '..mmmm..', '..mmmd..', '...md...', '...h....', '...h....', '..hhh...', '........'];
const SWORD = ['.......m', '......ml', '.....ml.', '....ml..', '.h.ml...', '..hl....', '.hdh....', 'h.......'];
const PICTURES: Record<number, { rows: string[]; m?: string }> = {
  [STICK]: { rows: ['......h.', '.....h..', '....h...', '...h....', '..h.....', '.h......', '........', '........'] },
  [COAL]: { rows: ['........', '..mmm...', '.mmdmm..', '.mdmmmm.', '.mmmmdm.', '..mmmm..', '...mm...', '........'], m: '#2e2d30' },
  [RAW_IRON]: { rows: ['........', '..mmm...', '.mmlmm..', '.mlmmmm.', '.mmmmlm.', '..mmmm..', '...mm...', '........'], m: '#b98a66' },
  [IRON]: { rows: ['........', '........', '...lll..', '..mmmmm.', '.mmmmmd.', '.ddddd..', '........', '........'], m: '#cfd0cc' },
  [APPLE]: { rows: ['....s...', '...sg...', '.rrr.rr.', 'rrrrrrrr', 'rlrrrrrr', 'rrrrrrrr', '.rrrrrr.', '..rr.rr.'] },
  [BERRIES]: { rows: ['...g....', '..g.g...', '.b...b..', 'bbb.bbb.', '.b.b.b..', '...bbb..', '....b...', '........'] },
  [RAW_MEAT]: { rows: ['........', '..mmmm..', '.mlmmmm.', 'mmmmlmmd', 'mlmmmmmd', '.mmmmdd.', '..dd....', '........'], m: '#c9665c' },
  [COOKED_MEAT]: { rows: ['........', '..mmmm..', '.mlmmmm.', 'mmmmlmmd', 'mlmmmmmd', '.mmmmdd.', '..dd....', '........'], m: '#8c4e2e' },
  [MOSS]: { rows: ['........', '.l..l...', '.ml.ml.l', 'mmmmmlmm', 'mdmmmmmm', '.mmdmmd.', '........', '........'], m: '#5e8a37' }
};
const TIER = ['#b48a56', '#8d8f8c', '#dcdcd6'];
[WOOD_PICK, STONE_PICK, IRON_PICK].forEach((id, i) => (PICTURES[id] = { rows: PICK, m: TIER[i] }));
[WOOD_AXE, STONE_AXE, IRON_AXE].forEach((id, i) => (PICTURES[id] = { rows: AXE, m: TIER[i] }));
[WOOD_SHOVEL, STONE_SHOVEL, IRON_SHOVEL].forEach((id, i) => (PICTURES[id] = { rows: SHOVEL, m: TIER[i] }));
[WOOD_SWORD, STONE_SWORD, IRON_SWORD].forEach((id, i) => (PICTURES[id] = { rows: SWORD, m: TIER[i] }));
const ITEM_ORDER = Object.keys(PICTURES).map(Number);
const ITEM_COLS = 8;

/** Draws the item pictures into one sheet, in ITEM_ORDER. */
export function drawItems(): HTMLCanvasElement {
  const rows = Math.ceil(ITEM_ORDER.length / ITEM_COLS);
  const canvas = document.createElement('canvas');
  canvas.width = ITEM_COLS * 16;
  canvas.height = rows * 16;
  const ctx = canvas.getContext('2d')!;
  ITEM_ORDER.forEach((id, n) => {
    const pic = PICTURES[id]!;
    const m = hex(pic.m ?? '#b48a56');
    const colours: Record<string, RGB> = {
      h: hex('#7a5634'),
      m,
      d: shade(m, 0.7),
      l: mix(m, [255, 255, 255], 0.45),
      r: hex('#c8352b'),
      s: hex('#5a3d22'),
      g: hex('#4f8a35'),
      b: hex('#b02a46')
    };
    pic.rows.forEach((row, y) =>
      [...row].forEach((ch, x) => {
        const c = colours[ch];
        if (!c) return;
        ctx.fillStyle = `rgb(${c.map(Math.round).join(',')})`;
        ctx.fillRect((n % ITEM_COLS) * 16 + x * 2, Math.floor(n / ITEM_COLS) * 16 + y * 2, 2, 2);
      })
    );
  });
  return canvas;
}

/** CSS for an item's picture: a block's side tile, or its own picture. */
export function itemStyle(blockUrl: string, itemUrl: string, id: number): string {
  const block = itemDef(id)?.block;
  if (block !== undefined) return tileStyle(blockUrl, blockDef(block).tiles[1]);
  const n = ITEM_ORDER.indexOf(id);
  const rows = Math.ceil(ITEM_ORDER.length / ITEM_COLS);
  return `background-image:url(${itemUrl});background-size:${ITEM_COLS * 100}% ${rows * 100}%;background-position:${((n % ITEM_COLS) / (ITEM_COLS - 1)) * 100}% ${(Math.floor(n / ITEM_COLS) / Math.max(1, rows - 1)) * 100}%`;
}
