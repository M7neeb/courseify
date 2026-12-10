import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, BED, COBBLE, GLASS, GRASS, LEAVES, PLANKS, STONE, TORCH, WORKBENCH, blockDef, isOpaque } from './blocks.ts';
import { DAY, brightness, dayNumber, daylight, isNight, nextMorning, skyStrength } from './daylight.ts';
import { MAX_LIGHT, lightChunk, lightIndex } from './light.ts';
import { meshChunk } from './mesh.ts';
import { World } from './world.ts';
import { KINDS, SIGHT, newCreature, spawnSpot, type LightAt, strike, touches, update, drops, type Creature, type Surroundings } from './creatures.ts';
import { COAL, COOKED_MEAT, IRON_SWORD, MOSS, RAW_MEAT, STICK, STONE_SWORD, WOOD_AXE, WOOD_PICK, WOOD_SWORD, attackDamage, digTime, itemDef } from './items.ts';
import { RECIPES, make, type Station } from './crafting.ts';
import { add, count, emptySlots } from './inventory.ts';
import { hurt } from './vitals.ts';
import { newWorld, readBlocky } from './save.ts';
import { earnedAchievements } from '../achievements.ts';
import { emptyArcade } from '../arcade.ts';

/** A world with nothing but a stone floor, 7 x 7 chunks around the origin, so no generated land is in reach. */
function flatWorld(floor = 10): World {
  const w = new World(5);
  for (let cx = -3; cx <= 3; cx++) for (let cz = -3; cz <= 3; cz++) w.chunk(cx, cz).fill(AIR);
  for (let x = -48; x < 64; x++) for (let z = -48; z < 64; z++) w.set(x, floor, z, STONE);
  return w;
}

const skyAt = (w: World, x: number, y: number, z: number) => lightChunk(w, Math.floor(x / 16), Math.floor(z / 16)).sky[lightIndex(x - Math.floor(x / 16) * 16, y, z - Math.floor(z / 16) * 16)]!;
const torchAt = (w: World, x: number, y: number, z: number) => lightChunk(w, Math.floor(x / 16), Math.floor(z / 16)).torch[lightIndex(x - Math.floor(x / 16) * 16, y, z - Math.floor(z / 16) * 16)]!;

test('a day lasts 20 minutes: bright day, a fading dusk, dark night, then dawn', () => {
  assert.equal(DAY, 1200);
  assert.equal(daylight(0), 1);
  assert.equal(daylight(500), 1);
  const dusk = daylight(590);
  assert.ok(dusk > 0 && dusk < 1);
  assert.equal(daylight(800), 0);
  assert.ok(daylight(1150) > 0 && daylight(1150) < 1);
  // No jump from one day to the next.
  assert.ok(Math.abs(daylight(DAY - 0.01) - daylight(DAY)) < 0.01);
  assert.equal(daylight(DAY + 800), 0);
  assert.equal(isNight(300), false);
  assert.equal(isNight(800), true);
  assert.deepEqual([dayNumber(0), dayNumber(1199), dayNumber(1200), dayNumber(5000)], [1, 1, 2, 5]);
  assert.equal(nextMorning(800), 1200);
  assert.equal(nextMorning(2000), 2400);
  assert.ok(skyStrength(800) < 0.5 && skyStrength(0) === 1);
});

test('light: open sky is full, a sealed room is dark, light leaks in through a gap and fades with each block', () => {
  const w = flatWorld();
  assert.equal(skyAt(w, 4, 11, 4), MAX_LIGHT);
  // A closed stone box: walls and a roof around the cells x 2..6, z 2..6, y 11..13.
  for (let x = 1; x <= 7; x++) for (let z = 1; z <= 7; z++) for (let y = 11; y <= 14; y++) {
    const edge = x === 1 || x === 7 || z === 1 || z === 7 || y === 14;
    if (edge) w.set(x, y, z, STONE);
  }
  assert.equal(skyAt(w, 4, 11, 4), 0, 'no light in a sealed room');
  // A doorway in the west wall: the sky light comes in and drops by one per block.
  w.set(1, 11, 4, AIR);
  assert.equal(skyAt(w, 1, 11, 4), 14);
  assert.equal(skyAt(w, 2, 11, 4), 13);
  assert.equal(skyAt(w, 5, 11, 4), 10);
  // Glass lets the sky through, leaves take a little off.
  w.set(1, 11, 4, STONE);
  w.set(4, 14, 4, GLASS);
  assert.equal(skyAt(w, 4, 13, 4), MAX_LIGHT);
  w.set(4, 14, 4, LEAVES);
  assert.equal(skyAt(w, 4, 13, 4), 14);
});

