// Saved Blocky worlds: the seed and only the blocks the player changed, plus where they stand.
// Kept in the games record, so backups and sync carry them like every other game.

import { BLOCKS, DEFAULT_HOTBAR, PLACEABLE } from './blocks.ts';
import { HEIGHT } from './terrain.ts';
import { parseEditKey } from './world.ts';
import { SLOTS, emptySlots, type Slots } from './inventory.ts';
import { isItem, itemDef } from './items.ts';
import { MAX_AIR, MAX_HEALTH, MAX_HUNGER, fullVitals, type Vitals } from './vitals.ts';

export const MAX_WORLDS = 20;
export const MAX_EDITS = 200_000;

export type BlockyMode = 'creative' | 'survival';

export interface BlockyPlace {
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitch: number;
  flying: boolean;
}

/** Things done in a survival world that achievements look for. */
export const FEATS = ['slept', 'gloom'] as const;
export type Feat = (typeof FEATS)[number];

export interface BlockySurvival extends Vitals {
  slots: Slots;
  /** Every item id ever made here (achievements read it). */
  made: number[];
  feats: Feat[];
  /** The bed slept in last: where the player starts again after dying, while it stands. */
  bed?: [number, number, number];
}

export interface BlockyWorld {
  id: string;
  name: string;
  seed: number;
  mode: BlockyMode;
  /** Changed blocks: "x,y,z" -> block id. */
  edits: Record<string, number>;
  /** Missing until the player has been in the world. */
  player?: BlockyPlace;
  /** Building mode: the blocks at hand. */
  hotbar: number[];
  slot: number;
  /** Survival worlds only. */
  survival?: BlockySurvival;
  /** Seconds of play since the world began; the time of day comes from it. */
  time: number;
  created: string;
  at: string;
}

export interface BlockyRecord {
  worlds: BlockyWorld[];
  /** Ids of deleted worlds, so another device's copy does not bring them back. */
  deleted: string[];
}

export const emptyBlocky = (): BlockyRecord => ({ worlds: [], deleted: [] });

export function newWorld(name: string, seed: number, now: string, id: string, mode: BlockyMode = 'creative'): BlockyWorld {
  const w: BlockyWorld = { id, name, seed: seed >>> 0, mode, edits: {}, hotbar: [...DEFAULT_HOTBAR], slot: 0, time: 0, created: now, at: now };
  if (mode === 'survival') w.survival = newSurvival();
  return w;
}

export const newSurvival = (): BlockySurvival => ({ ...fullVitals(), slots: emptySlots(), made: [], feats: [] });

/** A seed from what the player typed: a number as it is, words turned into a number. */
export function seedFrom(text: string): number | undefined {
  const t = text.trim();
  if (!t) return undefined;
  if (/^-?\d+$/.test(t)) return Number(BigInt.asUintN(32, BigInt(t)));
  let h = 2166136261;
  for (const ch of t) h = Math.imul(h ^ ch.codePointAt(0)!, 16777619);
  return h >>> 0;
}

export function upsertWorld(r: BlockyRecord, w: BlockyWorld): BlockyRecord {
  const worlds = r.worlds.some((x) => x.id === w.id) ? r.worlds.map((x) => (x.id === w.id ? w : x)) : [...r.worlds, w];
  return { ...r, worlds };
}

export function deleteWorld(r: BlockyRecord, id: string): BlockyRecord {
  return { worlds: r.worlds.filter((w) => w.id !== id), deleted: r.deleted.includes(id) ? r.deleted : [...r.deleted, id] };
}

/** Two devices: per world the newer save wins; a world deleted on either side stays deleted. */
export function mergeBlocky(a: BlockyRecord | undefined, b: BlockyRecord | undefined): BlockyRecord | undefined {
  if (!a || !b) return a ?? b;
  const deleted = [...new Set([...a.deleted, ...b.deleted])];
  const byId = new Map<string, BlockyWorld>();
  for (const w of [...a.worlds, ...b.worlds]) {
    if (deleted.includes(w.id)) continue;
    const old = byId.get(w.id);
    if (!old || w.at > old.at) byId.set(w.id, w);
  }
  return { worlds: [...byId.values()].sort((x, y) => x.created.localeCompare(y.created)), deleted };
}

const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const finite = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isBlock = (v: unknown): v is number => Number.isInteger(v) && (v as number) >= 0 && (v as number) < BLOCKS.length;

