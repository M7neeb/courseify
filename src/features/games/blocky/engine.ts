// The 3D side of Blocky: the scene, chunk meshes around the player, the sky through the day, creatures,
// the aim outline and the frame loop. Loaded only when a world opens, so three.js never weighs on the rest
// of the app.

import * as THREE from 'three';
import { AIR, WATER, blockDef, isPickable, isSolid } from '../../../core/blocky/blocks.ts';
import { meshChunk, type MeshData } from '../../../core/blocky/mesh.ts';
import { MARGIN, lightIndex, type ChunkLight } from '../../../core/blocky/light.ts';
import { raycast, type Hit } from '../../../core/blocky/raycast.ts';
import { EYE, blockOverlapsPlayer, lookDir, step, type MoveInput, type Player } from '../../../core/blocky/physics.ts';
import { CHUNK, HEIGHT } from '../../../core/blocky/terrain.ts';
import { chunkKey, type World } from '../../../core/blocky/world.ts';
import { DAY, brightness, daylight, skyStrength, timeOfDay } from '../../../core/blocky/daylight.ts';
import { KINDS, newCreature, spawnSpot, strike, update, type Creature, type Kind } from '../../../core/blocky/creatures.ts';
import { drawAtlas } from './atlas.ts';

export const REACH = 6;
/** Creatures are hit from closer than blocks are dug. */
const HIT_REACH = 3.5;
const SKY_DAY = new THREE.Color('#9cc3dc');
const SKY_NIGHT = new THREE.Color('#0c1320');
const SKY_DUSK = new THREE.Color('#d8906a');
const UNDERWATER = new THREE.Color('#24506f');
/** Chunks meshed per frame while catching up, so walking into new land never stalls a frame for long. */
const MESH_PER_FRAME = 2;
const MAX_MOSSBACKS = 6;
const MAX_GLOOMS = 5;
/** Creatures further than this are let go. */
const KEEP = 64;

export interface Controls {
  move(): MoveInput;
  /** Look change since the last frame, in radians. */
  look(): { yaw: number; pitch: number };
}

export type EditResult = 'ok' | 'none' | 'fixed' | 'player' | 'full';

interface ChunkMesh {
  opaque: THREE.Mesh;
  clear: THREE.Mesh;
}

