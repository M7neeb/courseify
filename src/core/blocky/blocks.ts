// The blocks of Blocky. Ids are saved in worlds, so they never change meaning; new blocks get new ids.

export const AIR = 0;
export const GRASS = 1;
export const DIRT = 2;
export const STONE = 3;
export const SAND = 4;
export const WATER = 5;
export const LOG = 6;
export const LEAVES = 7;
export const PLANKS = 8;
export const COBBLE = 9;
export const GLASS = 10;
export const BRICK = 11;
export const COAL_ORE = 12;
export const IRON_ORE = 13;
export const DEEPROCK = 14;
export const CLAY_RED = 15;
export const CLAY_BLUE = 16;
export const CLAY_YELLOW = 17;
export const CLAY_WHITE = 18;
export const GRAVEL = 19;
export const WORKBENCH = 20;
export const FURNACE = 21;
export const BERRY_BUSH = 22;
export const TORCH = 23;
export const BED = 24;

export type ToolKind = 'pick' | 'axe' | 'shovel' | 'sword';

export interface BlockDef {
  id: number;
  /** i18n key part: blocky.block.<key>. */
  key: string;
  /** Stops the player. */
  solid: boolean;
  /** Drawn in the see-through pass; the faces of blocks behind it stay visible. */
  clear: boolean;
  /** Atlas tiles for the top, the sides and the bottom. */
  tiles: [top: number, side: number, bottom: number];
  /** Can not be dug. */
  fixed?: boolean;
  liquid?: boolean;
  /** Survival: seconds to dig by hand when it can be harvested by hand, before the 1.5 factor. */
  hard: number;
  /** The tool that digs it faster. */
  tool?: ToolKind;
  /** The pickaxe tier needed for anything to drop (1 wood, 2 stone, 3 iron). */
  needs?: number;
  /** What digging it gives, when not the block itself; null gives nothing. */
  drop?: number | null;
  /** Light it gives off, 0..15. */
  light?: number;
  /** Smaller than a whole block: x0, y0, z0, x1, y1, z1 within the cell. Drawn as that box; never stops light. */
  box?: readonly [number, number, number, number, number, number];
  /** Needs a solid block under it, and drops when that block goes. */
  rests?: boolean;
}

// Atlas tile numbers; atlas.ts draws them in this order.
export const TILE = {
  grassTop: 0,
  grassSide: 1,
  dirt: 2,
  stone: 3,
  sand: 4,
  water: 5,
  logSide: 6,
  logTop: 7,
  leaves: 8,
  planks: 9,
  cobble: 10,
  glass: 11,
  brick: 12,
  coalOre: 13,
  ironOre: 14,
  deeprock: 15,
  clayRed: 16,
  clayBlue: 17,
  clayYellow: 18,
  clayWhite: 19,
  gravel: 20,
  benchTop: 21,
  benchSide: 22,
  furnaceSide: 23,
  furnaceTop: 24,
  berryBush: 25,
  torch: 26,
  bedTop: 27,
  bedSide: 28
} as const;
export const TILE_COUNT = 29;

const def = (id: number, key: string, tiles: number | [number, number, number], more: Partial<BlockDef> = {}): BlockDef => ({
  id,
  key,
  solid: true,
  clear: false,
  hard: 1,
  tiles: typeof tiles === 'number' ? [tiles, tiles, tiles] : tiles,
  ...more
});

// Item ids for things that are not blocks; save.ts and items.ts share them.
const COAL_ITEM = 101;
const RAW_IRON_ITEM = 102;
const BERRIES_ITEM = 105;

const soft = { tool: 'shovel' as const };
const wood = { tool: 'axe' as const };
const rock = { tool: 'pick' as const, needs: 1 };

