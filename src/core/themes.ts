// Selectable themes. All of them are built like the Games area, which is Board: a neutral ground, a dark
// top bar, raised keys (styles/themes.css) and ONE accent. Nothing else in the frame has a colour; the
// only other colours on a page belong to the subjects. A theme brings that accent, the undertone of the
// greys, its typefaces and its corners, in light and dark.
//
// The palettes live here as data and are turned into CSS by `themeCss()`, which App.svelte injects
// once. Keeping them in TypeScript means a unit test can prove every theme is complete.

export const COLOR_THEMES = ['board', 'sea', 'walnut', 'marble', 'clock', 'rosewood'] as const;

export type ColorTheme = (typeof COLOR_THEMES)[number];

export interface Palette {
  /** Page background. */
  bg: string;
  /** Cards, sidebar, form fields, dialogs. */
  surface: string;
  /** Primary text. */
  ink: string;
  /** Secondary text. */
  muted: string;
  /** 1px borders and dividers. */
  line: string;
  /** Interactive colour. */
  accent: string;
  /** Text drawn on top of the accent. */
  accentInk: string;
  /** Tinted accent background (selected rows, soft chips). */
  accentSoft: string;
  /** Success (quiz correct, completed lessons). */
  good: string;
  /** Failure (quiz wrong, destructive). */
  bad: string;
  /** Highlight background (key points). */
  mark: string;
  /** Text drawn on the highlight. */
  markInk: string;
  /** Behind selected text. */
  marker: string;
  /** The top bar, and the text on it. */
  head: string;
  headInk: string;
  /** The main button, where it is not the accent. */
  cta: string;
  ctaInk: string;
  /** The square with today's date, its number, and the light squares of the logo. */
  tile: string;
  tileInk: string;
  square: string;
}

/** Type and shape: what makes a theme feel different, not only look a different colour. */
export interface Feel {
  /** Interface and body text. */
  sans: string;
  /** Headings. */
  display: string;
  /** Lesson text and other long reading. */
  serif: string;
  /** Corner sizes: small chips, controls (buttons, fields), and three card sizes. */
  radiusXs: string;
  radiusCtl: string;
  radiusSm: string;
  radiusMd: string;
  radiusLg: string;
  /** Heading weight. */
  headWeight: number;
}

const SANS = "'Source Sans 3', 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif";
const SERIF = "'Source Serif 4', Charter, 'Iowan Old Style', Georgia, serif";
const HANKEN = `'Hanken Grotesk', ${SANS}`;
const ARCHIVO = `'Archivo', ${SANS}`;
const BARLOW = `'Barlow', ${SANS}`;
const LEXEND = `'Lexend', ${SANS}`;