function readWorld(raw: unknown): BlockyWorld | undefined {
  if (!isObj(raw) || typeof raw.id !== 'string' || !raw.id || typeof raw.name !== 'string' || !finite(raw.seed)) return undefined;
  if (typeof raw.created !== 'string' || typeof raw.at !== 'string') return undefined;
  const edits: Record<string, number> = {};
  let n = 0;
  if (isObj(raw.edits)) {
    for (const [k, v] of Object.entries(raw.edits)) {
      const p = parseEditKey(k);
      if (!p || p[1] < 0 || p[1] >= HEIGHT || !isBlock(v)) continue;
      if (++n > MAX_EDITS) break;
      edits[k] = v;
    }
  }
  const hotbar = Array.isArray(raw.hotbar) && raw.hotbar.length === 9 && raw.hotbar.every((v) => PLACEABLE.includes(v as number)) ? (raw.hotbar as number[]) : [...DEFAULT_HOTBAR];
  const slot = Number.isInteger(raw.slot) && (raw.slot as number) >= 0 && (raw.slot as number) < 9 ? (raw.slot as number) : 0;
  const out: BlockyWorld = {
    id: raw.id,
    name: raw.name.slice(0, 40) || 'World',
    seed: raw.seed >>> 0,
    mode: raw.mode === 'survival' ? 'survival' : 'creative',
    edits,
    hotbar,
    slot,
    // Worlds from before days and nights start in the morning.
    time: finite(raw.time) && raw.time >= 0 ? raw.time : 0,
    created: raw.created,
    at: raw.at
  };
  if (out.mode === 'survival') out.survival = readSurvival(raw.survival);
  const p = raw.player;
  if (isObj(p) && finite(p.x) && finite(p.y) && finite(p.z) && finite(p.yaw) && finite(p.pitch) && p.y > -10 && p.y < HEIGHT + 50) {
    out.player = { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: Math.max(-1.55, Math.min(1.55, p.pitch)), flying: p.flying === true };
  }
  return out;
}

const clamp = (v: unknown, max: number, fallback: number) => (finite(v) ? Math.max(0, Math.min(max, v)) : fallback);

function readSurvival(raw: unknown): BlockySurvival {
  const r = isObj(raw) ? raw : {};
  const slots = emptySlots();
  if (Array.isArray(r.slots)) {
    for (let i = 0; i < Math.min(SLOTS, r.slots.length); i++) {
      const s = r.slots[i];
      if (!isObj(s) || !isItem(s.id) || !Number.isInteger(s.n)) continue;
      const def = itemDef(s.id)!;
      const n = Math.min(def.stack, s.n as number);
      if (n < 1) continue;
      if (def.tool) {
        const wear = Number.isInteger(s.wear) ? Math.min(def.tool.wear, s.wear as number) : def.tool.wear;
        if (wear > 0) slots[i] = { id: s.id, n: 1, wear };
      } else slots[i] = { id: s.id, n };
    }
  }
  // A saved world with no health at all would open dead; it opens at full health instead.
  const health = clamp(r.health, MAX_HEALTH, MAX_HEALTH);
  return {
    health: health > 0 ? health : MAX_HEALTH,
    hunger: clamp(r.hunger, MAX_HUNGER, MAX_HUNGER),
    air: clamp(r.air, MAX_AIR, MAX_AIR),
    slots,
    made: Array.isArray(r.made) ? [...new Set(r.made.filter(isItem))] : [],
    feats: Array.isArray(r.feats) ? [...new Set(r.feats.filter((f): f is Feat => FEATS.includes(f as Feat)))] : [],
    ...(Array.isArray(r.bed) && r.bed.length === 3 && r.bed.every(Number.isInteger) && r.bed[1] >= 0 && r.bed[1] < HEIGHT ? { bed: r.bed as [number, number, number] } : {})
  };
}

export function readBlocky(raw: unknown): BlockyRecord | undefined {
  if (!isObj(raw)) return undefined;
  const deleted = Array.isArray(raw.deleted) ? raw.deleted.filter((d): d is string => typeof d === 'string') : [];
  const worlds: BlockyWorld[] = [];
  if (Array.isArray(raw.worlds)) {
    for (const w of raw.worlds) {
      const world = readWorld(w);
      if (world && !deleted.includes(world.id) && !worlds.some((x) => x.id === world.id) && worlds.length < MAX_WORLDS) worlds.push(world);
    }
  }
  return { worlds, deleted };
}
