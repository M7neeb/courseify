import { test } from 'node:test';
import assert from 'node:assert/strict';
import { BERRY_BUSH, BLOCKS, COAL_ORE, COBBLE, DEEPROCK, DIRT, FURNACE, GLASS, GRASS, IRON_ORE, LEAVES, LOG, PLANKS, SAND, STONE, TILE_COUNT, WATER, WORKBENCH } from './blocks.ts';
import { APPLE, BERRIES, COAL, IRON, IRON_PICK, RAW_IRON, STICK, STONE_PICK, WOOD_AXE, WOOD_PICK, WOOD_SHOVEL, digTime, dropFor, itemDef, itemName } from './items.ts';
import { SLOTS, add, count, emptySlots, move, remove, takeOne, wearOut } from './inventory.ts';
import { RECIPES, canMake, make, stationsNear, type Station } from './crafting.ts';
import { MAX_AIR, eat, freshClocks, fullVitals, land, tick } from './vitals.ts';
import { newWorld, readBlocky, upsertWorld, emptyBlocky } from './save.ts';
import { HEIGHT, findSpawn, generateChunk, heightAt, index, bushAt, CHUNK } from './terrain.ts';
import { World } from './world.ts';
import { ATLAS_COLS, ATLAS_ROWS } from './mesh.ts';
import { earnedAchievements } from '../achievements.ts';
import { emptyArcade } from '../arcade.ts';

const none = new Set<Station>();
const recipe = (out: number) => RECIPES.find((r) => r.out === out)!;

test('every tile fits the sheet and every block points at real tiles', () => {
  assert.ok(TILE_COUNT <= ATLAS_COLS * ATLAS_ROWS);
  for (const b of BLOCKS) for (const t of b.tiles) assert.ok(t < TILE_COUNT, `${b.key} uses tile ${t}`);
});

test('digging: the right tool is faster, stone needs a pickaxe, iron ore a stone one', () => {
  assert.equal(digTime(DIRT, null).seconds, 0.75);
  assert.ok(digTime(DIRT, WOOD_SHOVEL).seconds < digTime(DIRT, null).seconds);
  assert.ok(digTime(LOG, WOOD_AXE).seconds < digTime(LOG, WOOD_PICK).seconds);
  assert.deepEqual(digTime(STONE, null), { seconds: 7.5, drops: false });
  assert.equal(digTime(STONE, WOOD_PICK).drops, true);
  assert.ok(digTime(STONE, STONE_PICK).seconds < digTime(STONE, WOOD_PICK).seconds);
  assert.equal(digTime(IRON_ORE, WOOD_PICK).drops, false);
  assert.equal(digTime(IRON_ORE, STONE_PICK).drops, true);
  assert.equal(digTime(STONE, STICK).drops, false, 'a stick is no pickaxe');
  assert.equal(digTime(DEEPROCK, IRON_PICK).seconds, Infinity);
  assert.equal(digTime(WATER, null).seconds, Infinity);
});

test('what digging gives', () => {
  assert.equal(dropFor(GRASS, 0, 0, 0, 1), DIRT);
  assert.equal(dropFor(STONE, 0, 0, 0, 1), COBBLE);
  assert.equal(dropFor(COAL_ORE, 0, 0, 0, 1), COAL);
  assert.equal(dropFor(IRON_ORE, 0, 0, 0, 1), RAW_IRON);
  assert.equal(dropFor(GLASS, 0, 0, 0, 1), null);
  assert.equal(dropFor(BERRY_BUSH, 0, 0, 0, 1), BERRIES);
  assert.equal(dropFor(PLANKS, 0, 0, 0, 1), PLANKS);
  let apples = 0;
  for (let i = 0; i < 1200; i++) if (dropFor(LEAVES, i, 30, 7, 1) === APPLE) apples++;
  assert.ok(apples > 60 && apples < 150, `${apples} apples from 1200 leaves`);
  assert.equal(dropFor(LEAVES, 5, 30, 7, 1), dropFor(LEAVES, 5, 30, 7, 1));
  assert.equal(itemName(STONE), 'blocky.block.stone');
  assert.equal(itemName(STICK), 'blocky.item.stick');
});

test('the backpack fills stacks first, then empty slots, and says what did not fit', () => {
  const s = emptySlots();
  assert.equal(s.length, SLOTS);
  assert.equal(add(s, DIRT, 70), 0);
  assert.deepEqual([s[0], s[1]], [{ id: DIRT, n: 64 }, { id: DIRT, n: 6 }]);
  add(s, DIRT, 3);
  assert.equal(s[1]!.n, 9);
  add(s, WOOD_PICK);
  add(s, WOOD_PICK);
  assert.deepEqual([s[2], s[3]], [{ id: WOOD_PICK, n: 1, wear: 60 }, { id: WOOD_PICK, n: 1, wear: 60 }]);
  const full = emptySlots();
  assert.equal(add(full, COBBLE, 64 * 36 + 5), 5);
  assert.equal(count(full, COBBLE), 64 * 36);
  assert.equal(add(full, 9999), 1, 'unknown items are refused');
});

