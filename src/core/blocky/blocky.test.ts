import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AIR, BLOCKS, DEEPROCK, GLASS, GRASS, LEAVES, LOG, SAND, STONE, WATER, isPickable, isSolid } from './blocks.ts';
import { fbm2, hash3, noise2, noise3 } from './noise.ts';
import { CHUNK, HEIGHT, SEA, findSpawn, generateChunk, heightAt, index, treeAt } from './terrain.ts';
import { World } from './world.ts';
import { FACES, meshChunk } from './mesh.ts';
import { raycast } from './raycast.ts';
import { EYE, blockOverlapsPlayer, lookDir, newPlayer, step, type MoveInput } from './physics.ts';
import { MAX_EDITS, deleteWorld, emptyBlocky, mergeBlocky, newWorld, readBlocky, seedFrom, upsertWorld } from './save.ts';
import { emptyArcade, mergeArcade, readArcade } from '../arcade.ts';

const SEED = 12345;

test('noise is the same for the same seed and stays in range', () => {
  assert.equal(hash3(1, 2, 3, 4), hash3(1, 2, 3, 4));
  assert.notEqual(hash3(1, 2, 3, 4), hash3(2, 2, 3, 4));
  for (let i = 0; i < 500; i++) {
    const v = [noise2(SEED, i * 0.37, i * 0.11), noise3(SEED, i * 0.3, i * 0.2, i * 0.1), fbm2(SEED, i / 7, i / 3)];
    for (const n of v) assert.ok(n >= 0 && n < 1, `out of range: ${n}`);
  }
});

test('a seed always grows the same chunk; another seed grows another', () => {
  assert.deepEqual(generateChunk(SEED, 3, -2), generateChunk(SEED, 3, -2));
  assert.notDeepEqual(generateChunk(SEED, 0, 0), generateChunk(SEED + 1, 0, 0));
});

test('the ground: deep rock at the bottom, grass on land, sand and water by the sea', () => {
  let land = 0;
  let sea = 0;
  for (let cx = -3; cx <= 3; cx++) {
    for (let cz = -3; cz <= 3; cz++) {
      const c = generateChunk(SEED, cx, cz);
      for (let lz = 0; lz < CHUNK; lz++) {
        for (let lx = 0; lx < CHUNK; lx++) {
          const x = cx * CHUNK + lx;
          const z = cz * CHUNK + lz;
          const h = heightAt(SEED, x, z);
          assert.equal(c[index(lx, 0, lz)], DEEPROCK);
          assert.ok(h >= 3 && h < HEIGHT - 4);
          const top = c[index(lx, h, lz)];
          if (h > SEA + 1) {
            land++;
            assert.ok(top === GRASS || top === AIR, `top at ${x},${z} is ${top}`); // AIR: a cave mouth
          } else if (h < SEA) {
            sea++;
            assert.equal(c[index(lx, SEA, lz)], WATER);
            assert.notEqual(top, GRASS);
          }
        }
      }
    }
  }
  assert.ok(land > 100, 'some land');
  assert.ok(sea + land > 0);
});

test('trees stand on grass, with a trunk and leaves, even across chunk edges', () => {
  const w = new World(SEED);
  let trees = 0;
  for (let x = -120; x < 120; x++) {
    for (let z = -120; z < 120; z++) {
      const h = heightAt(SEED, x, z);
      const t = treeAt(SEED, x, z, h);
      if (!t) continue;
      trees++;
      assert.equal(w.get(x, h + 1, z), LOG);
      assert.equal(w.get(x, h + t, z), LOG);
      assert.equal(w.get(x, h + t + 1, z), LEAVES);
    }
  }
  assert.ok(trees > 20, `only ${trees} trees`);
});

test('the start point is on dry land with room to stand', () => {
  for (const seed of [1, 2, 3, 99, 2026]) {
    const [x, y, z] = findSpawn(seed);
    const w = new World(seed);
    assert.ok(y > SEA, `seed ${seed} starts in the sea`);
    assert.equal(w.get(Math.floor(x), y, Math.floor(z)), AIR);
    assert.equal(w.get(Math.floor(x), y + 1, Math.floor(z)), AIR);
    assert.ok(isSolid(w.get(Math.floor(x), y - 1, Math.floor(z))));
  }
});

test('changes lie over the generated world and survive dropping the chunk', () => {
  const w = new World(SEED);
  const y = w.top(5, 5);
  w.set(5, y, 5, AIR);
  w.set(5, y + 3, 5, GLASS);
  assert.equal(w.get(5, y, 5), AIR);
  w.drop(0, 0);
  assert.equal(w.hasChunk(0, 0), false);
  assert.equal(w.get(5, y, 5), AIR);
  assert.equal(w.get(5, y + 3, 5), GLASS);
  const again = new World(SEED, Object.fromEntries(w.edits));
  assert.equal(again.get(5, y + 3, 5), GLASS);
  assert.deepEqual(w.touched(0, 7), [[0, 0], [-1, 0]]);
  assert.deepEqual(w.touched(-1, -16), [[-1, -1], [0, -1], [-1, -2]]);
});

