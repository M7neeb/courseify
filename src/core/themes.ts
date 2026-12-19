// Selectable themes. A theme is more than a colour swap: each one has a complete palette (page,
// surface, ink, muted, line, accent, accent-ink, accent-soft, good, bad, mark) in a light and a dark
// variant, plus its own type and shape (heading and reading fonts, corner sizes, highlighter).
// Board also gets its chunky buttons from styles/themes.css.
//
// The palettes live here as data and are turned into CSS by `themeCss()`, which App.svelte injects
// once. Keeping them in TypeScript means a unit test can prove every theme is complete.

export const COLOR_THEMES = ['default', 'board', 'paper', 'ink', 'harbour', 'blueprint', 'chalk', 'citrus'] as const;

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
  /** The top bar, and the text on it. */
  head: string;
  headInk: string;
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
      head: '#ffffff', headInk: '#1d2433', accent: '#2346b5', accentInk: '#ffffff', accentSoft: '#e9eefc', marker: '#ffe36e', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#11141b', surface: '#191e28', ink: '#e6e9f0', muted: '#9ba4b6', line: '#2b3242',
      head: '#191e28', headInk: '#e6e9f0', accent: '#8fa8ff', accentInk: '#0b1638', accentSoft: '#1f2a4b', marker: '#7a6612', ...SEMANTIC_DARK
    }
  },
  // Board: the Games area everywhere. Charcoal and felt-green at night, the light squares by day.
  board: {
    light: {
      bg: '#efeee6', surface: '#ffffff', ink: '#262421', muted: '#5f5b54', line: '#dad7cb',
      head: '#262421', headInk: '#ffffff', accent: '#45752a', accentInk: '#ffffff', accentSoft: '#e4eed8', marker: '#d9e8b8', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#302e2b', surface: '#262522', ink: '#ffffff', muted: '#bab9b8', line: '#45423e',
      head: '#1f1e1b', headInk: '#ffffff', accent: '#81b64c', accentInk: '#152209', accentSoft: '#33402a', marker: '#4b5f2f',
      good: '#81b64c', bad: '#f07a72', mark: '#5c4b14', markInk: '#ffeaa8'
    }
  },
  // Paper: a printed book. Warm pages, serif headings and reading text, oxblood for actions.
  paper: {
    light: {
      bg: '#f3eee3', surface: '#fbf8f1', ink: '#29231e', muted: '#695f54', line: '#e0d6c4',
      head: '#f3eee3', headInk: '#29231e', accent: '#8b2e24', accentInk: '#ffffff', accentSoft: '#f2e1d9', marker: '#efd795', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#1b1814', surface: '#24201b', ink: '#ece4d6', muted: '#ab9f8d', line: '#3a342c',
      head: '#1b1814', headInk: '#ece4d6', accent: '#e3967f', accentInk: '#2a120c', accentSoft: '#3d2620', marker: '#6d5521', ...SEMANTIC_DARK
    }
  },
  // Ink: black on white with nothing else but the highlighter. Quiet, for long sessions.
  ink: {
    light: {
      bg: '#f8f8f6', surface: '#ffffff', ink: '#141414', muted: '#5a5a57', line: '#d8d8d4',
      head: '#141414', headInk: '#ffffff', accent: '#141414', accentInk: '#ffffff', accentSoft: '#ebebe8', marker: '#ffe36e', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#0e0e0e', surface: '#181818', ink: '#f1f1ee', muted: '#a5a5a1', line: '#303030',
      head: '#000000', headInk: '#f1f1ee', accent: '#f1f1ee', accentInk: '#141414', accentSoft: '#2a2a2a', marker: '#6b5a14', ...SEMANTIC_DARK
    }
  },
  // Harbour: sea-green and brass, round shapes and a very legible typeface.
  harbour: {
    light: {
      bg: '#eaf0f1', surface: '#ffffff', ink: '#112a33', muted: '#4b626b', line: '#d0dde0',
      head: '#0d4f5c', headInk: '#ffffff', accent: '#0d5c6b', accentInk: '#ffffff', accentSoft: '#dcebee', marker: '#f2cd78', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#0c1a20', surface: '#13252d', ink: '#e4eef0', muted: '#97adb4', line: '#23404a',
      head: '#13252d', headInk: '#e4eef0', accent: '#e5b55c', accentInk: '#221804', accentSoft: '#3a321f', marker: '#6e5420', ...SEMANTIC_DARK
    }
  },
  // Blueprint: a technical drawing. Navy band, squared-paper page, a red drafting pencil for actions.
  // At night the page itself turns blueprint blue.
  blueprint: {
    light: {
      bg: '#edf2f7', surface: '#ffffff', ink: '#0f2240', muted: '#4a5a72', line: '#d3dce8',
      head: '#133a69', headInk: '#ffffff', accent: '#b8361b', accentInk: '#ffffff', accentSoft: '#f8e4de', marker: '#ffd27a', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#0b2340', surface: '#102d52', ink: '#eaf2fb', muted: '#a3b8d2', line: '#24466f',
      head: '#081a31', headInk: '#eaf2fb', accent: '#ffb08a', accentInk: '#2b0f04', accentSoft: '#21426b', marker: '#7a4a2a', ...SEMANTIC_DARK
    }
  },
  // Chalk: a green chalkboard at night with yellow chalk, a whiteboard and green marker by day.
  chalk: {
    light: {
      bg: '#f3f5f1', surface: '#ffffff', ink: '#1b2420', muted: '#55605a', line: '#d9ddd6',
      head: '#ffffff', headInk: '#1b2420', accent: '#17674a', accentInk: '#ffffff', accentSoft: '#e1efe8', marker: '#ffe36e', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#1e2a26', surface: '#25332e', ink: '#f0efe6', muted: '#aab6af', line: '#3a4a44',
      head: '#18221f', headInk: '#f0efe6', accent: '#f3d36b', accentInk: '#241d02', accentSoft: '#3b3d2a', marker: '#6a5c1d', ...SEMANTIC_DARK
    }
  },
  // Citrus: warm and friendly. Cream page, orange for actions, round corners and heavy headings.
  citrus: {
    light: {
      bg: '#fff8ef', surface: '#ffffff', ink: '#2b1d12', muted: '#6b5848', line: '#f0dfcb',
      head: '#ffffff', headInk: '#2b1d12', accent: '#b04306', accentInk: '#ffffff', accentSoft: '#fdebd8', marker: '#ffd166', ...SEMANTIC_LIGHT
    },
    dark: {
      bg: '#1c1510', surface: '#261d16', ink: '#f6ece2', muted: '#bca896', line: '#3d3026',
      head: '#261d16', headInk: '#f6ece2', accent: '#ff9f5a', accentInk: '#2a1203', accentSoft: '#43291a', marker: '#6b4a12', ...SEMANTIC_DARK
    }
  }
};