test('a torch lights its cell at 14 and one less per block, not through walls, and across chunk edges', () => {
  const w = flatWorld();
  w.set(4, 11, 4, TORCH);
  assert.equal(torchAt(w, 4, 11, 4), 14);
  assert.equal(torchAt(w, 7, 11, 4), 11);
  assert.equal(torchAt(w, 4, 11, 9), 9);
  // Behind a wall the light has to go round it.
  for (let y = 11; y < 30; y++) for (let z = -20; z < 30; z++) w.set(6, y, z, STONE);
  assert.equal(torchAt(w, 7, 11, 4), 0);
  // A torch in the next chunk still lights this one's edge.
  const w2 = flatWorld();
  w2.set(18, 11, 4, TORCH);
  assert.equal(torchAt(w2, 15, 11, 4), 11);
  assert.equal(lightChunk(w2, 0, 0).torch[lightIndex(15, 11, 4)], 11);
});

test('meshes carry the light: a face in the dark is dark, one by a torch is lit', () => {
  const w = flatWorld();
  // Roof over the whole floor around the origin chunk.
  for (let x = -14; x < 30; x++) for (let z = -14; z < 30; z++) w.set(x, 13, z, STONE);
  const floorTop = (m: ReturnType<typeof meshChunk>, x: number, z: number) => {
    const p = m.opaque.positions;
    for (let i = 0; i < p.length; i += 3) if (p[i] === x + 0.5 - 0.5 && p[i + 1] === 11 && p[i + 2] === z) return [m.opaque.colors[i + 1]!, m.opaque.colors[i + 2]!];
    return null;
  };
  const dark = floorTop(meshChunk(w, 0, 0), 4, 4)!;
  assert.deepEqual(dark, [0, 0]);
  w.set(4, 11, 4, TORCH);
  const lit = floorTop(meshChunk(w, 0, 0), 5, 5)!;
  assert.ok(lit[1] > 0.7, `torch light ${lit[1]}`);
  assert.equal(lit[0], 0);
});

test('torches and beds are drawn as small boxes and let light pass', () => {
  const w = flatWorld();
  w.set(4, 11, 4, TORCH);
  const m = meshChunk(w, 0, 0);
  // The floor's top face under the torch still shows, and the torch has 5 faces (its bottom sits on the floor).
  const floorOnly = (() => {
    const v = flatWorld();
    return meshChunk(v, 0, 0).opaque.indices.length;
  })();
  assert.equal(m.opaque.indices.length - floorOnly, 5 * 6);
  const xs = [...m.opaque.positions].filter((_, i) => i % 3 === 0 && m.opaque.positions[i + 1]! > 11);
  assert.ok(xs.every((x) => x >= 4 + 7 / 16 - 1e-6 && x <= 4 + 9 / 16 + 1e-6), 'the torch is thin');
  for (const id of [TORCH, BED]) {
    assert.equal(isOpaque(id), false);
    assert.equal(blockDef(id).solid, false);
    assert.equal(blockDef(id).rests, true);
  }
  assert.equal(blockDef(TORCH).light, 14);
  assert.equal(digTime(TORCH, null).seconds, 0);
});

/** Surroundings on a flat stone floor at y 10, standing at y 11. */
function flat(target: Surroundings['target'], sunlit = false): Surroundings {
  let seed = 1;
  return {
    solid: (_x, y) => y <= 10,
    water: () => false,
    target,
    sunlit: () => sunlit,
    rand: () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  };
}
const run = (c: Creature, s: Surroundings, seconds: number) => {
  const out: string[] = [];
  for (let t = 0; t < seconds; t += 1 / 30) {
    const r = update(c, 1 / 30, s);
    if (r) out.push(r);
    if (r === 'gone') break;
  }
  return out;
};

