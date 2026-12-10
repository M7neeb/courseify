// The backpack: 36 slots, the first 9 are the hotbar. These change the array they are given.

import { itemDef } from './items.ts';

export const SLOTS = 36;

export interface Stack {
  id: number;
  n: number;
  /** Uses left, tools only. */
  wear?: number;
}

export type Slots = (Stack | null)[];

export const emptySlots = (): Slots => Array.from({ length: SLOTS }, () => null);

const stackOf = (id: number) => itemDef(id)?.stack ?? 64;

/** Puts items in, topping up stacks first (hotbar first), then empty slots. Returns how many did not fit. */
export function add(slots: Slots, id: number, n = 1): number {
  const def = itemDef(id);
  if (!def) return n;
  const max = def.stack;
  for (let i = 0; i < slots.length && n > 0; i++) {
    const s = slots[i];
    if (s && s.id === id && s.n < max) {
      const put = Math.min(n, max - s.n);
      s.n += put;
      n -= put;
    }
  }
  for (let i = 0; i < slots.length && n > 0; i++) {
    if (slots[i]) continue;
    const put = Math.min(n, max);
    slots[i] = def.tool ? { id, n: put, wear: def.tool.wear } : { id, n: put };
    n -= put;
  }
  return n;
}

export function count(slots: Slots, id: number): number {
  return slots.reduce((sum, s) => sum + (s && s.id === id ? s.n : 0), 0);
}

/** Takes items out, from the last slots first so the hotbar keeps what is in it. False (and no change) if short. */
export function remove(slots: Slots, id: number, n = 1): boolean {
  if (count(slots, id) < n) return false;
  for (let i = slots.length - 1; i >= 0 && n > 0; i--) {
    const s = slots[i];
    if (!s || s.id !== id) continue;
    const take = Math.min(n, s.n);
    s.n -= take;
    n -= take;
    if (s.n === 0) slots[i] = null;
  }
  return true;
}

/** Takes one from a given slot. */
export function takeOne(slots: Slots, i: number): void {
  const s = slots[i];
  if (!s) return;
  s.n -= 1;
  if (s.n <= 0) slots[i] = null;
}

/** Moves slot `from` onto slot `to`: same items merge up to a full stack, anything else swaps. */
export function move(slots: Slots, from: number, to: number): void {
  if (from === to) return;
  const a = slots[from];
  const b = slots[to];
  if (!a) return;
  if (b && b.id === a.id && b.wear === undefined && a.wear === undefined) {
    const put = Math.min(a.n, stackOf(a.id) - b.n);
    b.n += put;
    a.n -= put;
    if (a.n === 0) slots[from] = null;
    return;
  }
  slots[from] = b;
  slots[to] = a;
}

/** One use of the tool in a slot; a worn-out tool breaks. Returns true when it broke. */
export function wearOut(slots: Slots, i: number): boolean {
  const s = slots[i];
  if (!s || s.wear === undefined) return false;
  s.wear -= 1;
  if (s.wear > 0) return false;
  slots[i] = null;
  return true;
}
