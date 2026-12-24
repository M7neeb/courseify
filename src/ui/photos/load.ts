// One picture out of this device's storage, or from Drive when another device took it.

import { storage } from '../../core/storage.ts';
import { fetchPhoto } from '../sync/photos.ts';
import { sync } from '../sync/sync.svelte.ts';

/** An address for an <img>, to be given back with URL.revokeObjectURL. Null when the picture is not here. */
export async function photoUrl(id: string): Promise<string | null> {
  const picture = (await storage.getPhoto(id)) ?? (sync.account.connected ? await fetchPhoto(id).catch(() => null) : null);
  return picture ? URL.createObjectURL(new Blob([picture], { type: 'image/jpeg' })) : null;
}
