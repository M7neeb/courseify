// Answer keys are scrambled with the puzzle id so the bank can't be read at a glance. Anyone who
// reads the app's code can undo this; it only keeps casual eyes off the answers.

function idByte(id: string): number {
  let h = 2166136261;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) & 0xff;
}

export function encodeKey(itemId: string, index: number): string {
  const mixed = (index ^ idByte(itemId)) + 256 * ((idByte(itemId + '#') % 7) + 1);
  return 'k' + mixed.toString(36);
}

export function decodeKey(itemId: string, key: string): number {
  const mixed = parseInt(key.slice(1), 36) % 256;
  return mixed ^ idByte(itemId);
}