test('taking out, moving and wearing tools', () => {
  const s = emptySlots();
  add(s, DIRT, 70);
  assert.equal(remove(s, DIRT, 100), false);
  assert.equal(count(s, DIRT), 70, 'nothing taken when short');
  assert.equal(remove(s, DIRT, 10), true);
  assert.deepEqual([s[0], s[1]], [{ id: DIRT, n: 60 }, null], 'the later slot goes first');
  s[5] = { id: DIRT, n: 10 };
  move(s, 5, 0);
  assert.deepEqual([s[0], s[5]], [{ id: DIRT, n: 64 }, { id: DIRT, n: 6 }]);
  s[7] = { id: SAND, n: 2 };
  move(s, 7, 5);
  assert.deepEqual([s[5], s[7]], [{ id: SAND, n: 2 }, { id: DIRT, n: 6 }]);
  takeOne(s, 5);
  takeOne(s, 5);
  assert.equal(s[5], null);
  add(s, WOOD_PICK);
  const at = s.findIndex((x) => x?.id === WOOD_PICK);
  for (let i = 0; i < 59; i++) assert.equal(wearOut(s, at), false);
  assert.equal(wearOut(s, at), true);
  assert.equal(s[at], null);
});

test('crafting: a log to planks to sticks, tools at a workbench, iron at a furnace', () => {
  const s = emptySlots();
  add(s, LOG, 2);
  assert.ok(make(s, recipe(PLANKS), none));
  assert.ok(make(s, recipe(PLANKS), none));
  assert.equal(count(s, PLANKS), 8);
  assert.equal(count(s, LOG), 0);
  assert.equal(make(s, recipe(PLANKS), none), false);
  assert.ok(make(s, recipe(STICK), none));
  assert.equal(count(s, STICK), 4);
  assert.equal(canMake(s, recipe(WOOD_PICK), none), false, 'a pickaxe needs a workbench');
  assert.ok(make(s, recipe(WOOD_PICK), new Set<Station>(['bench'])));
  assert.equal(count(s, WOOD_PICK), 1);
  assert.equal(count(s, PLANKS), 3);
  add(s, RAW_IRON, 2);
  add(s, COAL, 1);
  assert.equal(make(s, recipe(IRON), new Set<Station>(['bench'])), false);
  assert.ok(make(s, recipe(IRON), new Set<Station>(['furnace'])));
  assert.equal(make(s, recipe(IRON), new Set<Station>(['furnace'])), false, 'out of coal');
  assert.equal(count(s, IRON), 1);
});

test('crafting into a full backpack only works when the inputs free a slot', () => {
  const s = emptySlots();
  for (let i = 0; i < SLOTS; i++) s[i] = { id: COBBLE, n: 64 };
  s[3] = { id: LOG, n: 1 };
  assert.ok(make(s, recipe(PLANKS), none), 'the log slot empties and takes the planks');
  assert.deepEqual(s[3], { id: PLANKS, n: 4 });
  s[4] = { id: PLANKS, n: 64 };
  s[3] = { id: LOG, n: 2 };
  const before = JSON.stringify(s);
  assert.equal(make(s, recipe(PLANKS), none), false, 'no room: nothing taken');
  assert.equal(JSON.stringify(s), before);
});

test('stations are found within reach', () => {
  const at = (x: number, y: number, z: number) => (x === 3 && y === 10 && z === 0 ? WORKBENCH : x === 9 && y === 10 && z === 0 ? FURNACE : 0);
  assert.deepEqual([...stationsNear(at, 0.5, 10, 0.5)], ['bench']);
  assert.deepEqual([...stationsNear(at, 6.5, 10.2, 0.5)].sort(), ['bench', 'furnace']);
});

test('health: falls hurt past three blocks, water runs out of air, food heals', () => {
  const v = fullVitals();
  const c = freshClocks();
  assert.equal(land(v, 3), null);
  assert.equal(v.health, 20);
  assert.equal(land(v, 8.5), null);
  assert.equal(v.health, 15);
  assert.equal(land(v, 30), 'fall');
  assert.equal(v.health, 0);

  const w = fullVitals();
  let cause = null;
  let t = 0;
  while (!cause && t < 60) {
    cause = tick(w, c, 0.1, { underwater: true, running: false, jumps: 0 });
    t += 0.1;
  }
  assert.equal(cause, 'drown');
  // About 20 s: 10 s of air, then 2 damage a second, less the 1 point a well-fed player heals meanwhile.
  assert.ok(t > 20 && t < 22, `drowned after ${t.toFixed(1)} s`);

  const air = fullVitals();
  air.air = 2;
  tick(air, freshClocks(), 1, { underwater: false, running: false, jumps: 0 });
  assert.equal(air.air, 6);
  tick(air, freshClocks(), 5, { underwater: false, running: false, jumps: 0 });
  assert.equal(air.air, MAX_AIR);

  const hurt = { health: 10, hunger: 20, air: MAX_AIR };
  const hc = freshClocks();
  for (let i = 0; i < 80; i++) tick(hurt, hc, 0.1, { underwater: false, running: false, jumps: 0 });
  assert.equal(hurt.health, 12, 'two points in eight seconds when well fed');
});

