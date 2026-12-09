// The bundled puzzles are a separate download, fetched the first time a puzzle screen opens.
import { readPuzzleSet, type Puzzle } from '../../core/puzzles.ts';

let set: Promise<Puzzle[]> | null = null;

export function loadPuzzleSet(): Promise<Puzzle[]> {
  set ??= import('../../assets/puzzles/puzzles.json')
    .then((m) => readPuzzleSet(m.default))
    .catch((err: unknown) => {
      set = null;
      throw err;
    });
  return set;
}
