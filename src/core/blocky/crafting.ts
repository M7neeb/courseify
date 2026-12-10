// Making things: a list of recipes rather than a grid. Some need a workbench or a furnace close by.

import { BED, COBBLE, FURNACE, GLASS, LOG, PLANKS, SAND, TORCH, WORKBENCH } from './blocks.ts';
import { add, count, remove, type Slots } from './inventory.ts';
import {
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
  WOOD_SWORD
} from './items.ts';

export type Station = 'bench' | 'furnace';

export interface Recipe {
  out: number;
  n: number;
  needs: [id: number, n: number][];
  at?: Station;
}

const tools = (material: number, pick: number, axe: number, shovel: number, sword: number): Recipe[] => [
  { out: pick, n: 1, needs: [[material, 3], [STICK, 2]], at: 'bench' },
  { out: axe, n: 1, needs: [[material, 3], [STICK, 2]], at: 'bench' },
  { out: shovel, n: 1, needs: [[material, 1], [STICK, 2]], at: 'bench' },
  { out: sword, n: 1, needs: [[material, 2], [STICK, 1]], at: 'bench' }
];

export const RECIPES: readonly Recipe[] = [
  { out: PLANKS, n: 4, needs: [[LOG, 1]] },
  { out: STICK, n: 4, needs: [[PLANKS, 2]] },
  { out: WORKBENCH, n: 1, needs: [[PLANKS, 4]] },
  { out: TORCH, n: 4, needs: [[COAL, 1], [STICK, 1]] },
  ...tools(PLANKS, WOOD_PICK, WOOD_AXE, WOOD_SHOVEL, WOOD_SWORD),
  ...tools(COBBLE, STONE_PICK, STONE_AXE, STONE_SHOVEL, STONE_SWORD),
  { out: FURNACE, n: 1, needs: [[COBBLE, 8]], at: 'bench' },
  { out: BED, n: 1, needs: [[PLANKS, 3], [MOSS, 3]], at: 'bench' },
  { out: IRON, n: 1, needs: [[RAW_IRON, 1], [COAL, 1]], at: 'furnace' },
  { out: GLASS, n: 1, needs: [[SAND, 1], [COAL, 1]], at: 'furnace' },
  { out: COOKED_MEAT, n: 1, needs: [[RAW_MEAT, 1], [COAL, 1]], at: 'furnace' },
  ...tools(IRON, IRON_PICK, IRON_AXE, IRON_SHOVEL, IRON_SWORD)
];

export const hasAll = (slots: Slots, r: Recipe) => r.needs.every(([id, n]) => count(slots, id) >= n);

/** Whether a recipe can be made now: everything carried and its station close by. */
export function canMake(slots: Slots, r: Recipe, near: ReadonlySet<Station>): boolean {
  return (!r.at || near.has(r.at)) && hasAll(slots, r);
}

/**
 * Makes one batch. Nothing changes unless it all works, including room for the result (the inputs are taken
 * out first, so a slot they free counts).
 */
export function make(slots: Slots, r: Recipe, near: ReadonlySet<Station>): boolean {
  if (!canMake(slots, r, near)) return false;
  const trial = slots.map((s) => (s ? { ...s } : null));
  for (const [id, n] of r.needs) remove(trial, id, n);
  if (add(trial, r.out, r.n) > 0) return false;
  trial.forEach((s, i) => (slots[i] = s));
  return true;
}

/** Which stations are within `reach` blocks of a point. */
export function stationsNear(get: (x: number, y: number, z: number) => number, x: number, y: number, z: number, reach = 5): Set<Station> {
  const out = new Set<Station>();
  const fx = Math.floor(x);
  const fy = Math.floor(y);
  const fz = Math.floor(z);
  for (let dy = -reach; dy <= reach; dy++) {
    for (let dz = -reach; dz <= reach; dz++) {
      for (let dx = -reach; dx <= reach; dx++) {
        const id = get(fx + dx, fy + dy, fz + dz);
        if (id === WORKBENCH) out.add('bench');
        else if (id === FURNACE) out.add('furnace');
      }
    }
  }
  return out;
}
