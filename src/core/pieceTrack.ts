// Which piece went where between two positions, so the board can slide each one instead of
// redrawing. A piece that stays keeps its id; a piece that moved is matched to the nearest piece
// of the same kind that left its square (a pawn that promoted counts as the pawn); what is left
// over on the old board was captured, what is left over on the new one is new.

export interface Tracked {
  id: number;
  square: string;
  /** Colour and kind, as "wn" or "bp". */
  piece: string;
}

export interface TrackResult {
  /** Pieces of the new position, ordered by id so the page never has to reorder them. */
  pieces: Tracked[];
  /** Pieces that are gone: captured, or taken off by a jump to another position. */
  gone: Tracked[];
  /** Ids of the pieces that changed square. */
  moved: Set<number>;
  /** How many pieces are new (a captured piece back on the board after stepping back). */
  added: number;
  /** A pawn became another piece, or turned back into a pawn. */
  promoted: boolean;
}

export type MoveSound = 'move' | 'capture' | 'castle' | 'check' | 'promote';

/** The sound for a change between two positions: null when nothing moved or it was a jump over
 *  several moves (going to the start of a game), which stays quiet. */
export function soundFor(r: TrackResult, givesCheck: boolean): MoveSound | null {
  const moved = r.moved.size;
  if (moved === 0 || moved > 2 || r.gone.length > 1 || r.added > 1) return null;
  if (givesCheck) return 'check';
  if (r.gone.length === 1) return 'capture';
  if (moved === 2) {
    // Castling moves a king and a rook of one side; anything else (a take-back of two moves) is a move.
    const two = r.pieces.filter((p) => r.moved.has(p.id)).map((p) => p.piece).sort();
    return two[0]?.[0] === two[1]?.[0] && two[0]?.[1] === 'k' && two[1]?.[1] === 'r' ? 'castle' : 'move';
  }
  if (r.promoted) return 'promote';
  return 'move';
}

const FILES = 'abcdefgh';

function distance(a: string, b: string): number {
  const df = FILES.indexOf(a[0] as string) - FILES.indexOf(b[0] as string);
  const dr = Number(a[1]) - Number(b[1]);
  return df * df + dr * dr;
}

export function track(prev: readonly Tracked[], next: ReadonlyMap<string, string>, newId: () => number): TrackResult {
  const out: Tracked[] = [];
  const moved = new Set<number>();
  let promoted = false;
  const free = new Map<string, Tracked>();
  for (const p of prev) free.set(p.square, p);

  // 1. Pieces that did not move.
  const arrived: [string, string][] = [];
  for (const [square, piece] of next) {
    const was = free.get(square);
    if (was && was.piece === piece) {
      out.push(was);
      free.delete(square);
    } else arrived.push([square, piece]);
  }

  // 2. Pieces that moved: the closest pairs of the same kind first, so in a jump of several moves
  //    every piece takes the shortest way.
  const pair = (fits: (from: Tracked, piece: string, to: string) => boolean) => {
    const pairs: { from: Tracked; to: string; piece: string; d: number }[] = [];
    for (const [to, piece] of arrived) for (const from of free.values()) if (fits(from, piece, to)) pairs.push({ from, to, piece, d: distance(from.square, to) });
    pairs.sort((a, b) => a.d - b.d || a.from.id - b.from.id);
    const takenTo = new Set<string>();
    for (const p of pairs) {
      if (takenTo.has(p.to) || !free.has(p.from.square)) continue;
      takenTo.add(p.to);
      free.delete(p.from.square);
      out.push({ id: p.from.id, square: p.to, piece: p.piece });
      moved.add(p.from.id);
      if (p.from.piece !== p.piece) promoted = true;
    }
    for (let i = arrived.length - 1; i >= 0; i -= 1) if (takenTo.has(arrived[i]![0])) arrived.splice(i, 1);
  };
  pair((from, piece) => from.piece === piece);
  // A pawn reaching the last rank comes back as another piece.
  pair((from, piece, to) => from.piece[1] === 'p' && from.piece[0] === piece[0] && (to[1] === '8' || to[1] === '1'));
  // Stepping back over a promotion: the piece turns back into its pawn.
  pair((from, piece) => piece[1] === 'p' && from.piece[0] === piece[0] && (from.square[1] === '8' || from.square[1] === '1'));

  // 3. Whatever is left: new pieces, and pieces that are gone.
  for (const [square, piece] of arrived) out.push({ id: newId(), square, piece });
  out.sort((a, b) => a.id - b.id);
  return { pieces: out, gone: [...free.values()], moved, added: arrived.length, promoted };
}