export const PALETTES: Record<ColorTheme, { light: Palette; dark: Palette }> = {
  // Board: the Games area everywhere. Charcoal and felt green at night, the light squares by day.
  board: {
    light: {
      bg: '#efeee6', surface: '#ffffff', ink: '#262421', muted: '#5f5b54', line: '#dad7cb', head: '#262421', headInk: '#ffffff', accent: '#45752a', accentInk: '#ffffff', accentSoft: '#e4eed8', marker: '#d9e8b8', cta: '#45752a', ctaInk: '#ffffff', good: '#1f7a45', bad: '#b3372f', mark: '#ffe08a', markInk: '#3b2e00', tile: '#739552', tileInk: '#ffffff', square: '#ebecd0'
    },
    dark: {
      bg: '#302e2b', surface: '#262522', ink: '#ffffff', muted: '#bab9b8', line: '#45423e', head: '#1f1e1b', headInk: '#ffffff', accent: '#81b64c', accentInk: '#152209', accentSoft: '#33402a', marker: '#4b5f2f', cta: '#81b64c', ctaInk: '#152209', good: '#81b64c', bad: '#f07a72', mark: '#5c4b14', markInk: '#ffeaa8', tile: '#739552', tileInk: '#ffffff', square: '#ebecd0'
    }
  },
  // Sea: the blue board. Slate greys and one clear blue.
  sea: {
    light: {
      bg: '#eaeff3', surface: '#ffffff', ink: '#16222d', muted: '#4a5a68', line: '#ccd7df', head: '#18293a', headInk: '#ffffff', accent: '#175d99', accentInk: '#ffffff', accentSoft: '#d9e8f5', marker: '#c3ddf3', cta: '#175d99', ctaInk: '#ffffff', good: '#1c6b40', bad: '#b0302a', mark: '#ffe08a', markInk: '#3b2e00', tile: '#4b82ae', tileInk: '#ffffff', square: '#dfe8ee'
    },
    dark: {
      bg: '#25303a', surface: '#1b242c', ink: '#ffffff', muted: '#b6c2cc', line: '#3c4a57', head: '#141b21', headInk: '#ffffff', accent: '#6cb4ee', accentInk: '#06192a', accentSoft: '#24405a', marker: '#2f587d', cta: '#6cb4ee', ctaInk: '#06192a', good: '#6fcf97', bad: '#f58a80', mark: '#5c4b14', markInk: '#ffeaa8', tile: '#4b82ae', tileInk: '#ffffff', square: '#dfe8ee'
    }
  },
  // Walnut: the wooden board. Brown greys, a caramel accent, headings set like a book.
  walnut: {
    light: {
      bg: '#efe9e1', surface: '#ffffff', ink: '#2a1e15', muted: '#625347', line: '#ddd2c5', head: '#35241a', headInk: '#ffffff', accent: '#8a4a14', accentInk: '#ffffff', accentSoft: '#f3e3d2', marker: '#f0d3b0', cta: '#8a4a14', ctaInk: '#ffffff', good: '#1c6b40', bad: '#b0302a', mark: '#ffe08a', markInk: '#3b2e00', tile: '#a56c3c', tileInk: '#ffffff', square: '#f0d9b5'
    },
    dark: {
      bg: '#322a25', surface: '#27201c', ink: '#ffffff', muted: '#c6b9ae', line: '#4a3f38', head: '#1d1714', headInk: '#ffffff', accent: '#e5a868', accentInk: '#2a1503', accentSoft: '#4a3524', marker: '#6b4a2a', cta: '#e5a868', ctaInk: '#2a1503', good: '#7ccf92', bad: '#f58a80', mark: '#5c4b14', markInk: '#ffeaa8', tile: '#a56c3c', tileInk: '#ffffff', square: '#f0d9b5'
    }
  },
  // Marble: black and white pieces and nothing else, for the strongest contrast there is.
  marble: {
    light: {
      bg: '#f1f1f1', surface: '#ffffff', ink: '#000000', muted: '#4a4a4a', line: '#cfcfcf', head: '#000000', headInk: '#ffffff', accent: '#000000', accentInk: '#ffffff', accentSoft: '#e0e0e0', marker: '#d0d0d0', cta: '#000000', ctaInk: '#ffffff', good: '#1b6f3e', bad: '#b02a24', mark: '#ffe08a', markInk: '#3b2e00', tile: '#000000', tileInk: '#ffffff', square: '#ffffff'
    },
    dark: {
      bg: '#000000', surface: '#161616', ink: '#ffffff', muted: '#c6c6c6', line: '#404040', head: '#202020', headInk: '#ffffff', accent: '#ffffff', accentInk: '#000000', accentSoft: '#363636', marker: '#505050', cta: '#ffffff', ctaInk: '#000000', good: '#6bd49a', bad: '#ff9b92', mark: '#5c4b14', markInk: '#ffeaa8', tile: '#ffffff', tileInk: '#000000', square: '#6e6e6e'
    }
  },
  // Clock: the chess clock beside the board. Graphite, one yellow, and the letters of road signs.
  clock: {
    light: {
      bg: '#eeeeec', surface: '#ffffff', ink: '#1b1c1f', muted: '#55575c', line: '#d3d3d0', head: '#1b1c1f', headInk: '#ffffff', accent: '#775000', accentInk: '#ffffff', accentSoft: '#fbe9b5', marker: '#ffe08a', cta: '#f5c02c', ctaInk: '#1d1600', good: '#1c6b40', bad: '#b0302a', mark: '#ffe08a', markInk: '#3b2e00', tile: '#1b1c1f', tileInk: '#f5c640', square: '#f5c640'
    },
    dark: {
      bg: '#2b2c30', surface: '#212226', ink: '#ffffff', muted: '#bcbdc2', line: '#42444a', head: '#17181b', headInk: '#ffffff', accent: '#f5c640', accentInk: '#201800', accentSoft: '#4a3f1c', marker: '#66561f', cta: '#f5c640', ctaInk: '#201800', good: '#6fcf97', bad: '#f58a80', mark: '#5c4b14', markInk: '#ffeaa8', tile: '#17181b', tileInk: '#f5c640', square: '#f5c640'
    }
  },
  // Rosewood: the dark red pieces. Warm greys and a deep pink; wrong answers lean to orange, so the two never mix.
  rosewood: {
    light: {
      bg: '#f1ecee', surface: '#ffffff', ink: '#2a1a20', muted: '#63515a', line: '#dfd3d8', head: '#3a1c29', headInk: '#ffffff', accent: '#9c2759', accentInk: '#ffffff', accentSoft: '#f7dfe8', marker: '#f3c6d7', cta: '#9c2759', ctaInk: '#ffffff', good: '#1c6b40', bad: '#a63a08', mark: '#ffe08a', markInk: '#3b2e00', tile: '#b04a78', tileInk: '#ffffff', square: '#f4dbe5'
    },
    dark: {
      bg: '#33292d', surface: '#281f23', ink: '#ffffff', muted: '#c9b9c0', line: '#4c3e44', head: '#1e1619', headInk: '#ffffff', accent: '#f29bbd', accentInk: '#320a1c', accentSoft: '#50303f', marker: '#6f3b52', cta: '#f29bbd', ctaInk: '#320a1c', good: '#7ccf92', bad: '#ffa17a', mark: '#5c4b14', markInk: '#ffeaa8', tile: '#b04a78', tileInk: '#ffffff', square: '#f4dbe5'
    }
  }
};

