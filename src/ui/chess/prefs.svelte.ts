// Board preferences for the Chess section: colours, what the board shows, sounds. Kept on this
// device only (a convenience, like chess.com's board settings).

export type BoardTheme = 'green' | 'brown' | 'wood' | 'blue' | 'ice' | 'purple' | 'coral' | 'gray' | 'night';
export const BOARD_THEMES: BoardTheme[] = ['green', 'brown', 'wood', 'blue', 'ice', 'purple', 'coral', 'gray', 'night'];

export type PieceSet = 'classic' | 'modern' | 'simple';
export const PIECE_SETS: PieceSet[] = ['classic', 'modern', 'simple'];
export type AnimSpeed = 'fast' | 'normal' | 'slow';
export const ANIM_SPEEDS: AnimSpeed[] = ['fast', 'normal', 'slow'];
/** How long a piece takes to slide, per speed. */
export const ANIM_MS: Record<AnimSpeed, number> = { fast: 120, normal: 200, slow: 320 };
export type ReviewDepth = 'quick' | 'deep';
export const REVIEW_DEPTHS: ReviewDepth[] = ['quick', 'deep'];

export interface ChessPrefs {
  theme: BoardTheme;
  /** Drawn pieces (classic or modern) or the font's chess symbols (simple). */
  pieces: PieceSet;
  /** How fast pieces slide. */
  speed: AnimSpeed;
  /** Dots on the squares a picked-up piece can move to. */
  legal: boolean;
  /** Letters and numbers along the edge. */
  coords: boolean;
  /** Move, capture and check sounds in games. */
  sounds: boolean;
  /** Promote to a queen without asking. */
  autoQueen: boolean;
  /** Pieces slide to their new square. */
  animate: boolean;
  /** Move in advance while the bot is thinking. */
  premoves: boolean;
  /** How far the game review looks ahead. */
  reviewDepth: ReviewDepth;
  /** Hints in rated puzzles (a puzzle with a hint is unrated). */
  puzzleHelp: boolean;
}

const KEY = 'courseify:chessPrefs';
const DEFAULTS: ChessPrefs = { theme: 'green', pieces: 'classic', speed: 'normal', legal: true, coords: true, sounds: true, autoQueen: false, animate: true, premoves: true, reviewDepth: 'deep', puzzleHelp: false };

function read(): ChessPrefs {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY) ?? '{}') as Partial<ChessPrefs>;
    const out = { ...DEFAULTS };
    if (BOARD_THEMES.includes(raw.theme as BoardTheme)) out.theme = raw.theme as BoardTheme;
    if (PIECE_SETS.includes(raw.pieces as PieceSet)) out.pieces = raw.pieces as PieceSet;
    if (ANIM_SPEEDS.includes(raw.speed as AnimSpeed)) out.speed = raw.speed as AnimSpeed;
    if (REVIEW_DEPTHS.includes(raw.reviewDepth as ReviewDepth)) out.reviewDepth = raw.reviewDepth as ReviewDepth;
    for (const k of ['legal', 'coords', 'sounds', 'autoQueen', 'animate', 'premoves', 'puzzleHelp'] as const) {
      if (typeof raw[k] === 'boolean') out[k] = raw[k] as boolean;
    }
    return out;
  } catch {
    return { ...DEFAULTS };
  }
}

export const chessPrefs = $state<ChessPrefs>(read());

export function setChessPref<K extends keyof ChessPrefs>(key: K, value: ChessPrefs[K]): void {
  chessPrefs[key] = value;
  try {
    localStorage.setItem(KEY, JSON.stringify($state.snapshot(chessPrefs)));
  } catch {
    /* only a convenience */
  }
}