export const BLOCKS: readonly BlockDef[] = [
  def(AIR, 'air', 0, { solid: false, clear: true, hard: 0, drop: null }),
  def(GRASS, 'grass', [TILE.grassTop, TILE.grassSide, TILE.dirt], { hard: 0.6, ...soft, drop: DIRT }),
  def(DIRT, 'dirt', TILE.dirt, { hard: 0.5, ...soft }),
  def(STONE, 'stone', TILE.stone, { hard: 1.5, ...rock, drop: COBBLE }),
  def(SAND, 'sand', TILE.sand, { hard: 0.5, ...soft }),
  def(WATER, 'water', TILE.water, { solid: false, clear: true, liquid: true, hard: 0, drop: null }),
  def(LOG, 'log', [TILE.logTop, TILE.logSide, TILE.logTop], { hard: 2, ...wood }),
  def(LEAVES, 'leaves', TILE.leaves, { clear: true, hard: 0.2, drop: null }),
  def(PLANKS, 'planks', TILE.planks, { hard: 2, ...wood }),
  def(COBBLE, 'cobble', TILE.cobble, { hard: 2, ...rock }),
  def(GLASS, 'glass', TILE.glass, { clear: true, hard: 0.3, drop: null }),
  def(BRICK, 'brick', TILE.brick, { hard: 2, ...rock }),
  def(COAL_ORE, 'coalOre', TILE.coalOre, { hard: 3, ...rock, drop: COAL_ITEM }),
  def(IRON_ORE, 'ironOre', TILE.ironOre, { hard: 3, ...rock, needs: 2, drop: RAW_IRON_ITEM }),
  def(DEEPROCK, 'deeprock', TILE.deeprock, { fixed: true, hard: Infinity, drop: null }),
  def(CLAY_RED, 'clayRed', TILE.clayRed, { hard: 1.25, ...rock }),
  def(CLAY_BLUE, 'clayBlue', TILE.clayBlue, { hard: 1.25, ...rock }),
  def(CLAY_YELLOW, 'clayYellow', TILE.clayYellow, { hard: 1.25, ...rock }),
  def(CLAY_WHITE, 'clayWhite', TILE.clayWhite, { hard: 1.25, ...rock }),
  def(GRAVEL, 'gravel', TILE.gravel, { hard: 0.6, ...soft }),
  def(WORKBENCH, 'workbench', [TILE.benchTop, TILE.benchSide, TILE.planks], { hard: 2.5, ...wood }),
  def(FURNACE, 'furnace', [TILE.furnaceTop, TILE.furnaceSide, TILE.furnaceTop], { hard: 3.5, ...rock }),
  def(BERRY_BUSH, 'berryBush', TILE.berryBush, { clear: true, hard: 0.2, drop: BERRIES_ITEM }),
  def(TORCH, 'torch', TILE.torch, { solid: false, clear: true, hard: 0, light: 14, rests: true, box: [7 / 16, 0, 7 / 16, 9 / 16, 10 / 16, 9 / 16] }),
  def(BED, 'bed', [TILE.bedTop, TILE.bedSide, TILE.planks], { solid: false, clear: true, hard: 0.4, ...wood, rests: true, box: [0, 0, 0, 1, 9 / 16, 1] })
];

export const blockDef = (id: number): BlockDef => BLOCKS[id] ?? BLOCKS[AIR]!;
export const isSolid = (id: number) => blockDef(id).solid;
/** Faces next to this block are drawn (air and see-through blocks). */
export const isClear = (id: number) => blockDef(id).clear;
/** Stops light completely: whole, not see-through blocks. */
export const isOpaque = (id: number) => id !== AIR && !blockDef(id).clear;
/** What the aim can land on: anything but air and water. */
export const isPickable = (id: number) => id !== AIR && !blockDef(id).liquid;

/** Blocks the Creative picker offers, in picker order. */
export const PLACEABLE: readonly number[] = [
  GRASS, DIRT, STONE, COBBLE, SAND, GRAVEL, LOG, PLANKS, LEAVES, GLASS, BRICK,
  CLAY_RED, CLAY_YELLOW, CLAY_BLUE, CLAY_WHITE, COAL_ORE, IRON_ORE, WORKBENCH, FURNACE, BERRY_BUSH, TORCH, BED, WATER
];

export const DEFAULT_HOTBAR: readonly number[] = [GRASS, DIRT, STONE, COBBLE, PLANKS, LOG, GLASS, BRICK, CLAY_RED];
