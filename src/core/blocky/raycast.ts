// What the player is looking at: steps through the grid block by block along the view ray.

export interface Hit {
  x: number;
  y: number;
  z: number;
  /** The face that was hit, as the step back out of the block. */
  face: [number, number, number];
  distance: number;
}

export function raycast(
  pickable: (x: number, y: number, z: number) => boolean,
  origin: readonly [number, number, number],
  dir: readonly [number, number, number],
  max: number
): Hit | null {
  const len = Math.hypot(dir[0], dir[1], dir[2]);
  if (len === 0) return null;
  const d = [dir[0] / len, dir[1] / len, dir[2] / len];
  const cell = [Math.floor(origin[0]), Math.floor(origin[1]), Math.floor(origin[2])];
  const step = d.map((v) => (v > 0 ? 1 : v < 0 ? -1 : 0));
  const tDelta = d.map((v) => (v === 0 ? Infinity : Math.abs(1 / v)));
  const tMax = d.map((v, i) => {
    if (v === 0) return Infinity;
    const edge = v > 0 ? cell[i]! + 1 - origin[i]! : origin[i]! - cell[i]!;
    return edge * tDelta[i]!;
  });
  let face: [number, number, number] = [0, 0, 0];
  let t = 0;
  while (t <= max) {
    if (pickable(cell[0]!, cell[1]!, cell[2]!)) return { x: cell[0]!, y: cell[1]!, z: cell[2]!, face, distance: t };
    const a = tMax[0]! < tMax[1]! ? (tMax[0]! < tMax[2]! ? 0 : 2) : tMax[1]! < tMax[2]! ? 1 : 2;
    t = tMax[a]!;
    tMax[a]! += tDelta[a]!;
    cell[a]! += step[a]!;
    face = [0, 0, 0];
    face[a] = -step[a]!;
  }
  return null;
}
