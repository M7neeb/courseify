// The order in which the answers of a question are shown. Course files tend to list the right one
// first, so the file's order must never reach the screen.

import { parseNumeric } from './grade.ts';

/** "All the same" and "none of them" speak of the others, so they stand below them. */
const LAST = /^(alle|beide|beides|keine[rs]?|egal|all|both|none|neither)( sind| are)?( gleich.*| genannten.*| of (them|the above).*| the same.*)?[.!]?$|^(das (kann man|lässt sich) nicht sagen|gar nicht|you can't tell)[.!]?$/i;

function mixed(length: number, key: string): number[] {
  const out = Array.from({ length }, (_, i) => i);
  let a = 2166136261;
  for (let i = 0; i < key.length; i++) a = Math.imul(a ^ key.charCodeAt(i), 16777619);
  for (let i = length - 1; i > 0; i--) {
    a = (a + 0x6d2b79f5) | 0;
    let x = Math.imul(a ^ (a >>> 15), 1 | a);
    x = (x + Math.imul(x ^ (x >>> 7), 61 | x)) ^ x;
    const j = Math.floor((((x ^ (x >>> 14)) >>> 0) / 4294967296) * (i + 1));
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}

/** Places in the file, in the order they are shown. The same key gives the same order. */
export function optionOrder(options: readonly string[], key: string): number[] {
  // Plain numbers read best by size.
  const values = options.map((o) => parseNumeric(o));
  if (options.length > 2 && values.every((v) => v !== null)) return values.map((_, i) => i).sort((a, b) => values[a]! - values[b]! || a - b);
  const order = mixed(options.length, key);
  const last = (i: number) => (LAST.test(options[i]!.trim()) ? 1 : 0);
  return order.map((i, at) => ({ i, at })).sort((a, b) => last(a.i) - last(b.i) || a.at - b.at).map((x) => x.i);
}