test('hunger drains faster when running, starving hurts but never kills, eating fills up', () => {
  const idle = fullVitals();
  const run = fullVitals();
  const ci = freshClocks();
  const cr = freshClocks();
  for (let i = 0; i < 600; i++) {
    tick(idle, ci, 0.1, { underwater: false, running: false, jumps: 0 });
    tick(run, cr, 0.1, { underwater: false, running: true, jumps: 0 });
  }
  assert.equal(idle.hunger, 19);
  assert.equal(run.hunger, 17);
  const starving = { health: 3, hunger: 0, air: MAX_AIR };
  const cs = freshClocks();
  for (let i = 0; i < 1000; i++) assert.equal(tick(starving, cs, 0.1, { underwater: false, running: false, jumps: 0 }), null);
  assert.equal(starving.health, 1);
  assert.ok(eat(starving, itemDef(APPLE)!.food!));
  assert.equal(starving.hunger, 4);
  assert.equal(eat(fullVitals(), 2), false);
});

test('berry bushes grow on grass, rarely, and never where the player starts', () => {
  let bushes = 0;
  for (let cx = -4; cx < 4; cx++) {
    for (let cz = -4; cz < 4; cz++) {
      const c = generateChunk(7, cx, cz);
      for (let lz = 0; lz < CHUNK; lz++) {
        for (let lx = 0; lx < CHUNK; lx++) {
          const h = heightAt(7, cx * CHUNK + lx, cz * CHUNK + lz);
          if (h + 1 < HEIGHT && c[index(lx, h + 1, lz)] === BERRY_BUSH) {
            bushes++;
            assert.equal(c[index(lx, h, lz)], GRASS);
            assert.ok(bushAt(7, cx * CHUNK + lx, cz * CHUNK + lz));
          }
        }
      }
    }
  }
  assert.ok(bushes > 3 && bushes < 200, `${bushes} bushes`);
  for (const seed of [1, 7, 42, 2026]) {
    const [x, y, z] = findSpawn(seed);
    assert.equal(new World(seed).get(Math.floor(x), y, Math.floor(z)), 0);
  }
});

test('a survival world saves its backpack and health, and broken saves are tidied', () => {
  const w = newWorld('Wild', 3, 'now', 'w', 'survival');
  assert.equal(w.mode, 'survival');
  assert.equal(w.survival!.slots.length, SLOTS);
  add(w.survival!.slots, DIRT, 5);
  add(w.survival!.slots, WOOD_PICK);
  w.survival!.health = 7;
  w.survival!.made = [WOOD_PICK];
  const r = readBlocky(JSON.parse(JSON.stringify(upsertWorld(emptyBlocky(), w))))!;
  assert.deepEqual(r.worlds[0]!.survival, w.survival);

  const bad = readBlocky({
    worlds: [{ ...w, survival: { health: 0, hunger: 99, air: -1, slots: [{ id: 9999, n: 1 }, { id: DIRT, n: 500 }, { id: WOOD_PICK, n: 3, wear: 999 }, { id: STONE, n: 0 }], made: [WOOD_PICK, 'x', WOOD_PICK] } }],
    deleted: []
  })!.worlds[0]!.survival!;
  assert.deepEqual(bad.slots.slice(0, 4), [null, { id: DIRT, n: 64 }, { id: WOOD_PICK, n: 1, wear: 60 }, null]);
  assert.deepEqual([bad.health, bad.hunger, bad.air], [20, 20, 0]);
  assert.deepEqual(bad.made, [WOOD_PICK]);
  assert.equal(newWorld('Build', 3, 'now', 'b').survival, undefined);
  assert.equal(readBlocky({ worlds: [{ ...w, mode: 'creative' }], deleted: [] })!.worlds[0]!.survival, undefined);
});

test('making a pickaxe earns the tool achievement, an iron one the iron achievement', () => {
  const w = newWorld('Wild', 3, 'now', 'w', 'survival');
  const earned = () => earnedAchievements([], { endgames: {}, arcade: { ...emptyArcade(), blocky: { worlds: [w], deleted: [] } } } as never);
  assert.equal(earned().has('blocky-tool'), false);
  w.survival!.made = [STICK, STONE_PICK];
  assert.ok(earned().has('blocky-tool'));
  assert.equal(earned().has('blocky-iron'), false);
  w.survival!.made.push(IRON_PICK);
  assert.ok(earned().has('blocky-iron'));
});

test('timers built from small steps land on time (no lost fraction per point)', () => {
  const v = { health: 20, hunger: 10, air: MAX_AIR };
  const c = freshClocks();
  for (let i = 0; i < 150; i++) tick(v, c, 0.1, { underwater: true, running: false, jumps: 0 });
  assert.equal(v.health, 10, 'five whole seconds without air: five hits of 2');
});
