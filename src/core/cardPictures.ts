// Pictures on the learner's own cards. A card can have one on each side, or ask for a spot of a
// picture that is covered: one picture with six labels makes six cards.

import { isPhotoId, newPhotoId } from './photos.ts';
import type { Cover, Covers, OwnCard } from './types.ts';

export type Side = 'front' | 'back';
export type CardFace = Pick<OwnCard, 'front' | 'back' | 'picture' | 'backPicture' | 'covers' | 'oneWay'>;

export const MAX_COVERS = 40;
/** Smaller than this and it was a tap, not a box. */
export const MIN_COVER = 1.5;

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const tenth = (n: number) => Math.round(n * 10) / 10;

/** A box as it may be kept: on the picture, and not too small to see. */
export function tidyCover(c: Cover): Cover {
  const w = tenth(Math.min(100, Math.max(MIN_COVER, c.w)));
  const h = tenth(Math.min(100, Math.max(MIN_COVER, c.h)));
  return { x: tenth(Math.min(100 - w, Math.max(0, c.x))), y: tenth(Math.min(100 - h, Math.max(0, c.y))), w, h };
}

function readCovers(raw: unknown): Covers | null {
  if (!isObject(raw) || !Array.isArray(raw.areas) || !Number.isInteger(raw.at)) return null;
  const ok = raw.areas.every((a) => isObject(a) && [a.x, a.y, a.w, a.h].every((n) => typeof n === 'number' && Number.isFinite(n)));
  const at = raw.at as number;
  if (!ok || raw.areas.length > MAX_COVERS || at < 0 || at >= raw.areas.length) return null;
  return { areas: (raw.areas as Cover[]).map(tidyCover), at };
}

/** The picture part of a card, checked; nothing at all for a card without one. */
export function readPictures(raw: unknown): Pick<OwnCard, 'picture' | 'backPicture' | 'covers'> {
  if (!isObject(raw)) return {};
  const picture = isPhotoId(raw.picture) ? raw.picture : undefined;
  const covers = picture ? readCovers(raw.covers) : null;
  return { ...(picture ? { picture } : {}), ...(isPhotoId(raw.backPicture) ? { backPicture: raw.backPicture } : {}), ...(covers ? { covers } : {}) };
}

export const picturesOf = (c: CardFace): string[] => [c.picture, c.backPicture].filter((x) => x !== undefined);

/** Something can be shown on that side. */
export const hasSide = (c: CardFace, side: Side): boolean => (side === 'front' ? c.front.trim() !== '' || c.picture !== undefined : c.back.trim() !== '' || c.backPicture !== undefined || c.covers !== undefined);
export const isWhole = (c: CardFace): boolean => hasSide(c, 'front') && hasSide(c, 'back');

/** Only text on both sides, as a list, a paper test or another app needs it. */
export const isPlain = (c: CardFace): boolean => c.front.trim() !== '' && c.back.trim() !== '' && picturesOf(c).length === 0;

/** A covered spot is asked from the picture, and an explanation is not asked for. The other way round there is no question. */
export const canTurn = (c: CardFace): boolean => c.covers === undefined && !c.oneWay;

/** What makes two sides the same question or the same answer. */
export const faceKey = (c: CardFace, side: Side, text: (s: string) => string): string =>
  [text(c[side]), side === 'front' ? (c.picture ?? '') : (c.backPicture ?? ''), side === 'front' && c.covers ? c.covers.at : ''].join('|');

// ---------- one picture, many cards ----------

export interface CoverBox extends Cover {
  /** The card that asks for it, when there is one already. */
  id?: string;
  /** What is under it, to check against. */
  label: string;
}

/** The cards that ask for spots of the same picture in the same deck. */
export const coverGroup = (cards: readonly OwnCard[], picture: string, deck: string): OwnCard[] => cards.filter((c) => c.covers && c.picture === picture && c.deck === deck).sort((a, b) => a.covers!.at - b.covers!.at);

export const boxesOf = (group: readonly OwnCard[]): CoverBox[] => {
  const areas = group[0]?.covers?.areas ?? [];
  // A spot whose card was deleted is no longer asked for, so it is not covered either.
  return group.flatMap((c) => (areas[c.covers!.at] ? [{ ...areas[c.covers!.at]!, id: c.id, label: c.back }] : []));
};

/** Writes the boxes back: cards that stay keep their dates, new boxes make new cards, dropped ones lose theirs. */
export function saveCovers(cards: readonly OwnCard[], picture: string, deck: string, boxes: readonly CoverBox[], note: string, now: Date = new Date()): OwnCard[] {
  const at = now.toISOString();
  const areas = boxes.slice(0, MAX_COVERS).map(tidyCover);
  const old = new Map(coverGroup(cards, picture, deck).map((c) => [c.id, c]));
  const made = areas.map((_, i): OwnCard => {
    const box = boxes[i]!;
    const kept = box.id ? old.get(box.id) : undefined;
    const face = { front: note.trim(), back: box.label.trim(), deck, picture, covers: { areas, at: i }, changedAt: at };
    return kept ? { ...kept, ...face } : { id: `${now.getTime().toString(36)}-${i.toString(36).padStart(3, '0')}-${newPhotoId(now).split('-')[2]!.slice(0, 5)}`, createdAt: at, ...face };
  });
  return [...cards.filter((c) => !old.has(c.id)), ...made];
}

// ---------- pictures in the backup file ----------

export function toBase64(data: ArrayBuffer): string {
  const bytes = new Uint8Array(data);
  let s = '';
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
}

/** Pictures from a backup file. What is no JPEG is left out. */
export function readBackupPhotos(raw: unknown): Record<string, string> {
  if (!isObject(raw)) return {};
  return Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => isPhotoId(e[0]) && typeof e[1] === 'string' && /^\/9j\/[A-Za-z0-9+/]+=*$/.test(e[1])));
}
export const fromBase64 = (text: string): ArrayBuffer => Uint8Array.from(atob(text), (c) => c.charCodeAt(0)).buffer;