test('a gloom goes for the player, bites once a second when touching, and fades away in daylight', () => {
  const g = newCreature(1, 'gloom', 0.5, 11, 0.5);
  const target = { x: 0.5, y: 11, z: 8.5 };
  run(g, flat(target), 1.5);
  assert.ok(g.z > 2.5, `moved toward the player: z ${g.z}`);
  const edge = newCreature(7, 'gloom', 0.5, 11, 0.5);
  run(edge, flat({ x: 0.5, y: 11, z: 22.5 }), 1.5);
  assert.ok(edge.z > 2.5, `a player 22 blocks off is seen: z ${edge.z}`);
  const far = newCreature(2, 'gloom', 0.5, 11, 0.5);
  const away = { x: 0.5, y: 11, z: 40 };
  run(far, flat(away), 3);
  assert.ok(Math.abs(far.z - 0.5) < 6, 'a player out of sight is not hunted');
  const deep = newCreature(8, 'gloom', 0.5, 11, 0.5);
  run(deep, flat({ x: 0.5, y: 31, z: 8.5 }), 3);
  assert.ok(Math.abs(deep.z - 0.5) < 6, 'a player far above, out of reach, is not hunted');

  // Penned in its own cell, so its hops can not carry it away from the player.
  const close = newCreature(3, 'gloom', 0.5, 11, 0.5);
  const pen = { ...flat({ x: 0.5, y: 11, z: 0.9 }), solid: (x: number, y: number, z: number) => y <= 10 || x !== 0 || z !== 0 };
  const bites = run(close, pen, 2.5).filter((r) => r === 'bite');
  assert.ok(bites.length >= 2 && bites.length <= 3, `bites in 2.5 s: ${bites.length}`);
  assert.ok(touches(newCreature(4, 'gloom', 0, 11, 0), { x: 0.6, y: 11, z: 0 }));
  assert.equal(touches(newCreature(5, 'gloom', 0, 11, 0), { x: 0, y: 13.5, z: 0 }), false);

  const sun = newCreature(6, 'gloom', 0.5, 11, 0.5);
  const result = run(sun, flat(null, true), 3);
  assert.deepEqual(result, ['gone']);
});

test('a gloom walks round a wall between it and the player instead of pushing at it', () => {
  const g = newCreature(1, 'gloom', 0.5, 11, 0.5);
  const target = { x: 0.5, y: 11, z: 8.5 };
  const base = flat(target);
  // Two blocks high, too tall to hop, with open ground past either end.
  const wall = (x: number, y: number, z: number) => z === 4 && x >= -3 && x <= 3 && (y === 11 || y === 12);
  run(g, { ...base, solid: (x, y, z) => base.solid(x, y, z) || wall(x, y, z) }, 12);
  assert.ok(g.z > 5, `got past the wall: at ${g.x.toFixed(1)}, ${g.z.toFixed(1)}`);
});

test('hits hurt creatures and knock them back; a hit mossback runs off; drops and damage', () => {
  const m = newCreature(1, 'mossback', 0.5, 11, 0.5);
  assert.equal(m.health, KINDS.mossback.health);
  assert.equal(strike(m, 4, 0.5, 3), false);
  assert.equal(m.health, 4);
  assert.ok(m.vz < 0 && m.vy > 0, 'pushed away from the player and up');
  run(m, flat({ x: 0.5, y: 11, z: 3 }), 2);
  assert.ok(m.z < -2, `ran away: z ${m.z}`);
  assert.equal(strike(m, 4, 0, 0), true);
  assert.equal(m.health, 0);
  const d = drops('mossback', () => 0.99);
  assert.deepEqual(d, [[RAW_MEAT, 2], [MOSS, 2]]);
  assert.deepEqual(drops('mossback', () => 0), [[RAW_MEAT, 1], [MOSS, 1]]);
  assert.deepEqual(drops('gloom', () => 0.5), []);
  assert.deepEqual([null, WOOD_PICK, WOOD_AXE, WOOD_SWORD, STONE_SWORD, IRON_SWORD].map(attackDamage), [1, 2, 3, 4, 5, 7]);
  const v = { health: 4, hunger: 20, air: 10 };
  assert.equal(hurt(v, 3), null);
  assert.equal(hurt(v, 3), 'creature');
  assert.equal(v.health, 0);
});

test('glooms appear only where it is dark; mossbacks only on sunlit grass', () => {
  const w = flatWorld();
  const get = (x: number, y: number, z: number) => w.get(x, y, z);
  const open: LightAt = () => ({ sky: 15, torch: 0 });
  const from = { x: 0.5, y: 11, z: 0.5 };
  let n = 0;
  const rand = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  const tries = (kind: 'gloom' | 'mossback', daylightNow: number, light: LightAt = open) => {
    const spots = [];
    for (let i = 0; i < 40; i++) {
      const s = spawnSpot(kind, get, light, daylightNow, from, rand);
      if (s) spots.push(s);
    }
    return spots;
  };
  // Open stone under the night sky: glooms, at 12 to 24 blocks, standing on the floor, close enough to see the player.
  const night = tries('gloom', 0);
  assert.ok(night.length > 0);
  for (const [x, y, z] of night) {
    const d = Math.hypot(x - from.x, z - from.z);
    assert.ok(d >= 11 && d <= 25 && d < SIGHT, `distance ${d}`);
    assert.equal(y, 11);
  }
  assert.equal(tries('gloom', 1).length, 0, 'not in daylight');
  assert.equal(tries('gloom', 0, () => ({ sky: 15, torch: 5 })).length, 0, 'not near a torch');
  // Stone is no meadow.
  assert.equal(tries('mossback', 1).length, 0);
  for (let x = -48; x < 64; x++) for (let z = -48; z < 64; z++) w.set(x, 10, z, GRASS);
  assert.ok(tries('mossback', 1).length > 0);
  assert.equal(tries('mossback', 1, () => ({ sky: 8, torch: 0 })).length, 0, 'not in shade');
  assert.equal(tries('gloom', 0, () => null).length, 0, 'not where the light is not known yet');
});