export const FEELS: Record<ColorTheme, Feel> = {
  board: { sans: SANS, display: SANS, serif: SANS, radiusXs: '4px', radiusCtl: '6px', radiusSm: '6px', radiusMd: '8px', radiusLg: '10px', headWeight: 800 },
  sea: { sans: HANKEN, display: HANKEN, serif: HANKEN, radiusXs: '5px', radiusCtl: '8px', radiusSm: '8px', radiusMd: '10px', radiusLg: '12px', headWeight: 700 },
  walnut: { sans: SANS, display: SERIF, serif: SERIF, radiusXs: '2px', radiusCtl: '4px', radiusSm: '4px', radiusMd: '5px', radiusLg: '6px', headWeight: 700 },
  marble: { sans: ARCHIVO, display: ARCHIVO, serif: ARCHIVO, radiusXs: '2px', radiusCtl: '3px', radiusSm: '3px', radiusMd: '3px', radiusLg: '4px', headWeight: 800 },
  clock: { sans: BARLOW, display: BARLOW, serif: BARLOW, radiusXs: '4px', radiusCtl: '6px', radiusSm: '6px', radiusMd: '8px', radiusLg: '10px', headWeight: 700 },
  rosewood: { sans: LEXEND, display: LEXEND, serif: LEXEND, radiusXs: '6px', radiusCtl: '10px', radiusSm: '8px', radiusMd: '12px', radiusLg: '14px', headWeight: 600 }
};

/** Themes that were renamed or folded into another one. */
const OLD_THEMES: Record<string, ColorTheme> = {
  default: 'sea',
  paper: 'walnut',
  ink: 'marble',
  harbour: 'clock',
  blueprint: 'sea',
  chalk: 'board',
  citrus: 'clock',
  mono: 'marble',
  slate: 'marble',
  ocean: 'sea',
  midnight: 'sea',
  mint: 'board',
  forest: 'board',
  sunset: 'walnut',
  amber: 'clock',
  rose: 'rosewood',
  lavender: 'rosewood'
};