interface Model {
  group: THREE.Group;
  /** `glow` parts (a gloom's eyes) keep their colour in the dark. */
  parts: { mat: THREE.MeshBasicMaterial; base: THREE.Color; glow: boolean }[];
  legs: THREE.Object3D[];
  walk: number;
}

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private opaqueMat: THREE.MeshBasicMaterial;
  private clearMat: THREE.MeshBasicMaterial;
  private texture: THREE.CanvasTexture;
  private meshes = new Map<string, ChunkMesh>();
  private lights = new Map<string, ChunkLight>();
  /** Chunks whose light changed: rebuilt as the frame budget allows. */
  private dirty = new Set<string>();
  /** Chunks with a changed block: rebuilt at once. */
  private urgent = new Set<string>();
  private outline: THREE.LineSegments;
  private sun: THREE.Mesh;
  private moon: THREE.Mesh;
  private shared = { uSky: { value: 1 }, uDay: { value: 1 } };
  private frame = 0;
  private last = 0;
  private running = false;
  /** The block being aimed at, if any. */
  aim: Hit | null = null;
  onFrame?: () => void;
  /** Seconds since the world began. */
  time = 0;

  // Survival: digging takes time while the button is held.
  /** Seconds to dig a block with what is in hand; unset in building mode (digs are instant). */
  digTime?: (block: number) => number;
  /** Called when a block is dug (held dig, or a block that fell with the one under it), before it goes. */
  onBroken?: (block: number, x: number, y: number, z: number) => void;
  /** Called on landing with the height fallen, in blocks. */
  onLand?: (blocks: number) => void;
  digHeld = false;
  /** 0..1 for the block being dug. */
  digProgress = 0;
  private digKey = '';
  private peak = 0;
  private jumps = 0;

  // Creatures.
  creatures: Creature[] = [];
  private models = new Map<number, Model>();
  private nextId = 1;
  private spawnClock = 0;
  /** Glooms come out (survival only). */
  glooms = false;
  /** A gloom touched the player. */
  onBite?: () => void;
  /** A creature was beaten. */
  onDefeat?: (kind: Kind) => void;

  constructor(
    canvas: HTMLCanvasElement,
    readonly world: World,
    readonly player: Player,
    private controls: Controls,
    readonly radius: number,
    readonly canEdit: (key: string) => boolean
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, radius > 4 ? 2 : 1.5));
    this.scene.background = SKY_DAY.clone();
    this.scene.fog = new THREE.Fog(SKY_DAY.clone(), radius * CHUNK * 0.55, radius * CHUNK * 0.95);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.08, radius * CHUNK * 1.2);
    this.camera.rotation.order = 'YXZ';

    this.texture = new THREE.CanvasTexture(drawAtlas());
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.opaqueMat = this.lit(new THREE.MeshBasicMaterial({ map: this.texture, vertexColors: true }));
    this.clearMat = this.lit(new THREE.MeshBasicMaterial({ map: this.texture, vertexColors: true, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide }));

    const box = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.outline = new THREE.LineSegments(box, new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.7 }));
    this.outline.visible = false;
    this.scene.add(this.outline);

    const disc = (size: number, color: string) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), new THREE.MeshBasicMaterial({ color, fog: false, depthWrite: false }));
      m.renderOrder = -1;
      this.scene.add(m);
      return m;
    };
    this.sun = disc(16, '#fff3c4');
    this.moon = disc(10, '#dfe6f0');
  }

  /**
   * The vertex colours carry corner shading, sky light and torch light; this turns them into brightness with
   * the time of day, the same way core/blocky/daylight.ts brightness() does for creatures.
   */
  private lit(mat: THREE.MeshBasicMaterial): THREE.MeshBasicMaterial {
    mat.onBeforeCompile = (shader) => {
      shader.uniforms.uSky = this.shared.uSky;
      shader.uniforms.uDay = this.shared.uDay;
      shader.fragmentShader =
        'uniform float uSky;\nuniform float uDay;\n' +
        shader.fragmentShader.replace(
          '#include <color_fragment>',
          `float skyL = vColor.g * 15.0 * uSky;
          float torchL = vColor.b * 15.0;
          float b = max(0.03, pow(0.85, 15.0 - max(skyL, torchL)));
          vec3 tint = torchL > skyL ? vec3(1.0, 0.88, 0.7) : mix(vec3(0.7, 0.8, 1.0), vec3(1.0), uDay);
          diffuseColor.rgb *= pow(vec3(vColor.r * b), vec3(2.2)) * tint;`
        );
    };
    return mat;
  }

  resize(width: number, height: number): void {
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    const loop = (now: number) => {
      if (!this.running) return;
      this.frame = requestAnimationFrame(loop);
      this.tick(Math.min((now - this.last) / 1000, 0.1));
      this.last = now;
    };
    this.frame = requestAnimationFrame(loop);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.frame);
  }

  /** Builds the chunks right around the player before the first frame, so the world never opens empty. */
  warmUp(): void {
    this.updateChunks(Infinity, 1);
    this.render();
  }

  private tick(dt: number): void {
    this.time += dt;
    const look = this.controls.look();
    const p = this.player;
    p.yaw = (p.yaw + look.yaw) % (Math.PI * 2);
    p.pitch = Math.max(-1.55, Math.min(1.55, p.pitch + look.pitch));
    const solid = (x: number, y: number, z: number) => isSolid(this.world.get(x, y, z));
    const water = (x: number, y: number, z: number) => this.world.get(x, y, z) === WATER;
    const wasGround = p.onGround;
    step(p, this.controls.move(), dt, solid, water);
    if (wasGround && !p.onGround && p.vy > 0) this.jumps++;
    // Falls are measured from the highest point since leaving the ground; water and flying break a fall.
    if (p.onGround || p.inWater || p.flying) {
      if (!wasGround && p.onGround && !p.inWater && !p.flying) this.onLand?.(this.peak - p.y);
      this.peak = p.y;
    } else this.peak = Math.max(this.peak, p.y);
    // Fell out of the world (a hole dug through to the bottom is not possible, but a bug must not trap anyone).
    if (p.y < -20) p.y = HEIGHT + 2;
    this.updateChunks(MESH_PER_FRAME);
    this.live(dt, solid, water);
    this.render();
    this.holdDig(dt);
    this.onFrame?.();
  }

  render(): void {
    const p = this.player;
    this.camera.position.set(p.x, p.y + EYE, p.z);
    this.camera.rotation.set(p.pitch, p.yaw, 0);
    const eye = this.world.get(Math.floor(p.x), Math.floor(p.y + EYE), Math.floor(p.z));
    const under = eye === WATER;
    const day = daylight(this.time);
    this.shared.uSky.value = skyStrength(this.time);
    this.shared.uDay.value = day;
    const sky = SKY_NIGHT.clone().lerp(SKY_DAY, day).lerp(SKY_DUSK, 0.45 * 4 * day * (1 - day));
    const fog = this.scene.fog as THREE.Fog;
    (this.scene.background as THREE.Color).copy(under ? UNDERWATER : sky);
    fog.color.copy(under ? UNDERWATER : sky);
    fog.near = under ? 1 : this.radius * CHUNK * 0.55;
    fog.far = under ? 14 : this.radius * CHUNK * 0.95;
    this.placeSky();
    for (const c of this.creatures) this.pose(c);

    this.aim = this.findAim();
    this.outline.visible = !!this.aim;
    if (this.aim) this.outline.position.set(this.aim.x + 0.5, this.aim.y + 0.5, this.aim.z + 0.5);
    this.renderer.render(this.scene, this.camera);
  }

  /** Sun and moon on a circle around the player: up from dawn to dusk, the moon the other way round. */
  private placeSky(): void {
    const t = timeOfDay(this.time);
    // The sun is up from the middle of dawn (1150 s) to the middle of dusk (590 s); the moon the rest.
    const sunUp = ((t - 1150 + DAY) % DAY) / 640;
    const moonUp = (t - 590) / 560;
    const at = (m: THREE.Mesh, k: number) => {
      m.visible = k >= -0.05 && k <= 1.05;
      if (!m.visible) return;
      const a = k * Math.PI;
      const r = this.radius * CHUNK * 0.9;
      m.position.set(this.camera.position.x + Math.cos(a) * r, this.camera.position.y + Math.sin(a) * r, this.camera.position.z + r * 0.25);
      m.lookAt(this.camera.position);
    };
    at(this.sun, sunUp);
    at(this.moon, moonUp);
  }

  private findAim(): Hit | null {
    const p = this.player;
    const pick = (x: number, y: number, z: number) => isPickable(this.world.get(x, y, z));
    return raycast(pick, [p.x, p.y + EYE, p.z], lookDir(p), REACH);
  }

  /** Light at a block, once its chunk has been lit; null before. */
  lightAt(x: number, y: number, z: number): { sky: number; torch: number } | null {
    if (y >= HEIGHT) return { sky: 15, torch: 0 };
    if (y < 0) return { sky: 0, torch: 0 };
    const cx = Math.floor(x / CHUNK);
    const cz = Math.floor(z / CHUNK);
    const l = this.lights.get(chunkKey(cx, cz));
    if (!l) return null;
    const i = lightIndex(x - cx * CHUNK, y, z - cz * CHUNK);
    return { sky: l.sky[i]!, torch: l.torch[i]! };
  }

  /** Meshes missing and changed chunks nearest first, and lets go of those far away. */
  private updateChunks(budget: number, radius = this.radius): void {
    // A chunk with a changed block is always rebuilt at once, so a dug block never lingers.
    for (const key of this.urgent) {
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      if (this.meshes.has(key)) this.build(cx, cz);
    }
    this.urgent.clear();

    const pcx = Math.floor(this.player.x / CHUNK);
    const pcz = Math.floor(this.player.z / CHUNK);
    const want: [number, number, number][] = [];
    for (let dz = -radius; dz <= radius; dz++) {
      for (let dx = -radius; dx <= radius; dx++) {
        const d = dx * dx + dz * dz;
        if (d > (radius + 0.5) ** 2) continue;
        const key = chunkKey(pcx + dx, pcz + dz);
        if (!this.meshes.has(key) || this.dirty.has(key)) want.push([pcx + dx, pcz + dz, d]);
      }
    }
    want.sort((a, b) => a[2] - b[2]);
    for (const [cx, cz, d] of want) {
      // Land missing right next to the player is built even over budget; a light change can wait a frame.
      if (budget <= 0 && (d > 2 || this.meshes.has(chunkKey(cx, cz)))) continue;
      this.build(cx, cz);
      budget--;
    }

    for (const [key, m] of this.meshes) {
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      if (Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) > this.radius + 1) {
        this.dispose(m);
        this.meshes.delete(key);
        this.lights.delete(key);
        this.dirty.delete(key);
      }
    }
    // The block data reaches one chunk further than the meshes (their edges and light need it).
    if (this.world.chunkCount > (2 * this.radius + 5) ** 2) {
      for (let x = pcx - 40; x <= pcx + 40; x++) {
        for (let z = pcz - 40; z <= pcz + 40; z++) {
          if (Math.max(Math.abs(x - pcx), Math.abs(z - pcz)) > this.radius + 2 && this.world.hasChunk(x, z)) this.world.drop(x, z);
        }
      }
    }
  }

  private build(cx: number, cz: number): void {
    const key = chunkKey(cx, cz);
    const data = meshChunk(this.world, cx, cz);
    const old = this.meshes.get(key);
    if (old) this.dispose(old);
    const opaque = new THREE.Mesh(geometry(data.opaque), this.opaqueMat);
    const clear = new THREE.Mesh(geometry(data.clear), this.clearMat);
    for (const m of [opaque, clear]) {
      m.position.set(cx * CHUNK, 0, cz * CHUNK);
      m.matrixAutoUpdate = false;
      m.updateMatrix();
      this.scene.add(m);
    }
    clear.renderOrder = 1;
    this.meshes.set(key, { opaque, clear });
    this.lights.set(key, data.light);
    this.dirty.delete(key);
  }

  private dispose(m: ChunkMesh): void {
    for (const mesh of [m.opaque, m.clear]) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
  }

  /** A block changed: its chunk (and a neighbour it touches) now, and later every chunk its light reaches. */
  private changed(x: number, z: number): void {
    for (const [cx, cz] of this.world.touched(x, z)) this.urgent.add(chunkKey(cx, cz));
    for (let cx = Math.floor((x - MARGIN) / CHUNK); cx <= Math.floor((x + MARGIN) / CHUNK); cx++) {
      for (let cz = Math.floor((z - MARGIN) / CHUNK); cz <= Math.floor((z + MARGIN) / CHUNK); cz++) {
        const key = chunkKey(cx, cz);
        if (this.meshes.has(key) && !this.urgent.has(key)) this.dirty.add(key);
      }
    }
  }

  /** Removes a block, and with it anything resting on top (a torch, a bed). */
  private remove(x: number, y: number, z: number): void {
    this.world.set(x, y, z, AIR);
    this.changed(x, z);
    const above = this.world.get(x, y + 1, z);
    if (blockDef(above).rests) {
      this.onBroken?.(above, x, y + 1, z);
      this.world.set(x, y + 1, z, AIR);
    }
    this.updateChunks(0);
  }

  private holdDig(dt: number): void {
    const hit = this.aim;
    if (!this.digTime || !this.digHeld || !hit) {
      this.digProgress = 0;
      this.digKey = '';
      return;
    }
    const key = `${hit.x},${hit.y},${hit.z}`;
    if (key !== this.digKey) {
      this.digKey = key;
      this.digProgress = 0;
    }
    const block = this.world.get(hit.x, hit.y, hit.z);
    const seconds = this.digTime(block);
    if (!Number.isFinite(seconds)) return;
    this.digProgress = seconds <= 0 ? 1 : this.digProgress + dt / seconds;
    if (this.digProgress < 1) return;
    if (!this.canEdit(key)) {
      this.digProgress = 0;
      this.onFull?.();
      return;
    }
    this.onBroken?.(block, hit.x, hit.y, hit.z);
    this.remove(hit.x, hit.y, hit.z);
    this.digProgress = 0;
    this.digKey = '';
  }

  /** Survival: told when the change limit stops a dig. */
  onFull?: () => void;

  /** The player's eyes are under water. */
  headInWater(): boolean {
    const p = this.player;
    return this.world.get(Math.floor(p.x), Math.floor(p.y + EYE), Math.floor(p.z)) === WATER;
  }

  /** Jumps since the last call. */
  takeJumps(): number {
    const n = this.jumps;
    this.jumps = 0;
    return n;
  }

  /** Puts the player somewhere new without counting it as a fall. */
  teleport(x: number, y: number, z: number): void {
    Object.assign(this.player, { x, y, z, vx: 0, vy: 0, vz: 0 });
    this.peak = y;
  }

  /** Digs the block in the aim. */
  dig(): EditResult {
    const hit = this.findAim();
    if (!hit) return 'none';
    if (blockDef(this.world.get(hit.x, hit.y, hit.z)).fixed) return 'fixed';
    if (!this.canEdit(`${hit.x},${hit.y},${hit.z}`)) return 'full';
    this.remove(hit.x, hit.y, hit.z);
    return 'ok';
  }

  /** Places a block against the face in the aim. */
  place(id: number): EditResult {
    const hit = this.findAim();
    if (!hit) return 'none';
    const x = hit.x + hit.face[0];
    const y = hit.y + hit.face[1];
    const z = hit.z + hit.face[2];
    if (y < 0 || y >= HEIGHT) return 'none';
    const here = this.world.get(x, y, z);
    if (here !== AIR && here !== WATER) return 'none';
    if (blockDef(id).rests && (here === WATER || !isSolid(this.world.get(x, y - 1, z)))) return 'none';
    if (isSolid(id) && blockOverlapsPlayer(this.player, x, y, z)) return 'player';
    if (this.creatures.some((c) => isSolid(id) && x + 1 > c.x - KINDS[c.kind].body.half && x < c.x + KINDS[c.kind].body.half && y + 1 > c.y && y < c.y + KINDS[c.kind].body.height && z + 1 > c.z - KINDS[c.kind].body.half && z < c.z + KINDS[c.kind].body.half)) return 'player';
    if (!this.canEdit(`${x},${y},${z}`)) return 'full';
    this.world.set(x, y, z, id);
    this.changed(x, z);
    this.updateChunks(0);
    return 'ok';
  }

  /** The block in the aim, for "take this block". */
  aimedBlock(): number | null {
    const hit = this.findAim();
    return hit ? this.world.get(hit.x, hit.y, hit.z) : null;
  }

  // ---------- creatures ----------

  /** The creature in the aim, nearer than any block in the way, or null. */
  private aimedCreature(): Creature | null {
    const p = this.player;
    const o = [p.x, p.y + EYE, p.z];
    const d = lookDir(p);
    const block = this.findAim();
    let best = block ? Math.hypot(block.x + 0.5 - o[0]!, block.y + 0.5 - o[1]!, block.z + 0.5 - o[2]!) : Infinity;
    let hit: Creature | null = null;
    for (const c of this.creatures) {
      const b = KINDS[c.kind].body;
      const t = rayBox(o, d, [c.x - b.half, c.y, c.z - b.half], [c.x + b.half, c.y + b.height, c.z + b.half]);
      if (t !== null && t <= HIT_REACH && t < best) {
        best = t;
        hit = c;
      }
    }
    return hit;
  }

  /** Hits the creature in the aim. Returns false when there is none. */
  attack(damage: number): boolean {
    const c = this.aimedCreature();
    if (!c) return false;
    if (strike(c, damage, this.player.x, this.player.z)) {
      this.creatures = this.creatures.filter((x) => x !== c);
      this.unmodel(c);
      this.onDefeat?.(c.kind);
    }
    return true;
  }

  /** Glooms within `r` blocks (no sleeping with one close). */
  gloomsNear(r: number): number {
    const p = this.player;
    return this.creatures.filter((c) => c.kind === 'gloom' && Math.hypot(c.x - p.x, c.y - p.y, c.z - p.z) < r).length;
  }

  /** Sends every gloom away (a night slept through). */
  clearGlooms(): void {
    for (const c of this.creatures.filter((x) => x.kind === 'gloom')) this.unmodel(c);
    this.creatures = this.creatures.filter((x) => x.kind !== 'gloom');
  }

  count(kind: Kind): number {
    return this.creatures.filter((c) => c.kind === kind).length;
  }

  private live(dt: number, solid: (x: number, y: number, z: number) => boolean, water: (x: number, y: number, z: number) => boolean): void {
    const p = this.player;
    const day = daylight(this.time);
    const sunlit = (x: number, y: number, z: number) => day > 0.5 && (this.lightAt(x, y, z)?.sky ?? 0) >= 12;
    const near = { solid, water, sunlit, rand: Math.random };
    for (const c of [...this.creatures]) {
      // A creature in land not loaded any more waits there; one too far away is let go.
      const far = Math.hypot(c.x - p.x, c.z - p.z) > KEEP;
      if (far || !this.lights.has(chunkKey(Math.floor(c.x / CHUNK), Math.floor(c.z / CHUNK)))) {
        if (far) this.drop(c);
        continue;
      }
      const target = c.kind === 'gloom' && this.glooms ? p : c.kind === 'mossback' ? p : null;
      const r = update(c, dt, { ...near, target });
      if (r === 'gone') this.drop(c);
      else if (r === 'bite') {
        const dx = p.x - c.x;
        const dz = p.z - c.z;
        const d = Math.hypot(dx, dz) || 1;
        p.vx = (dx / d) * 7;
        p.vz = (dz / d) * 7;
        p.vy = Math.max(p.vy, 5);
        p.onGround = false;
        this.onBite?.();
      }
      if (c.y < -20) this.drop(c);
    }

    this.spawnClock -= dt;
    if (this.spawnClock > 0) return;
    this.spawnClock = 1;
    const get = (x: number, y: number, z: number) => this.world.get(x, y, z);
    const light = (x: number, y: number, z: number) => this.lightAt(x, y, z);
    for (const kind of ['mossback', 'gloom'] as const) {
      if (kind === 'gloom' && !this.glooms) continue;
      if (this.count(kind) >= (kind === 'gloom' ? MAX_GLOOMS : MAX_MOSSBACKS)) continue;
      // Mossbacks are slower to come back than glooms are to gather.
      if (kind === 'mossback' && Math.random() < 0.6) continue;
      for (let i = 0; i < 4; i++) {
        const at = spawnSpot(kind, get, light, day, p, Math.random);
        if (!at) continue;
        this.creatures.push(newCreature(this.nextId++, kind, at[0], at[1], at[2], Math.random() * Math.PI * 2));
        break;
      }
    }
  }

  private drop(c: Creature): void {
    this.creatures = this.creatures.filter((x) => x !== c);
    this.unmodel(c);
  }

  private unmodel(c: Creature): void {
    const m = this.models.get(c.id);
    if (!m) return;
    this.scene.remove(m.group);
    m.group.traverse((o) => {
      if (o instanceof THREE.Mesh) o.geometry.dispose();
    });
    for (const part of m.parts) part.mat.dispose();
    this.models.delete(c.id);
  }

  /** Places a creature's model: position, turn, walking legs, light, the red flash and fading out. */
  private pose(c: Creature): void {
    let m = this.models.get(c.id);
    if (!m) {
      m = c.kind === 'mossback' ? mossback() : gloom();
      this.models.set(c.id, m);
      this.scene.add(m.group);
    }
    m.group.position.set(c.x, c.y, c.z);
    m.group.rotation.y = c.yaw;
    const moving = Math.hypot(c.vx, c.vz) > 0.2;
    m.walk += moving ? 0.25 : 0;
    m.legs.forEach((leg, i) => (leg.rotation.x = moving ? Math.sin(m.walk + (i % 2 ? Math.PI : 0)) * 0.5 : 0));
    if (c.kind === 'gloom') m.group.scale.set(1, c.onGround ? 0.86 : 1.08, 1);
    const l = this.lightAt(Math.floor(c.x), Math.floor(c.y + 0.5), Math.floor(c.z)) ?? { sky: 15, torch: 0 };
    const k = brightness(l.sky, l.torch, skyStrength(this.time)) ** 2.2;
    for (const part of m.parts) {
      part.mat.color.copy(part.base).multiplyScalar(part.glow ? Math.max(k, 0.8) : k);
      if (c.hurt > 0) part.mat.color.lerp(new THREE.Color(0.8, 0.05, 0.03), 0.55);
      part.mat.opacity = 1 - c.fade;
    }
  }

  destroy(): void {
    this.stop();
    for (const m of this.meshes.values()) this.dispose(m);
    this.meshes.clear();
    for (const c of this.creatures) this.unmodel(c);
    this.creatures = [];
    this.outline.geometry.dispose();
    (this.outline.material as THREE.Material).dispose();
    for (const m of [this.sun, this.moon]) {
      m.geometry.dispose();
      (m.material as THREE.Material).dispose();
    }
    this.opaqueMat.dispose();
    this.clearMat.dispose();
    this.texture.dispose();
    this.renderer.dispose();
  }
}