test('new recipes: torches, a bed at the bench, swords, and cooking meat at the furnace', () => {
  const find = (out: number) => RECIPES.find((r) => r.out === out)!;
  const none = new Set<Station>();
  const bench = new Set<Station>(['bench']);
  const furnace = new Set<Station>(['furnace']);
  const s = emptySlots();
  add(s, COAL, 2);
  add(s, STICK, 1);
  assert.ok(make(s, find(TORCH), none));
  assert.equal(count(s, TORCH), 4);
  add(s, PLANKS, 3);
  add(s, MOSS, 3);
  assert.equal(make(s, find(BED), none), false);
  assert.ok(make(s, find(BED), bench));
  assert.equal(count(s, BED), 1);
  add(s, COBBLE, 2);
  add(s, STICK, 1);
  assert.ok(make(s, find(STONE_SWORD), bench));
  assert.equal(itemDef(STONE_SWORD)!.tool!.kind, 'sword');
  add(s, RAW_MEAT, 1);
  assert.equal(make(s, find(COOKED_MEAT), bench), false);
  assert.ok(make(s, find(COOKED_MEAT), furnace));
  assert.ok(itemDef(COOKED_MEAT)!.food! > itemDef(RAW_MEAT)!.food!);
  assert.ok(RECIPES.find((r) => r.out === WORKBENCH));
});

test('the time of day, the bed and the feats are saved and read back safely', () => {
  const w = newWorld('Wild', 3, 'now', 'w', 'survival');
  assert.equal(w.time, 0);
  assert.deepEqual(w.survival!.feats, []);
  const back = (raw: object) => readBlocky({ worlds: [{ ...w, ...raw }], deleted: [] })!.worlds[0]!;
  assert.equal(back({ time: 3456.5 }).time, 3456.5);
  assert.equal(back({ time: -4 }).time, 0);
  assert.equal(back({ time: 'x' }).time, 0);
  const old: Partial<typeof w> = { ...w };
  delete old.time;
  assert.equal(readBlocky({ worlds: [old], deleted: [] })!.worlds[0]!.time, 0, 'worlds from before nights start in the morning');
  const sv = (s: object) => back({ survival: { ...w.survival, ...s } }).survival!;
  assert.deepEqual(sv({ feats: ['slept', 'slept', 'nope', 3] }).feats, ['slept']);
  assert.deepEqual(sv({ feats: undefined }).feats, []);
  assert.deepEqual(sv({ bed: [4, 30, -2] }).bed, [4, 30, -2]);
  assert.equal(sv({ bed: [4, 300, -2] }).bed, undefined);
  assert.equal(sv({ bed: [4.5, 3, 2] }).bed, undefined);
  assert.equal(sv({ bed: 'here' }).bed, undefined);
});

test('sleeping through a night and beating a gloom earn the two night achievements', () => {
  const w = newWorld('Wild', 3, 'now', 'w', 'survival');
  const earned = () => earnedAchievements([], { endgames: {}, arcade: { ...emptyArcade(), blocky: { worlds: [w], deleted: [] } } } as never);
  assert.equal(earned().has('blocky-night'), false);
  assert.equal(earned().has('blocky-gloom'), false);
  w.survival!.feats = ['slept'];
  assert.ok(earned().has('blocky-night'));
  w.survival!.feats.push('gloom');
  assert.ok(earned().has('blocky-gloom'));
});

test('creatures look as bright as the land around them', () => {
  assert.equal(brightness(15, 0, 1), 1);
  assert.ok(brightness(0, 0, 1) < 0.1, 'a sealed cave is nearly black');
  assert.ok(brightness(15, 0, skyStrength(800)) < 0.3, 'night');
  assert.ok(brightness(15, 0, skyStrength(800)) < brightness(0, 12, skyStrength(800)), 'a torch beats the night sky');
});