export const FEELS: Record<ColorTheme, Feel> = {
  default: { sans: SANS, display: SANS, serif: SANS, radiusXs: '6px', radiusCtl: '8px', radiusSm: '6px', radiusMd: '10px', radiusLg: '14px', headWeight: 700 },
  board: { sans: SANS, display: SANS, serif: SANS, radiusXs: '4px', radiusCtl: '6px', radiusSm: '6px', radiusMd: '8px', radiusLg: '10px', headWeight: 800 },
  paper: { sans: SANS, display: SERIF, serif: SERIF, radiusXs: '3px', radiusCtl: '4px', radiusSm: '4px', radiusMd: '6px', radiusLg: '8px', headWeight: 600 },
  ink: { sans: SANS, display: SANS, serif: SANS, radiusXs: '0px', radiusCtl: '0px', radiusSm: '0px', radiusMd: '0px', radiusLg: '0px', headWeight: 800 },
  harbour: { sans: ATKINSON, display: ATKINSON, serif: ATKINSON, radiusXs: '8px', radiusCtl: '12px', radiusSm: '10px', radiusMd: '16px', radiusLg: '22px', headWeight: 700 },
  blueprint: { sans: SANS, display: SANS, serif: SANS, radiusXs: '2px', radiusCtl: '3px', radiusSm: '2px', radiusMd: '4px', radiusLg: '6px', headWeight: 700 },
  chalk: { sans: SANS, display: SERIF, serif: SANS, radiusXs: '4px', radiusCtl: '6px', radiusSm: '6px', radiusMd: '8px', radiusLg: '12px', headWeight: 600 },
  citrus: { sans: SANS, display: SANS, serif: SANS, radiusXs: '8px', radiusCtl: '12px', radiusSm: '12px', radiusMd: '18px', radiusLg: '24px', headWeight: 800 }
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
 * Whether the top bar is a dark band of its own (Board, Ink, Harbour by day) rather than part of
 * the page. Everything on a band turns light, so a new theme gets a readable header without a
 * stylesheet rule naming it.
 */
export function isHeadBand(p: Palette): boolean {
  const same = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();
  return hexLuminance(p.head) < 0.2 && hexLuminance(p.headInk) > 0.5 && !same(p.head, p.bg) && !same(p.head, p.surface);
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
    `--focus:${p.accent}`
  ].join(';');
}

/**
 * The mastery colours of Notebook: ballpoint blue filling in. Attempted is a grey outline, Familiar half
 * filled in light blue, Proficient solid blue, Mastered deep ink blue (with a crown), plus the pale
 * quiz / unit-test tile. The other themes have their own ramps in MASTERY_RAMPS.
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
  /** The check or crown drawn on the filled Proficient and Mastered tiles. */
  mark: string;
}

