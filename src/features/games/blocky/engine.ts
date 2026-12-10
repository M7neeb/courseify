// The 3D side of Blocky: the scene, chunk meshes around the player, the aim outline and the frame loop.
// Loaded only when a world opens, so three.js never weighs on the rest of the app.

import * as THREE from 'three';
import { AIR, WATER, blockDef, isPickable, isSolid } from '../../../core/blocky/blocks.ts';
import { meshChunk, type MeshData } from '../../../core/blocky/mesh.ts';
import { raycast, type Hit } from '../../../core/blocky/raycast.ts';
import { EYE, blockOverlapsPlayer, lookDir, step, type MoveInput, type Player } from '../../../core/blocky/physics.ts';
import { CHUNK, HEIGHT } from '../../../core/blocky/terrain.ts';
import { chunkKey, type World } from '../../../core/blocky/world.ts';
import { drawAtlas } from './atlas.ts';

export const REACH = 6;
const SKY = new THREE.Color('#9cc3dc');
const UNDERWATER = new THREE.Color('#24506f');
/** Chunks meshed per frame while catching up, so walking into new land never stalls a frame for long. */
const MESH_PER_FRAME = 2;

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

export class Engine {
  readonly renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private opaqueMat: THREE.MeshBasicMaterial;
  private clearMat: THREE.MeshBasicMaterial;
  private texture: THREE.CanvasTexture;
  private meshes = new Map<string, ChunkMesh>();
  private dirty = new Set<string>();
  private outline: THREE.LineSegments;
  private frame = 0;
  private last = 0;
  private running = false;
  /** The block being aimed at, if any. */
  aim: Hit | null = null;
  onFrame?: () => void;

  // Survival: digging takes time while the button or finger is held.
  /** Seconds to dig a block with what is in hand; unset in building mode (digs are instant). */
  digTime?: (block: number) => number;
  /** Called when a held dig finishes, before the block is removed. */
  onBroken?: (block: number, x: number, y: number, z: number) => void;
  /** Called on landing with the height fallen, in blocks. */
  onLand?: (blocks: number) => void;
  digHeld = false;
  /** 0..1 for the block being dug. */
  digProgress = 0;
  private digKey = '';
  private peak = 0;
  private jumps = 0;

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
    this.scene.background = SKY.clone();
    this.scene.fog = new THREE.Fog(SKY.clone(), radius * CHUNK * 0.55, radius * CHUNK * 0.95);
    this.camera = new THREE.PerspectiveCamera(72, 1, 0.08, radius * CHUNK * 1.2);
    this.camera.rotation.order = 'YXZ';

    this.texture = new THREE.CanvasTexture(drawAtlas());
    this.texture.magFilter = THREE.NearestFilter;
    this.texture.minFilter = THREE.NearestFilter;
    this.texture.generateMipmaps = false;
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.opaqueMat = new THREE.MeshBasicMaterial({ map: this.texture, vertexColors: true });
    this.clearMat = new THREE.MeshBasicMaterial({ map: this.texture, vertexColors: true, transparent: true, alphaTest: 0.1, side: THREE.DoubleSide });

    const box = new THREE.EdgesGeometry(new THREE.BoxGeometry(1.004, 1.004, 1.004));
    this.outline = new THREE.LineSegments(box, new THREE.LineBasicMaterial({ color: 0x111111, transparent: true, opacity: 0.7 }));
    this.outline.visible = false;
    this.scene.add(this.outline);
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
    const fog = this.scene.fog as THREE.Fog;
    (this.scene.background as THREE.Color).copy(under ? UNDERWATER : SKY);
    fog.color.copy(under ? UNDERWATER : SKY);
    fog.near = under ? 1 : this.radius * CHUNK * 0.55;
    fog.far = under ? 14 : this.radius * CHUNK * 0.95;

    this.aim = this.findAim();
    this.outline.visible = !!this.aim;
    if (this.aim) this.outline.position.set(this.aim.x + 0.5, this.aim.y + 0.5, this.aim.z + 0.5);
    this.renderer.render(this.scene, this.camera);
  }

  private findAim(): Hit | null {
    const p = this.player;
    const pick = (x: number, y: number, z: number) => isPickable(this.world.get(x, y, z));
    return raycast(pick, [p.x, p.y + EYE, p.z], lookDir(p), REACH);
  }

  /** Meshes missing and changed chunks nearest first, and lets go of those far away. */
  private updateChunks(budget: number, radius = this.radius): void {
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
    // A changed chunk next to the player is always rebuilt at once, so a dug block never lingers.
    for (const [cx, cz, d] of want) {
      if (budget <= 0 && d > 2) break;
      this.build(cx, cz);
      budget--;
    }

    for (const [key, m] of this.meshes) {
      const [cx, cz] = key.split(',').map(Number) as [number, number];
      if (Math.max(Math.abs(cx - pcx), Math.abs(cz - pcz)) > this.radius + 1) {
        this.dispose(m);
        this.meshes.delete(key);
        this.dirty.delete(key);
      }
    }
    // The block data reaches one chunk further than the meshes (their edges need it).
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
    this.dirty.delete(key);
  }

  private dispose(m: ChunkMesh): void {
    for (const mesh of [m.opaque, m.clear]) {
      this.scene.remove(mesh);
      mesh.geometry.dispose();
    }
  }

  private changed(x: number, z: number): void {
    for (const [cx, cz] of this.world.touched(x, z)) this.dirty.add(chunkKey(cx, cz));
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
    this.world.set(hit.x, hit.y, hit.z, AIR);
    this.changed(hit.x, hit.z);
    this.updateChunks(0);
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
    this.world.set(hit.x, hit.y, hit.z, AIR);
    this.changed(hit.x, hit.z);
    this.updateChunks(0);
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
    if (isSolid(id) && blockOverlapsPlayer(this.player, x, y, z)) return 'player';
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

  destroy(): void {
    this.stop();
    for (const m of this.meshes.values()) this.dispose(m);
    this.meshes.clear();
    this.outline.geometry.dispose();
    (this.outline.material as THREE.Material).dispose();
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
  // The mesh brightness is meant as seen on screen; three.js mixes vertex colours in linear light.
  const lin = d.colors.map((c) => c ** 2.2);
  g.setAttribute('color', new THREE.BufferAttribute(lin, 3));
  g.setIndex(new THREE.BufferAttribute(d.indices, 1));
  g.computeBoundingSphere();
  return g;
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
