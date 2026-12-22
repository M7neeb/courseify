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
  /** The main button, where it is not the accent. */
  cta: string;
  ctaInk: string;
  /** The theme's other colour, for headings and ornament. */
  second: string;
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
const BARLOW_NARROW = `'Barlow Semi Condensed', 'Barlow', ${SANS}`;
const LEXEND = `'Lexend', ${SANS}`;
const GABARITO = `'Gabarito', ${SANS}`;
const ATKINSON = "'Atkinson Hyperlegible', 'Source Sans 3', system-ui, -apple-system, Arial, sans-serif";

export const PALETTES: Record<ColorTheme, { light: Palette; dark: Palette }> = {
  // Notebook: an exercise book. White pages with blue rules, a red margin, ballpoint blue and a yellow
  // highlighter.
  default: {
    light: {
      bg: '#ffffff', surface: '#ffffff', ink: '#14203d', muted: '#55607a', line: '#cfdaf0', head: '#ffffff',
      headInk: '#14203d', accent: '#1d3fb8', accentInk: '#ffffff', accentSoft: '#e6edff', marker: '#ffe36e', second: '#d2293f',
      cta: '#1d3fb8', ctaInk: '#ffffff', good: '#1b6f3e', bad: '#b02a24', mark: '#ffe08a', markInk: '#3b2e00'
    },
    dark: {
      bg: '#101a33', surface: '#17233f', ink: '#edf1fb', muted: '#a6b3cf', line: '#2d3d64', head: '#101a33',
      headInk: '#edf1fb', accent: '#8bbcff', accentInk: '#071a3d', accentSoft: '#243860', marker: '#7a6612', second: '#ff7d8a',
      cta: '#8bbcff', ctaInk: '#071a3d', good: '#6bd49a', bad: '#ff9b92', mark: '#6b560f', markInk: '#ffeaa8'
    }
  },
  // Board: the Games area everywhere. Charcoal and felt-green at night, the light squares by day.
  board: {
    light: {
      bg: '#efeee6', surface: '#ffffff', ink: '#262421', muted: '#5f5b54', line: '#dad7cb',
      head: '#262421', headInk: '#ffffff', accent: '#45752a', accentInk: '#ffffff', accentSoft: '#e4eed8', marker: '#d9e8b8', cta: '#45752a', ctaInk: '#ffffff', second: '#45752a', good: '#1f7a45', bad: '#b3372f', mark: '#ffe08a', markInk: '#3b2e00'
    },
    dark: {
      bg: '#302e2b', surface: '#262522', ink: '#ffffff', muted: '#bab9b8', line: '#45423e',
      head: '#1f1e1b', headInk: '#ffffff', accent: '#81b64c', accentInk: '#152209', accentSoft: '#33402a', marker: '#4b5f2f', cta: '#81b64c', ctaInk: '#152209', second: '#81b64c',
      good: '#81b64c', bad: '#f07a72', mark: '#5c4b14', markInk: '#ffeaa8'
    }
  },
  // Paper: a newspaper on salmon newsprint. Serif headlines, black rules, petrol links and claret.
  paper: {
    light: {
      bg: '#ffe7d8', surface: '#fff4ec', ink: '#221713', muted: '#6a5147', line: '#e3bfa9', head: '#ffe7d8',
      headInk: '#221713', accent: '#0a5763', accentInk: '#ffffff', accentSoft: '#f9d7c3', marker: '#ffc98a', second: '#96183a',
      cta: '#221713', ctaInk: '#fff4ec', good: '#17653a', bad: '#a5231d', mark: '#ffe08a', markInk: '#3b2e00'
    },
    dark: {
      bg: '#241a16', surface: '#2f231e', ink: '#ffeadd', muted: '#c9ab9b', line: '#4d3a31', head: '#241a16',
      headInk: '#ffeadd', accent: '#85d3d3', accentInk: '#06292b', accentSoft: '#3f3029', marker: '#704a1c', second: '#ff9db0',
      cta: '#ffeadd', ctaInk: '#241a16', good: '#6bd49a', bad: '#ff9b92', mark: '#6b560f', markInk: '#ffeaa8'
    }
  },
  // Ink: a Swiss poster. Black on white, one red, no boxes, very large headings.
  ink: {
    light: {
      bg: '#ffffff', surface: '#ffffff', ink: '#0a0a0a', muted: '#595959', line: '#d4d4d4', head: '#ffffff',
      headInk: '#0a0a0a', accent: '#cf1f0a', accentInk: '#ffffff', accentSoft: '#f3f3f3', marker: '#ffd0c8', second: '#cf1f0a',
      cta: '#0a0a0a', ctaInk: '#ffffff', good: '#1b6f3e', bad: '#b02a24', mark: '#ffe08a', markInk: '#3b2e00'
    },
    dark: {
      bg: '#000000', surface: '#0c0c0c', ink: '#ffffff', muted: '#a8a8a8', line: '#363636', head: '#000000',
      headInk: '#ffffff', accent: '#ff705a', accentInk: '#240600', accentSoft: '#1f1f1f', marker: '#6e1c10', second: '#ff705a',
      cta: '#ffffff', ctaInk: '#0a0a0a', good: '#6bd49a', bad: '#ff9b92', mark: '#6b560f', markInk: '#ffeaa8'
    }
  },
  // Harbour: signs on a quay. A petrol bar and rail, buoy yellow for the button that matters, and a
  // typeface made for reading at a distance.
  harbour: {
    light: {
      bg: '#eaf3f3', surface: '#ffffff', ink: '#08272f', muted: '#456067', line: '#bfd4d7', head: '#063a47',
      headInk: '#ffffff', accent: '#07596a', accentInk: '#ffffff', accentSoft: '#d3e9ed', marker: '#ffdf82', second: '#07596a',
      cta: '#ffc93c', ctaInk: '#1f1700', good: '#1b6f3e', bad: '#b02a24', mark: '#ffe08a', markInk: '#3b2e00'
    },
    dark: {
      bg: '#06222a', surface: '#0b2f39', ink: '#eaf5f5', muted: '#9dbcc2', line: '#1f4b57', head: '#04181e',
      headInk: '#eaf5f5', accent: '#ffd054', accentInk: '#221a00', accentSoft: '#16434e', marker: '#6b5410', second: '#7fd8e6',
      cta: '#ffd054', ctaInk: '#221a00', good: '#6bd49a', bad: '#ff9b92', mark: '#6b560f', markInk: '#ffeaa8'
    }
  },
  // Blueprint: a drawing in one ink. Every line and letter is the same blue on white; at night the
  // sheet itself is blue and the lines are white.
  blueprint: {
    light: {
      bg: '#f3f7ff', surface: '#ffffff', ink: '#0b2a78', muted: '#4059a0', line: '#a9c0ee', head: '#0b2a78',
      headInk: '#ffffff', accent: '#0b3fc0', accentInk: '#ffffff', accentSoft: '#dde8ff', marker: '#bcd2ff', second: '#0b3fc0',
      cta: '#0b3fc0', ctaInk: '#ffffff', good: '#1b6f3e', bad: '#b02a24', mark: '#ffe08a', markInk: '#3b2e00'
    },
    dark: {
      bg: '#0d3a8a', surface: '#12449b', ink: '#ffffff', muted: '#c3d6fb', line: '#4b79cf', head: '#0a2d6e',
      headInk: '#ffffff', accent: '#d6e4ff', accentInk: '#0a2a66', accentSoft: '#2458b4', marker: '#2a5cb8', second: '#ffffff',
      cta: '#ffffff', ctaInk: '#0a2a66', good: '#93f2bd', bad: '#ffc2ba', mark: '#6b560f', markInk: '#ffeaa8'
    }
  },
  // Chalk: the school blackboard. Green slate with white, yellow and pink chalk; by day a mint page
  // under a slate bar.
  chalk: {
    light: {
      bg: '#def0e4', surface: '#f7fcf8', ink: '#10291f', muted: '#456056', line: '#aed0bb', head: '#14392c',
      headInk: '#f7f5e6', accent: '#0d5a3f', accentInk: '#ffffff', accentSoft: '#c5e5d1', marker: '#ffe66d', second: '#a01f56',
      cta: '#0d5a3f', ctaInk: '#ffffff', good: '#17653a', bad: '#a5231d', mark: '#ffe08a', markInk: '#3b2e00'
    },
    dark: {
      bg: '#17392c', surface: '#1e4536', ink: '#f7f5e6', muted: '#b5cbbd', line: '#3a6552', head: '#0f271e',
      headInk: '#f7f5e6', accent: '#ffe27a', accentInk: '#2a2200', accentSoft: '#2d5843', marker: '#6b5f22', second: '#ffb3cb',
      cta: '#ffe27a', ctaInk: '#2a2200', good: '#8fe6b4', bad: '#ffb0a6', mark: '#6b560f', markInk: '#ffeaa8'
    }
  },
  // Citrus: a fruit market. Lemon pages, a tangerine bar and button, leaf green for links, round and
  // loud headings.
  citrus: {
    light: {
      bg: '#ffedaa', surface: '#fffbe9', ink: '#2a1c05', muted: '#675012', line: '#e0c052', head: '#ff8f33',
      headInk: '#2a1200', accent: '#0f5735', accentInk: '#ffffff', accentSoft: '#fbe187', marker: '#ffb84d', second: '#a83400',
      cta: '#ff8f33', ctaInk: '#2a1200', good: '#17653a', bad: '#a5231d', mark: '#ffc65c', markInk: '#3b2e00'
    },
    dark: {
      bg: '#2b1503', surface: '#3a2009', ink: '#fff2cf', muted: '#dcb98b', line: '#63401b', head: '#1c0d00',
      headInk: '#fff2cf', accent: '#ffd447', accentInk: '#2b1a00', accentSoft: '#573514', marker: '#75480f', second: '#ff9a5c',
      cta: '#ff9a3d', ctaInk: '#2a1200', good: '#6bd49a', bad: '#ff9b92', mark: '#6b560f', markInk: '#ffeaa8'
    }
  }
};