export function isColorTheme(value: unknown): value is ColorTheme {
  return typeof value === 'string' && (COLOR_THEMES as readonly string[]).includes(value);
}

/** A theme from a possibly old saved value; themes that no longer exist move to the closest one. */
export function normalizeColorTheme(value: unknown): ColorTheme | undefined {
  if (typeof value === 'string' && value in OLD_THEMES) return OLD_THEMES[value];
  return isColorTheme(value) ? value : undefined;
}

function hexLuminance(hex: string): number {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!;
}

/** WCAG contrast ratio of two #rrggbb colours (1 to 21). */
export function contrastRatio(a: string, b: string): number {
  const [x, y] = [hexLuminance(a), hexLuminance(b)].sort((m, n) => n - m);
  return (x! + 0.05) / (y! + 0.05);
}

/**
 * Whether the top bar is a band in its own colour rather than part of the page. Everything on a band
 * takes the bar's text colour, so a new theme gets a readable header without a stylesheet rule
 * naming it.
 */
export function isHeadBand(p: Palette): boolean {
  const head = p.head.toLowerCase();
  return head !== p.bg.toLowerCase() && head !== p.surface.toLowerCase();
}

function declarations(p: Palette): string {
  return [
    `--bg:${p.bg}`,
    `--surface:${p.surface}`,
    `--ink:${p.ink}`,
    `--muted:${p.muted}`,
    `--line:${p.line}`,
    `--accent:${p.accent}`,
    `--accent-ink:${p.accentInk}`,
    `--accent-soft:${p.accentSoft}`,
    `--good:${p.good}`,
    `--bad:${p.bad}`,
    `--mark:${p.mark}`,
    `--mark-ink:${p.markInk}`,
    `--marker:${p.marker}`,
    `--head:${p.head}`,
    `--head-ink:${p.headInk}`,
    `--cta:${p.cta}`,
    `--cta-ink:${p.ctaInk}`,
    `--tile:${p.tile}`,
    `--tile-ink:${p.tileInk}`,
    `--square:${p.square}`,
    `--focus:${p.accent}`
  ].join(';');
}

/** The squares that fill as a skill is learned. */
export interface MasteryRamp {
  mastered: string;
  proficient: string;
  familiar: string;
  attempted: string;
  notStarted: string;
  /** Background of the quiz and unit-test tiles. */
  quiz: string;
  /** Icon colour on the quiz and unit-test tiles. */
  test: string;
  /** The check or crown drawn on the filled Proficient and Mastered tiles. */
  mark: string;
}

function feelDeclarations(f: Feel): string {
  return [
    `--sans:${f.sans}`,
    `--display:${f.display}`,
    `--serif:${f.serif}`,
    `--radius-xs:${f.radiusXs}`,
    `--radius-ctl:${f.radiusCtl}`,
    `--radius-sm:${f.radiusSm}`,
    `--radius-md:${f.radiusMd}`,
    `--radius-lg:${f.radiusLg}`,
    `--head-weight:${f.headWeight}`
  ].join(';');
}

function rampDeclarations(r: MasteryRamp): string {
  return [
    `--mastery-mastered:${r.mastered}`,
    `--mastery-proficient:${r.proficient}`,
    `--mastery-familiar:${r.familiar}`,
    `--mastery-attempted:${r.attempted}`,
    `--mastery-not-started:${r.notStarted}`,
    `--mastery-quiz:${r.quiz}`,
    `--mastery-test:${r.test}`,
    `--mastery-mark:${r.mark}`
  ].join(';');
}

const ramp = (mastered: string, proficient: string, familiar: string, attempted: string, notStarted: string, quiz: string, test: string, mark: string): MasteryRamp =>
  ({ mastered, proficient, familiar, attempted, notStarted, quiz, test, mark });