function geometry(d: MeshData): THREE.BufferGeometry {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(d.positions, 3));
  g.setAttribute('uv', new THREE.BufferAttribute(d.uvs, 2));
  // Shading and light levels, read by the shader in Engine.lit (not colours, so no colour-space change).
  g.setAttribute('color', new THREE.BufferAttribute(d.colors, 3));
  g.setIndex(new THREE.BufferAttribute(d.indices, 1));
  g.computeBoundingSphere();
  return g;
}

/** Distance along a ray (unit direction) to a box, or null when it misses. */
function rayBox(o: number[], d: number[], min: number[], max: number[]): number | null {
  let near = 0;
  let far = Infinity;
  for (let a = 0; a < 3; a++) {
    if (Math.abs(d[a]!) < 1e-9) {
      if (o[a]! < min[a]! || o[a]! > max[a]!) return null;
      continue;
    }
    let t0 = (min[a]! - o[a]!) / d[a]!;
    let t1 = (max[a]! - o[a]!) / d[a]!;
    if (t0 > t1) [t0, t1] = [t1, t0];
    near = Math.max(near, t0);
    far = Math.min(far, t1);
    if (near > far) return null;
  }
  return near;
}

// ---------- creature models: boxes, own colours ----------

/** Shading per side, as the land has it (mesh.ts FACES), so a creature reads as a solid in any light. */
const SIDE_SHADE = { x: 0.8, top: 1, bottom: 0.55, z: 0.68 };

