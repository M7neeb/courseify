import { marked, type TokenizerAndRendererExtension } from 'marked';
import DOMPurify from 'dompurify';
import katex from 'katex';
import { mostlyRightToLeft } from './direction.ts';

marked.setOptions({ gfm: true, breaks: false });

/** A formula as HTML (with MathML for screen readers); a broken formula shows as red source text. */
export function renderTex(tex: string, display: boolean): string {
  return katex.renderToString(tex, { displayMode: display, throwOnError: false, output: 'htmlAndMathml', strict: false, trust: false });
}

// Formulas: $$ ... $$ (or \[ ... \]) on their own lines, $ ... $ (or \( ... \)) inside text. An
// inline $ must hug its formula ("$U = R \cdot I$") and may not be followed by a digit, so prices
// like "$5 and $10" stay text.
const mathBlock: TokenizerAndRendererExtension = {
  name: 'mathBlock',
  level: 'block',
  start(src: string) {
    const i = src.search(/\$\$|\\\[/);
    return i < 0 ? undefined : i;
  },
  tokenizer(src: string) {
    const m = /^\$\$([\s\S]+?)\$\$[ \t]*(?:\n|$)/.exec(src) ?? /^\\\[([\s\S]+?)\\\][ \t]*(?:\n|$)/.exec(src);
    if (m) return { type: 'mathBlock', raw: m[0], text: (m[1] ?? '').trim() };
    return undefined;
  },
  renderer(token) {
    return `<div class="cf-math">${renderTex(String(token.text), true)}</div>\n`;
  }
};

const mathInline: TokenizerAndRendererExtension = {
  name: 'mathInline',
  level: 'inline',
  start(src: string) {
    const i = src.search(/\$|\\\(/);
    return i < 0 ? undefined : i;
  },
  tokenizer(src: string) {
    const display = /^\$\$(?!\s)([^$]+?)(?<!\s)\$\$/.exec(src);
    if (display) return { type: 'mathInline', raw: display[0], text: display[1], display: true };
    const m = /^\$(?![\s$])([^$\n]+?)(?<![\s\\])\$(?!\d)/.exec(src) ?? /^\\\(([\s\S]+?)\\\)/.exec(src);
    if (m) return { type: 'mathInline', raw: m[0], text: m[1], display: false };
    return undefined;
  },
  renderer(token) {
    return renderTex(String(token.text), token.display === true);
  }
};

marked.use({ extensions: [mathBlock, mathInline] });

// A block written mostly in a right-to-left script (an Urdu course) is set right to left, so its
// bullets, quote bar and table columns move too; a German example line inside it keeps left to right.
// Rows of a list, quote or table follow their parent.
const OWN_DIRECTION = new Set(['P', 'UL', 'OL', 'DL', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'TABLE']);
const SETS_DIRECTION = new Set(['LI', 'BLOCKQUOTE', 'DD', 'DT', 'TD', 'TH']);
// Course text is untrusted input (a generated file, or one someone shared), so it is never trusted as HTML.
DOMPurify.addHook('afterSanitizeAttributes', (node) => {
  if (node.tagName === 'A') {
    node.setAttribute('target', '_blank');
    node.setAttribute('rel', 'noopener noreferrer');
  }
  if (OWN_DIRECTION.has(node.tagName) && !SETS_DIRECTION.has(node.parentElement?.tagName ?? '') && !node.hasAttribute('dir') && mostlyRightToLeft(node.textContent ?? '')) {
    node.setAttribute('dir', 'rtl');
  }
});

/** Inline SVG from a course (a diagram for a hotspot question): drawing elements only, no scripts or links out. */
export function sanitizeSvg(svg: string): string {
  return DOMPurify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['a', 'foreignObject', 'image', 'use'] });
}

/** An answer from a chatbot: no pictures, frames or styles, so nothing in it can fetch an address by itself. */
export function renderReply(md: string): string {
  const html = marked.parse(md, { async: false }) as string;
  const box = document.createElement('div');
  box.append(
    DOMPurify.sanitize(html, {
      USE_PROFILES: { html: true, mathMl: true, svg: true },
      FORBID_TAGS: ['img', 'image', 'picture', 'source', 'video', 'audio', 'input', 'button', 'form', 'textarea', 'select', 'style', 'use'],
      FORBID_ATTR: ['srcset', 'background', 'poster', 'id'],
      RETURN_DOM_FRAGMENT: true
    })
  );
  // Formulas are laid out with plain lengths. Anything with a bracket or an escape could be an address.
  for (const el of box.querySelectorAll('[style]')) if (/[(\\]/.test(el.getAttribute('style') ?? '')) el.removeAttribute('style');
  return box.innerHTML;
}

export function renderMarkdown(md: string): string {
  const html = marked.parse(md, { async: false }) as string;
  // Formulas bring MathML and small SVG pieces (roots, arrows), so those profiles are allowed too.
  return DOMPurify.sanitize(html, { USE_PROFILES: { html: true, mathMl: true, svg: true } });
}