/**
 * Each theme fills its squares in its own accent. From empty to Proficient a square gets darker (in dark
 * mode, brighter); Mastered is the strongest step and carries the crown.
 */
export const MASTERY_RAMPS: Record<ColorTheme, { light: MasteryRamp; dark: MasteryRamp }> = {
  board: {
    light: ramp('#2c5418', '#5b9632', '#a5c97f', '#99948a', '#cfcbbf', '#e9e7df', '#5f5b54', '#ffffff'),
    dark: ramp('#b8e48c', '#81b64c', '#4f6e31', '#8b8883', '#4a4743', '#3a3835', '#bab9b8', '#1f1e1b')
  },
  sea: {
    light: ramp('#0c3a63', '#2f7fbf', '#93c1e4', '#8794a0', '#c6d1d9', '#e2e9ee', '#4a5a68', '#ffffff'),
    dark: ramp('#b5dcfb', '#6cb4ee', '#345f84', '#84929e', '#3f4d5a', '#2f3c48', '#b6c2cc', '#141b21')
  },
  walnut: {
    light: ramp('#4f2708', '#a9642a', '#dcb187', '#9d9085', '#d3c7ba', '#ebe3d9', '#625347', '#ffffff'),
    dark: ramp('#fad3a7', '#e5a868', '#7d5733', '#94877d', '#4f443d', '#3d342e', '#c6b9ae', '#1d1714')
  },
  marble: {
    light: ramp('#000000', '#555555', '#a6a6a6', '#8a8a8a', '#cdcdcd', '#e6e6e6', '#4a4a4a', '#ffffff'),
    dark: ramp('#ffffff', '#b4b4b4', '#6a6a6a', '#8a8a8a', '#3c3c3c', '#2a2a2a', '#c6c6c6', '#000000')
  },
  clock: {
    light: ramp('#4d3300', '#9a6a00', '#e6bd4e', '#929397', '#cbcbc8', '#e5e5e2', '#55575c', '#ffffff'),
    dark: ramp('#ffe7a3', '#f5c640', '#7f6a26', '#8b8d93', '#484a50', '#38393e', '#bcbdc2', '#17181b')
  },
  rosewood: {
    light: ramp('#5e0f33', '#b8447a', '#e3a3bf', '#9c8d94', '#d6c8ce', '#ece3e7', '#63515a', '#ffffff'),
    dark: ramp('#ffd0e1', '#f29bbd', '#85506a', '#968890', '#51434a', '#3f3338', '#c9b9c0', '#1e1619')
  }
};

/**
 * CSS for every theme and both schemes. Injected once by App.svelte.
 * `data-theme` is light | dark | system; `data-color-theme` is one of COLOR_THEMES.
 */
export function themeCss(): string {
  const parts: string[] = [];
  // Before a theme is known (first paint) the Board squares apply.
  parts.push(`:root{${rampDeclarations(MASTERY_RAMPS.board.light)}}`);
  parts.push(`:root[data-theme='dark']{${rampDeclarations(MASTERY_RAMPS.board.dark)}}`);
  parts.push(`@media (prefers-color-scheme: dark){:root[data-theme='system']{${rampDeclarations(MASTERY_RAMPS.board.dark)}}}`);
  for (const theme of COLOR_THEMES) {
    const p = PALETTES[theme];
    const r = MASTERY_RAMPS[theme];
    parts.push(`:root[data-color-theme='${theme}']{${feelDeclarations(FEELS[theme])}}`);
    parts.push(`:root[data-color-theme='${theme}']{${declarations(p.light)};${rampDeclarations(r.light)};color-scheme:light}`);
    parts.push(`:root[data-color-theme='${theme}'][data-theme='dark']{${declarations(p.dark)};${rampDeclarations(r.dark)};color-scheme:dark}`);
    parts.push(
      `@media (prefers-color-scheme: dark){:root[data-color-theme='${theme}'][data-theme='system']{${declarations(
        p.dark
      )};${rampDeclarations(r.dark)};color-scheme:dark}}`
    );
  }
  return parts.join('\n');
}