/** A world with nothing but what the test puts in it. */
function emptyWorld(): World {
  const w = new World(SEED);
  for (let cx = -1; cx <= 1; cx++) for (let cz = -1; cz <= 1; cz++) w.chunk(cx, cz).fill(AIR);
  return w;
}

test('a lone block shows all six faces; two side by side hide the faces they share', () => {
  for (const f of FACES) {
    const [a, b, c] = f.corners;
    const e1 = [b[0] - a[0], b[1] - a[1], b[2] - a[2]];
    const e2 = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
    const cross = [e1[1]! * e2[2]! - e1[2]! * e2[1]!, e1[2]! * e2[0]! - e1[0]! * e2[2]!, e1[0]! * e2[1]! - e1[1]! * e2[0]!];
    assert.deepEqual(cross.map((v) => v + 0), [...f.n], `face ${f.n} winds the wrong way`);
  }
  const w = emptyWorld();
  w.set(4, 10, 4, STONE);
  let m = meshChunk(w, 0, 0);
  assert.equal(m.opaque.indices.length, 6 * 6);
  assert.equal(m.clear.indices.length, 0);
  w.set(5, 10, 4, STONE);
  m = meshChunk(w, 0, 0);
  assert.equal(m.opaque.indices.length, 10 * 6);
  // Glass next to stone: the stone face behind the glass still shows.
  w.set(4, 11, 4, GLASS);
  m = meshChunk(w, 0, 0);
  assert.equal(m.opaque.indices.length, 10 * 6);
  assert.equal(m.clear.indices.length, 5 * 6);
});

test('a block on the chunk edge hides its face only when the neighbour chunk has a block there', () => {
  const w = emptyWorld();
  w.set(15, 10, 3, STONE);
  assert.equal(meshChunk(w, 0, 0).opaque.indices.length, 36);
  w.set(16, 10, 3, STONE);
  assert.equal(meshChunk(w, 0, 0).opaque.indices.length, 30);
});

test('corners next to walls are darker', () => {
  const w = emptyWorld();
  w.set(4, 10, 4, STONE);
  // The first of each corner's three numbers is its shading; the other two are light.
  const shading = (c: Float32Array) => [...c].filter((_, i) => i % 3 === 0);
  const bright = Math.max(...shading(meshChunk(w, 0, 0).opaque.colors));
  w.set(5, 11, 4, STONE);
  const m = meshChunk(w, 0, 0);
  assert.ok(Math.min(...shading(m.opaque.colors)) < 0.45, 'a shaded corner');
  assert.equal(bright, 1);
});

test('aiming finds the first block and the face looked at, and stops at the reach', () => {
  const w = emptyWorld();
  w.set(3, 10, -6, STONE);
  w.set(3, 10, -4, WATER);
  const pick = (x: number, y: number, z: number) => isPickable(w.get(x, y, z));
  const hit = raycast(pick, [3.5, 10.5, 0.5], [0, 0, -1], 8)!;
  assert.deepEqual([hit.x, hit.y, hit.z], [3, 10, -6]);
  assert.deepEqual(hit.face, [0, 0, 1]);
  assert.equal(raycast(pick, [3.5, 10.5, 0.5], [0, 0, -1], 4), null);
  const down = raycast(pick, [3.5, 13.2, -5.5], [0, -1, 0.0001], 6)!;
  assert.deepEqual([down.x, down.y, down.z, ...down.face], [3, 10, -6, 0, 1, 0]);
});

const idle: MoveInput = { forward: 0, strafe: 0, jump: false, down: false, sprint: false };

function floorWorld(): World {
  const w = emptyWorld();
  for (let x = -16; x < 32; x++) for (let z = -16; z < 32; z++) w.set(x, 9, z, STONE);
  return w;
}
const solidIn = (w: World) => (x: number, y: number, z: number) => isSolid(w.get(x, y, z));
const waterIn = (w: World) => (x: number, y: number, z: number) => w.get(x, y, z) === WATER;

test('the player falls, lands on the ground and stays there', () => {
  const w = floorWorld();
  const p = newPlayer(2.5, 20, 2.5);
  for (let i = 0; i < 120; i++) step(p, idle, 1 / 60, solidIn(w), waterIn(w));
  assert.ok(Math.abs(p.y - 10) < 1e-3, `feet at ${p.y}`);
  assert.equal(p.onGround, true);
});

