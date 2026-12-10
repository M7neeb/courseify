// Selectable themes. A theme is more than a colour swap: each one has a complete palette (page,
// surface, ink, muted, line, accent, accent-ink, accent-soft, good, bad, mark) in a light and a dark
// variant, plus its own type and shape (heading and reading fonts, corner sizes, highlighter).
// Board also gets its chunky buttons from styles/themes.css.
//
// The palettes live here as data and are turned into CSS by `themeCss()`, which App.svelte injects
// once. Keeping them in TypeScript means a unit test can prove every theme is complete.

export const COLOR_THEMES = ['default', 'board', 'paper', 'ink', 'harbour'] as const;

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
  /** The highlighter stroke under page titles and behind selected text. */
  marker: string;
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

/** Semantic colours are shared by every theme so feedback stays instantly readable. */
const SEMANTIC_LIGHT = { good: '#1f7a45', bad: '#b3372f', mark: '#ffe08a', markInk: '#3b2e00' } as const;
const SEMANTIC_DARK = { good: '#58c489', bad: '#f08a82', mark: '#6b560f', markInk: '#ffeaa8' } as const;

const SANS = "'Source Sans 3', 'Segoe UI', system-ui, -apple-system, Roboto, Arial, sans-serif";
const SERIF = "'Source Serif 4', Charter, 'Iowan Old Style', Georgia, serif";
const ATKINSON = "'Atkinson Hyperlegible', 'Source Sans 3', system-ui, -apple-system, Arial, sans-serif";

export const PALETTES: Record<ColorTheme, { light: Palette; dark: Palette }> = {
  // Notebook: white paper, graphite text, ballpoint blue and a yellow highlighter. The Courseify look.
  default: {
    light: {
      bg: '#f7f8fa', surface: '#ffffff', ink: '#1d2433', muted: '#586174', line: '#dde2ea',
      accent: '#2346b5', accentInk: '#ffffff', accentSoft: '#e9eefc', marker: '#ffe36e', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#11141b', surface: '#191e28', ink: '#e6e9f0', muted: '#9ba4b6', line: '#2b3242',
      accent: '#8fa8ff', accentInk: '#0b1638', accentSoft: '#1f2a4b', marker: '#7a6612', ...SEMANTIC_DARK
    }
  },
  // Board: the Games area everywhere. Charcoal and felt-green at night, the light squares by day.
  board: {
    light: {
      bg: '#efeee6', surface: '#ffffff', ink: '#262421', muted: '#5f5b54', line: '#dad7cb',
      accent: '#45752a', accentInk: '#ffffff', accentSoft: '#e4eed8', marker: '#d9e8b8', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#302e2b', surface: '#262522', ink: '#ffffff', muted: '#bab9b8', line: '#45423e',
      accent: '#81b64c', accentInk: '#ffffff', accentSoft: '#3a4a2c', marker: '#4b5f2f',
      good: '#81b64c', bad: '#f07a72', mark: '#5c4b14', markInk: '#ffeaa8'
    }
  },
  // Paper: a printed book. Warm pages, serif headings and reading text, oxblood for actions.
  paper: {
    light: {
      bg: '#f3eee3', surface: '#fbf8f1', ink: '#29231e', muted: '#695f54', line: '#e0d6c4',
      accent: '#8b2e24', accentInk: '#ffffff', accentSoft: '#f2e1d9', marker: '#efd795', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#1b1814', surface: '#24201b', ink: '#ece4d6', muted: '#ab9f8d', line: '#3a342c',
      accent: '#e3967f', accentInk: '#2a120c', accentSoft: '#3d2620', marker: '#6d5521', ...SEMANTIC_DARK
    }
  },
  // Ink: black on white with nothing else but the highlighter. Quiet, for long sessions.
  ink: {
    light: {
      bg: '#f8f8f6', surface: '#ffffff', ink: '#141414', muted: '#5a5a57', line: '#d8d8d4',
      accent: '#141414', accentInk: '#ffffff', accentSoft: '#ebebe8', marker: '#ffe36e', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#0e0e0e', surface: '#181818', ink: '#f1f1ee', muted: '#a5a5a1', line: '#303030',
      accent: '#f1f1ee', accentInk: '#141414', accentSoft: '#2a2a2a', marker: '#6b5a14', ...SEMANTIC_DARK
    }
  },
  // Harbour: sea-green and brass, round shapes and a very legible typeface.
  harbour: {
    light: {
      bg: '#eaf0f1', surface: '#ffffff', ink: '#112a33', muted: '#4b626b', line: '#d0dde0',
      accent: '#0d5c6b', accentInk: '#ffffff', accentSoft: '#dcebee', marker: '#f2cd78', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#0c1a20', surface: '#13252d', ink: '#e4eef0', muted: '#97adb4', line: '#23404a',
      accent: '#e5b55c', accentInk: '#221804', accentSoft: '#3a321f', marker: '#6e5420', ...SEMANTIC_DARK
    }
  }
};

