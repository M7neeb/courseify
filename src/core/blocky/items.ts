// Everything that can be carried. A block's item id is its block id; other things start at 100.

import { AIR, BLOCKS, blockDef, LEAVES, type ToolKind } from './blocks.ts';
import { hash3 } from './noise.ts';

export const STICK = 100;
export const COAL = 101;
export const RAW_IRON = 102;
export const IRON = 103;
export const APPLE = 104;
export const BERRIES = 105;
export const RAW_MEAT = 106;
export const COOKED_MEAT = 107;
export const MOSS = 108;
export const WOOD_PICK = 110;
export const STONE_PICK = 111;
export const IRON_PICK = 112;
export const WOOD_AXE = 113;
export const STONE_AXE = 114;
export const IRON_AXE = 115;
export const WOOD_SHOVEL = 116;
export const STONE_SHOVEL = 117;
export const IRON_SHOVEL = 118;
export const WOOD_SWORD = 119;
export const STONE_SWORD = 120;
export const IRON_SWORD = 121;

export const MAX_STACK = 64;

export interface ToolDef {
  kind: ToolKind;
  /** 1 wood, 2 stone, 3 iron. */
  tier: 1 | 2 | 3;
  /** Uses before it breaks. */
  wear: number;
}

export interface ItemDef {
  id: number;
  /** i18n key part: blocky.item.<key> (blocks use blocky.block.<key>). */
  key: string;
  stack: number;
  tool?: ToolDef;
  /** Hunger points it gives back. */
  food?: number;
  /** The block it places, for block items. */
  block?: number;
}

const WEAR = { 1: 60, 2: 130, 3: 250 } as const;
const TIER_SPEED = { 1: 2, 2: 4, 3: 6 } as const;
const tool = (id: number, key: string, kind: ToolKind, tier: 1 | 2 | 3): ItemDef => ({ id, key, stack: 1, tool: { kind, tier, wear: WEAR[tier] } });

const OTHER: ItemDef[] = [
  { id: STICK, key: 'stick', stack: MAX_STACK },
  { id: COAL, key: 'coal', stack: MAX_STACK },
  { id: RAW_IRON, key: 'rawIron', stack: MAX_STACK },
  { id: IRON, key: 'iron', stack: MAX_STACK },
  { id: APPLE, key: 'apple', stack: MAX_STACK, food: 4 },
  { id: BERRIES, key: 'berries', stack: MAX_STACK, food: 2 },
  { id: RAW_MEAT, key: 'rawMeat', stack: MAX_STACK, food: 2 },
  { id: COOKED_MEAT, key: 'cookedMeat', stack: MAX_STACK, food: 7 },
  { id: MOSS, key: 'moss', stack: MAX_STACK },
  tool(WOOD_PICK, 'woodPick', 'pick', 1),
  tool(STONE_PICK, 'stonePick', 'pick', 2),
  tool(IRON_PICK, 'ironPick', 'pick', 3),
  tool(WOOD_AXE, 'woodAxe', 'axe', 1),
  tool(STONE_AXE, 'stoneAxe', 'axe', 2),
  tool(IRON_AXE, 'ironAxe', 'axe', 3),
  tool(WOOD_SHOVEL, 'woodShovel', 'shovel', 1),
  tool(STONE_SHOVEL, 'stoneShovel', 'shovel', 2),
  tool(IRON_SHOVEL, 'ironShovel', 'shovel', 3),
  tool(WOOD_SWORD, 'woodSword', 'sword', 1),
  tool(STONE_SWORD, 'stoneSword', 'sword', 2),
  tool(IRON_SWORD, 'ironSword', 'sword', 3)
];

const ITEMS = new Map<number, ItemDef>([
  ...BLOCKS.filter((b) => b.id !== AIR && !b.liquid && !b.fixed).map((b): [number, ItemDef] => [b.id, { id: b.id, key: b.key, stack: MAX_STACK, block: b.id }]),
  ...OTHER.map((d): [number, ItemDef] => [d.id, d])
]);

export const itemDef = (id: number): ItemDef | undefined => ITEMS.get(id);
export const isItem = (id: unknown): id is number => typeof id === 'number' && ITEMS.has(id);
/** The i18n key for an item's name. */
export const itemName = (id: number) => (ITEMS.get(id)?.block !== undefined ? 'blocky.block.' : 'blocky.item.') + (ITEMS.get(id)?.key ?? 'air');

/**
 * Seconds to dig a block holding `held` (an item id or null for a bare hand), and whether anything drops.
 * Like the genre: the right tool divides the time by its speed; a block that needs a better pickaxe takes much
 * longer and gives nothing.
 */
export function digTime(block: number, held: number | null): { seconds: number; drops: boolean } {
  const b = blockDef(block);
  if (b.fixed || b.liquid || block === AIR) return { seconds: Infinity, drops: false };
  const t = held === null ? undefined : itemDef(held)?.tool;
  const right = !!t && t.kind === b.tool;
  const drops = !b.needs || (right && t!.kind === 'pick' && t!.tier >= b.needs);
  if (!drops) return { seconds: b.hard * 5, drops: false };
  return { seconds: (b.hard * 1.5) / (right ? TIER_SPEED[t!.tier] : 1), drops: true };
}

/** What a dug block gives, if anything. Leaves sometimes give an apple, the same way at the same spot. */
export function dropFor(block: number, x: number, y: number, z: number, seed: number): number | null {
  if (block === LEAVES) return hash3(seed + 77, x, y, z) < 1 / 12 ? APPLE : null;
  const d = blockDef(block).drop;
  return d === undefined ? block : d;
}

/** Damage a hit does holding `held`: swords most, then axes, other tools a little more than a fist. */
export function attackDamage(held: number | null): number {
  const t = held === null ? undefined : itemDef(held)?.tool;
  if (!t) return 1;
  if (t.kind === 'sword') return [4, 5, 7][t.tier - 1]!;
  if (t.kind === 'axe') return t.tier + 2;
  return 2;
}