test('a jump clears one block but not two, and walls stop the player', () => {
  const w = floorWorld();
  const p = newPlayer(2.5, 10, 2.5);
  step(p, idle, 0.1, solidIn(w), waterIn(w));
  let top = 0;
  step(p, { ...idle, jump: true }, 1 / 60, solidIn(w), waterIn(w));
  for (let i = 0; i < 60; i++) {
    step(p, idle, 1 / 60, solidIn(w), waterIn(w));
    top = Math.max(top, p.y);
  }
  assert.ok(top - 10 > 1.15 && top - 10 < 1.4, `jumped ${top - 10}`);
  // A wall two blocks high at z = -3: walking forward (-z) stops in front of it.
  for (let y = 10; y < 12; y++) for (let x = -5; x < 10; x++) w.set(x, y, -3, STONE);
  for (let i = 0; i < 120; i++) step(p, { ...idle, forward: 1 }, 1 / 60, solidIn(w), waterIn(w));
  assert.ok(p.z >= -2 + 0.3 - 1e-3 && p.z < -1.6, `stopped at ${p.z}`);
});

test('flying ignores gravity and the view looks where yaw and pitch say', () => {
  const w = floorWorld();
  const p = newPlayer(2.5, 15, 2.5);
  p.flying = true;
  for (let i = 0; i < 60; i++) step(p, idle, 1 / 60, solidIn(w), waterIn(w));
  assert.ok(Math.abs(p.y - 15) < 1e-6);
  for (let i = 0; i < 30; i++) step(p, { ...idle, jump: true }, 1 / 60, solidIn(w), waterIn(w));
  assert.ok(p.y > 18);
  assert.deepEqual(lookDir({ yaw: 0, pitch: 0 }).map((v) => Math.round(v) + 0), [0, 0, -1]);
  assert.deepEqual(lookDir({ yaw: Math.PI / 2, pitch: 0 }).map((v) => Math.round(v) + 0), [-1, 0, 0]);
  assert.ok(EYE < 1.8);
});

test('a block cannot be placed where the player stands', () => {
  const p = newPlayer(2.5, 10, 2.5);
  assert.equal(blockOverlapsPlayer(p, 2, 10, 2), true);
  assert.equal(blockOverlapsPlayer(p, 2, 11, 2), true);
  assert.equal(blockOverlapsPlayer(p, 2, 12, 2), false);
  assert.equal(blockOverlapsPlayer(p, 3, 10, 2), false);
});

test('saved worlds: a round trip, broken parts dropped, the newer copy wins, deleted stays deleted', () => {
  const now = '2026-12-10T10:00:00Z';
  let r = upsertWorld(emptyBlocky(), newWorld('Home', 42, now, 'w1'));
  const w1 = { ...r.worlds[0]!, edits: { '1,20,2': GLASS, '-3,5,4': AIR }, player: { x: 1.5, y: 30, z: 2.5, yaw: 1, pitch: 0.2, flying: true }, at: '2026-12-10T11:00:00Z' };
  r = upsertWorld(r, w1);
  assert.deepEqual(readBlocky(JSON.parse(JSON.stringify(r))), r);
  const broken = readBlocky({ worlds: [{ ...w1, edits: { 'a,b,c': 1, '1,900,1': 1, '1,1,1': 999, '2,2,2': SAND }, hotbar: [1], slot: 40, player: { x: 'x' } }, { id: 5 }], deleted: [3] })!;
  assert.deepEqual(broken.worlds[0]!.edits, { '2,2,2': SAND });
  assert.equal(broken.worlds[0]!.hotbar.length, 9);
  assert.equal(broken.worlds[0]!.slot, 0);
  assert.equal(broken.worlds[0]!.player, undefined);
  assert.equal(broken.worlds.length, 1);

  const older = { ...w1, name: 'Old', at: '2026-12-09T00:00:00Z' };
  const m = mergeBlocky({ worlds: [older], deleted: [] }, r)!;
  assert.equal(m.worlds[0]!.name, 'Home');
  const gone = deleteWorld(r, 'w1');
  assert.deepEqual(mergeBlocky(gone, r)!.worlds, []);
  assert.deepEqual(mergeBlocky(r, gone)!.worlds, []);
  assert.equal(seedFrom('42'), 42);
  assert.equal(seedFrom('hello'), seedFrom('hello'));
  assert.equal(seedFrom('  '), undefined);
});

test('a world keeps at most the edit limit, and rides in the games record', () => {
  const edits: Record<string, number> = {};
  for (let i = 0; i < MAX_EDITS + 5; i++) edits[`${i},1,0`] = STONE;
  const big = readBlocky({ worlds: [{ ...newWorld('Big', 1, 'a', 'b'), edits }], deleted: [] })!;
  assert.equal(Object.keys(big.worlds[0]!.edits).length, MAX_EDITS);
  const arc = { ...emptyArcade(), blocky: upsertWorld(emptyBlocky(), newWorld('Home', 7, 'n', 'x')) };
  assert.equal(readArcade(JSON.parse(JSON.stringify(arc)))?.blocky?.worlds[0]?.seed, 7);
  assert.equal(mergeArcade(emptyArcade(), arc)?.blocky?.worlds.length, 1);
  assert.ok(BLOCKS.every((b, i) => b.id === i), 'block ids match their place');
});