export const MASTERY_RAMP_LIGHT: MasteryRamp = {
  mastered: '#1b2d7a',
  proficient: '#3d63d6',
  familiar: '#7d98e0',
  attempted: '#8e98ab',
  notStarted: '#c2c8d3',
  quiz: '#eef1f6',
  test: '#586174',
  mark: '#ffffff'
};

export const MASTERY_RAMP_DARK: MasteryRamp = {
  mastered: '#b4c4ff',
  proficient: '#7192f2',
  familiar: '#4b64b3',
  attempted: '#7d879b',
  notStarted: '#3b4354',
  quiz: '#232a38',
  test: '#b6bfd0',
  mark: '#11141b'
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
    `--mastery-test:${r.test}`,
    `--mastery-mark:${r.mark}`
  ].join(';');
}

const ramp = (mastered: string, proficient: string, familiar: string, attempted: string, notStarted: string, quiz: string, test: string, mark: string): MasteryRamp =>
  ({ mastered, proficient, familiar, attempted, notStarted, quiz, test, mark });

/**
 * Each theme fills its squares in its own ink: ballpoint blue in Notebook, felt green on the Board,
 * oxblood in Paper, black in Ink, and sea-green in Harbour. From empty to Proficient a square gets
 * darker (in dark mode, brighter); Mastered is the darkest step everywhere except Harbour, where it
 * turns brass, and it always carries the crown.
 */
export const MASTERY_RAMPS: Record<ColorTheme, { light: MasteryRamp; dark: MasteryRamp }> = {
  default: { light: MASTERY_RAMP_LIGHT, dark: MASTERY_RAMP_DARK },
  board: {
    light: ramp('#2c5418', '#5b9632', '#a5c97f', '#99948a', '#cfcbbf', '#e9e7df', '#5f5b54', '#ffffff'),
    dark: ramp('#b8e48c', '#81b64c', '#4f6e31', '#8b8883', '#4a4743', '#3a3835', '#bab9b8', '#1f1e1b')
  },
  paper: {
    light: ramp('#5e1a13', '#9c4133', '#d39a86', '#a39684', '#d6cbb8', '#ece4d4', '#695f54', '#ffffff'),
    dark: ramp('#f6cdbd', '#e3967f', '#8d5444', '#8c8170', '#4a4238', '#2e2923', '#ab9f8d', '#1b1814')
  },
  ink: {
    light: ramp('#000000', '#454545', '#85857f', '#aaaaa6', '#d0d0cc', '#ececea', '#5a5a57', '#ffffff'),
    dark: ramp('#ffffff', '#bdbdb9', '#6d6d69', '#7a7a76', '#3a3a3a', '#232323', '#a5a5a1', '#0e0e0e')
  },
  harbour: {
    light: ramp('#a8761a', '#0d5c6b', '#6ea4af', '#8aa0a7', '#c4d3d6', '#e2ecee', '#4b626b', '#ffffff'),
    dark: ramp('#e5b55c', '#4fb3c4', '#2f6a76', '#7b939a', '#2c4650', '#1a3039', '#97adb4', '#0c1a20')
  },
  blueprint: {
    light: ramp('#7a1d0c', '#c2411f', '#eba08a', '#93a1b5', '#c7d1de', '#e6edf5', '#4a5a72', '#ffffff'),
    dark: ramp('#ffd2bd', '#ff9a72', '#9c4a33', '#7d8fa8', '#2c4a70', '#163660', '#a3b8d2', '#0b2340')
  },
  chalk: {
    light: ramp('#0b3d2b', '#1f7a56', '#8cc4ab', '#959e98', '#cdd3cd', '#e9ece6', '#55605a', '#ffffff'),
    dark: ramp('#fff1b8', '#f3d36b', '#8c7a35', '#87938c', '#3d4c46', '#2c3b35', '#aab6af', '#1e2a26')
  },
  citrus: {
    light: ramp('#7a2e02', '#d4600f', '#f4b47e', '#a8968a', '#e5d6c6', '#fbefe2', '#6b5848', '#ffffff'),
    dark: ramp('#ffd9b8', '#ff9f5a', '#94532a', '#8f7d6e', '#4a3a2e', '#33271e', '#bca896', '#1c1510')
  }
};

/**
 * CSS for every theme and both schemes. Injected once by App.svelte.
 * `data-theme` is light | dark | system; `data-color-theme` is one of COLOR_THEMES.
 */
export function themeCss(): string {
  const parts: string[] = [];
  // Before a theme is known (first paint) the Notebook squares apply.
  parts.push(`:root{${rampDeclarations(MASTERY_RAMP_LIGHT)}}`);
  parts.push(`:root[data-theme='dark']{${rampDeclarations(MASTERY_RAMP_DARK)}}`);
  parts.push(`@media (prefers-color-scheme: dark){:root[data-theme='system']{${rampDeclarations(MASTERY_RAMP_DARK)}}}`);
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