export const FEELS: Record<ColorTheme, Feel> = {
  default: { sans: SANS, display: SANS, serif: SANS, radiusXs: '6px', radiusCtl: '8px', radiusSm: '6px', radiusMd: '10px', radiusLg: '14px', headWeight: 700 },
  board: { sans: SANS, display: SANS, serif: SANS, radiusXs: '4px', radiusCtl: '6px', radiusSm: '6px', radiusMd: '8px', radiusLg: '10px', headWeight: 800 },
  paper: { sans: SANS, display: SERIF, serif: SERIF, radiusXs: '3px', radiusCtl: '4px', radiusSm: '4px', radiusMd: '6px', radiusLg: '8px', headWeight: 600 },
  ink: { sans: SANS, display: SANS, serif: SANS, radiusXs: '4px', radiusCtl: '6px', radiusSm: '6px', radiusMd: '8px', radiusLg: '12px', headWeight: 800 },
  harbour: { sans: ATKINSON, display: ATKINSON, serif: ATKINSON, radiusXs: '8px', radiusCtl: '12px', radiusSm: '10px', radiusMd: '16px', radiusLg: '22px', headWeight: 700 }
};

/** Themes that were renamed or folded into another one. */
const OLD_THEMES: Record<string, ColorTheme> = {
  mono: 'ink',
  slate: 'ink',
  ocean: 'harbour',
  midnight: 'harbour',
  mint: 'harbour',
  forest: 'board',
  sunset: 'paper',
  amber: 'paper',
  rose: 'paper',
  lavender: 'default'
};

export function isColorTheme(value: unknown): value is ColorTheme {
  return typeof value === 'string' && (COLOR_THEMES as readonly string[]).includes(value);
}

/** A theme from a possibly old saved value; themes that no longer exist move to the closest one. */
export function normalizeColorTheme(value: unknown): ColorTheme | undefined {
  if (typeof value === 'string' && value in OLD_THEMES) return OLD_THEMES[value];
  return isColorTheme(value) ? value : undefined;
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
    `--focus:${p.accent}`
  ].join(';');
}

/**
 * The mastery colours: ballpoint blue filling in. Attempted is a grey outline, Familiar half
 * filled in light blue, Proficient solid blue, Mastered deep ink blue (with a crown), plus the pale
 * quiz / unit-test tile. Shared by every theme (like the semantic colours) because a tier's colour
 * means the same thing everywhere, so the ramp is emitted once.
 */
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
}

export const MASTERY_RAMP_LIGHT: MasteryRamp = {
  mastered: '#1b2d7a',
  proficient: '#3d63d6',
  familiar: '#7d98e0',
  attempted: '#8e98ab',
  notStarted: '#c2c8d3',
  quiz: '#eef1f6',
  test: '#586174'
};

export const MASTERY_RAMP_DARK: MasteryRamp = {
  mastered: '#b4c4ff',
  proficient: '#7192f2',
  familiar: '#4b64b3',
  attempted: '#7d879b',
  notStarted: '#3b4354',
  quiz: '#232a38',
  test: '#b6bfd0'
};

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
    `--mastery-test:${r.test}`
  ].join(';');
}

/**
 * CSS for every theme and both schemes. Injected once by App.svelte.
 * `data-theme` is light | dark | system; `data-color-theme` is one of COLOR_THEMES.
 */
export function themeCss(): string {
  const parts: string[] = [];
  // The mastery ramp is theme-independent, so it sits on :root and only follows light/dark.
  parts.push(`:root{${rampDeclarations(MASTERY_RAMP_LIGHT)}}`);
  parts.push(`:root[data-theme='dark']{${rampDeclarations(MASTERY_RAMP_DARK)}}`);
  parts.push(
    `@media (prefers-color-scheme: dark){:root[data-theme='system']{${rampDeclarations(MASTERY_RAMP_DARK)}}}`
  );
  for (const theme of COLOR_THEMES) {
    const p = PALETTES[theme];
    parts.push(`:root[data-color-theme='${theme}']{${feelDeclarations(FEELS[theme])}}`);
    parts.push(`:root[data-color-theme='${theme}']{${declarations(p.light)};color-scheme:light}`);
    parts.push(`:root[data-color-theme='${theme}'][data-theme='dark']{${declarations(p.dark)};color-scheme:dark}`);
    parts.push(
      `@media (prefers-color-scheme: dark){:root[data-color-theme='${theme}'][data-theme='system']{${declarations(
        p.dark
      )};color-scheme:dark}}`
    );
  }
  return parts.join('\n');
}