export const FEELS: Record<ColorTheme, Feel> = {
  default: { sans: HANKEN, display: HANKEN, serif: HANKEN, radiusXs: '3px', radiusCtl: '4px', radiusSm: '3px', radiusMd: '4px', radiusLg: '4px', headWeight: 700 },
  board: { sans: SANS, display: SANS, serif: SANS, radiusXs: '4px', radiusCtl: '6px', radiusSm: '6px', radiusMd: '8px', radiusLg: '10px', headWeight: 800 },
  paper: { sans: SANS, display: SERIF, serif: SERIF, radiusXs: '0px', radiusCtl: '2px', radiusSm: '0px', radiusMd: '0px', radiusLg: '0px', headWeight: 700 },
  ink: { sans: ARCHIVO, display: ARCHIVO, serif: ARCHIVO, radiusXs: '0px', radiusCtl: '0px', radiusSm: '0px', radiusMd: '0px', radiusLg: '0px', headWeight: 800 },
  harbour: { sans: ATKINSON, display: ATKINSON, serif: ATKINSON, radiusXs: '4px', radiusCtl: '6px', radiusSm: '4px', radiusMd: '8px', radiusLg: '8px', headWeight: 700 },
  blueprint: { sans: BARLOW, display: BARLOW_NARROW, serif: BARLOW, radiusXs: '0px', radiusCtl: '1px', radiusSm: '0px', radiusMd: '0px', radiusLg: '0px', headWeight: 600 },
  chalk: { sans: LEXEND, display: LEXEND, serif: LEXEND, radiusXs: '6px', radiusCtl: '8px', radiusSm: '6px', radiusMd: '10px', radiusLg: '12px', headWeight: 600 },
  citrus: { sans: SANS, display: GABARITO, serif: SANS, radiusXs: '8px', radiusCtl: '14px', radiusSm: '10px', radiusMd: '18px', radiusLg: '22px', headWeight: 800 }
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
    `--second:${p.second}`,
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
 * claret in Paper, red and then black in Ink, petrol in Harbour. From empty to Proficient a square gets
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
    light: ramp('#5c0f24', '#96183a', '#d98f8f', '#a5897b', '#dcc0b0', '#f4dccd', '#6a5147', '#ffffff'),
    dark: ramp('#ffd3dc', '#ff9db0', '#94505f', '#a08679', '#57433a', '#3c2d27', '#c9ab9b', '#241a16')
  },
  ink: {
    light: ramp('#000000', '#cf1f0a', '#f2a194', '#9a9a9a', '#d0d0d0', '#efefef', '#595959', '#ffffff'),
    dark: ramp('#ffffff', '#ff705a', '#8a3a2e', '#7d7d7d', '#3a3a3a', '#1f1f1f', '#a8a8a8', '#0a0a0a')
  },
  harbour: {
    light: ramp('#8a5a00', '#07596a', '#6ba5b0', '#829aa1', '#c0d1d5', '#dfebed', '#456067', '#ffffff'),
    dark: ramp('#ffd054', '#4fb8ca', '#2f6c79', '#7b979e', '#284e59', '#133b46', '#9dbcc2', '#04181e')
  },
  blueprint: {
    light: ramp('#081f5c', '#0b3fc0', '#86a5ee', '#8a9cc6', '#c5d3f2', '#e6eeff', '#4059a0', '#ffffff'),
    dark: ramp('#ffffff', '#b5cdff', '#5f8ce0', '#8fabdf', '#2f5db5', '#1a4ea8', '#c3d6fb', '#0a2d6e')
  },
  chalk: {
    light: ramp('#083826', '#14784f', '#7fc29f', '#8fa398', '#bcd6c6', '#dcebe1', '#456056', '#ffffff'),
    dark: ramp('#fff3b8', '#ffe27a', '#988a45', '#8fa99b', '#38614f', '#2a5342', '#b5cbbd', '#0f271e')
  },
  citrus: {
    light: ramp('#0a3d25', '#1c7a4c', '#e59a35', '#a8925a', '#ecd48a', '#fbeeb8', '#675012', '#ffffff'),
    dark: ramp('#ffe891', '#ffb52e', '#a1601c', '#a58863', '#5a3a19', '#4a2b10', '#dcb98b', '#1c0d00')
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