function part(model: Model, parent: THREE.Object3D, size: [number, number, number], at: [number, number, number], color: string, opts: { fades?: boolean; glow?: boolean } = {}): THREE.Mesh {
  const base = new THREE.Color(color);
  const geo = new THREE.BoxGeometry(...size);
  const normals = geo.getAttribute('normal');
  const shades = new Float32Array(normals.count * 3);
  for (let i = 0; i < normals.count; i++) {
    const ny = normals.getY(i);
    const k = ny > 0.5 ? SIDE_SHADE.top : ny < -0.5 ? SIDE_SHADE.bottom : Math.abs(normals.getX(i)) > 0.5 ? SIDE_SHADE.x : SIDE_SHADE.z;
    // Glowing parts are not shaded; the rest is, in linear light like the vertex colours of the land.
    shades.fill(opts.glow ? 1 : k ** 2.2, i * 3, i * 3 + 3);
  }
  geo.setAttribute('color', new THREE.BufferAttribute(shades, 3));
  const mat = new THREE.MeshBasicMaterial({ color: base.clone(), vertexColors: true, transparent: !!opts.fades });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.position.set(...at);
  parent.add(mesh);
  model.parts.push({ mat, base, glow: !!opts.glow });
  return mesh;
}

/** A squat, broad animal; its back is a thick mat of moss. Faces -z. */
function mossback(): Model {
  const m: Model = { group: new THREE.Group(), parts: [], legs: [], walk: 0 };
  const g = m.group;
  for (const [x, z] of [[-0.27, -0.33], [0.27, -0.33], [-0.27, 0.33], [0.27, 0.33]] as const) {
    // Legs swing from the hip, so each hangs from a pivot.
    const hip = new THREE.Object3D();
    hip.position.set(x, 0.3, z);
    g.add(hip);
    part(m, hip, [0.2, 0.3, 0.2], [0, -0.15, 0], '#5d4a39');
    m.legs.push(hip);
  }
  part(m, g, [0.78, 0.42, 0.98], [0, 0.5, 0], '#8a6f55');
  part(m, g, [0.86, 0.16, 0.9], [0, 0.78, 0.04], '#5e8a37');
  part(m, g, [0.3, 0.1, 0.34], [-0.16, 0.9, 0.12], '#78a646');
  part(m, g, [0.26, 0.09, 0.3], [0.18, 0.89, -0.14], '#6e9b40');
  part(m, g, [0.46, 0.38, 0.34], [0, 0.56, -0.62], '#7d634b');
  part(m, g, [0.26, 0.16, 0.12], [0, 0.48, -0.84], '#b48d6c');
  part(m, g, [0.07, 0.07, 0.02], [-0.13, 0.65, -0.8], '#17130f');
  part(m, g, [0.07, 0.07, 0.02], [0.13, 0.65, -0.8], '#17130f');
  return m;
}

/** A dark cube with two pale eyes; it squashes as it lands. Faces -z. */
function gloom(): Model {
  const m: Model = { group: new THREE.Group(), parts: [], legs: [], walk: 0 };
  const g = m.group;
  part(m, g, [0.8, 0.8, 0.8], [0, 0.4, 0], '#2a2f39', { fades: true });
  part(m, g, [0.64, 0.06, 0.64], [0, 0.83, 0], '#363c48', { fades: true });
  part(m, g, [0.16, 0.11, 0.02], [-0.17, 0.52, -0.41], '#e3ecbd', { fades: true, glow: true });
  part(m, g, [0.16, 0.11, 0.02], [0.17, 0.52, -0.41], '#e3ecbd', { fades: true, glow: true });
  part(m, g, [0.3, 0.04, 0.02], [0, 0.3, -0.41], '#111318', { fades: true });
  return m;
}

/** False on devices without WebGL, so the game can say so instead of failing. */
export function canRender(): boolean {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch {
    return false;
  }
}
