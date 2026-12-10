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
  gravel: 20
} as const;
export const TILE_COUNT = 21;

const def = (id: number, key: string, tiles: number | [number, number, number], more: Partial<BlockDef> = {}): BlockDef => ({
  id,
  key,
  solid: true,
  clear: false,
  tiles: typeof tiles === 'number' ? [tiles, tiles, tiles] : tiles,
  ...more
});

export const BLOCKS: readonly BlockDef[] = [
  def(AIR, 'air', 0, { solid: false, clear: true }),
  def(GRASS, 'grass', [TILE.grassTop, TILE.grassSide, TILE.dirt]),
  def(DIRT, 'dirt', TILE.dirt),
  def(STONE, 'stone', TILE.stone),
  def(SAND, 'sand', TILE.sand),
  def(WATER, 'water', TILE.water, { solid: false, clear: true, liquid: true }),
  def(LOG, 'log', [TILE.logTop, TILE.logSide, TILE.logTop]),
  def(LEAVES, 'leaves', TILE.leaves, { clear: true }),
  def(PLANKS, 'planks', TILE.planks),
  def(COBBLE, 'cobble', TILE.cobble),
  def(GLASS, 'glass', TILE.glass, { clear: true }),
  def(BRICK, 'brick', TILE.brick),
  def(COAL_ORE, 'coalOre', TILE.coalOre),
  def(IRON_ORE, 'ironOre', TILE.ironOre),
  def(DEEPROCK, 'deeprock', TILE.deeprock, { fixed: true }),
  def(CLAY_RED, 'clayRed', TILE.clayRed),
  def(CLAY_BLUE, 'clayBlue', TILE.clayBlue),
  def(CLAY_YELLOW, 'clayYellow', TILE.clayYellow),
  def(CLAY_WHITE, 'clayWhite', TILE.clayWhite),
  def(GRAVEL, 'gravel', TILE.gravel)
];

export const blockDef = (id: number): BlockDef => BLOCKS[id] ?? BLOCKS[AIR]!;
export const isSolid = (id: number) => blockDef(id).solid;
/** Faces next to this block are drawn (air and see-through blocks). */
export const isClear = (id: number) => blockDef(id).clear;
/** What the aim can land on: anything but air and water. */
export const isPickable = (id: number) => id !== AIR && !blockDef(id).liquid;

/** Blocks the Creative picker offers, in picker order. */
export const PLACEABLE: readonly number[] = [
  GRASS, DIRT, STONE, COBBLE, SAND, GRAVEL, LOG, PLANKS, LEAVES, GLASS, BRICK,
  CLAY_RED, CLAY_YELLOW, CLAY_BLUE, CLAY_WHITE, COAL_ORE, IRON_ORE, WATER
];

export const DEFAULT_HOTBAR: readonly number[] = [GRASS, DIRT, STONE, COBBLE, PLANKS, LOG, GLASS, BRICK, CLAY_RED];
