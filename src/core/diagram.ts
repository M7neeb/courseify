// Diagram blocks: an SVG picture the course writer draws (a circuit, a network, a labelled sketch).
// The writer colours it with palette words ("ink", "accent", ...) instead of fixed colours, and the
// app turns those words into the current theme's colours, so one diagram reads well in every theme,
// light or dark. A drawing with fixed colours is shown on white paper instead, as it was drawn.

import type { Block } from './types.ts';
import { pickLang, type Lang } from './localize.ts';

/** Palette word -> the theme colour it stands for. */
export const DIAGRAM_PALETTE: Record<string, string> = {
  ink: 'var(--ink)',
  muted: 'var(--muted)',
  accent: 'var(--accent)',
  soft: 'var(--accent-soft)',
  good: 'var(--good)',
  bad: 'var(--bad)',
  paper: 'var(--surface)',
  line: 'var(--line)'
};

const COLOUR_ATTRS = ['fill', 'stroke', 'stop-color', 'color'];
const WORDS = Object.keys(DIAGRAM_PALETTE).join('|');
const USES_PALETTE = new RegExp(`\\s(?:${COLOUR_ATTRS.join('|')})\\s*=\\s*["'](?:${WORDS})["']`, 'i');

/** Longest SVG text a diagram may hold; larger drawings are not shown (and the validator says so). */
export const DIAGRAM_MAX_CHARS = 60_000;

/** True when the drawing is coloured with palette words, so it can follow the theme. */
export function usesPalette(svg: string): boolean {
  return USES_PALETTE.test(svg);
}

/**
 * Turns palette words in colour attributes into theme colours. An attribute cannot hold a CSS
 * variable, so each one moves into the element's style, after anything already there.
 */
export function themeDiagramColours(svg: string): string {
  return svg.replace(/<([a-zA-Z][\w:-]*)(\s[^<>]*?)?(\/?)>/g, (tag, name: string, rawAttrs: string | undefined, selfClose: string) => {
    if (!rawAttrs) return tag;
    const styles: string[] = [];
    let attrs = rawAttrs.replace(/\s([\w:-]+)\s*=\s*(["'])(.*?)\2/g, (whole, attr: string, _q: string, value: string) => {
      const colour = DIAGRAM_PALETTE[value.trim().toLowerCase()];
      if (!COLOUR_ATTRS.includes(attr.toLowerCase()) || !colour) return whole;
      styles.push(`${attr.toLowerCase()}:${colour}`);
      return '';
    });
    if (styles.length === 0) return tag;
    const style = styles.join(';');
    if (/\sstyle\s*=\s*(["'])/.test(attrs)) {
      attrs = attrs.replace(/\sstyle\s*=\s*(["'])(.*?)\1/, (_m, q: string, existing: string) => ` style=${q}${existing.replace(/;?\s*$/, ';')}${style}${q}`);
    } else {
      attrs += ` style="${style}"`;
    }
    return `<${name}${attrs}${selfClose}>`;
  });
}

export interface ResolvedDiagram {
  svg: string;
  alt: string;
  caption: string;
}

/** A diagram's drawing, description and caption in the chosen language, with fallbacks. */
export function resolveDiagram(block: Block, lang: Lang): ResolvedDiagram {
  const entry = pickLang(block.i18n, lang);
  const text = (key: string): string => {
    const own = entry?.[key];
    if (typeof own === 'string' && own.trim() !== '') return own;
    const base = (block as Record<string, unknown>)[key];
    return typeof base === 'string' ? base : '';
  };
  const caption = text('caption');
  // Every picture needs words for people who cannot see it: the caption or the title stands in.
  const alt = text('alt').trim() || caption.trim() || text('title').trim();
  return { svg: text('svg'), alt, caption };
}
