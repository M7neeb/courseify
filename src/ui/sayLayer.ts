// "Tap a word": in a language course, the foreign stretches of its text can be tapped to hear them.
// Works on rendered Markdown inside an element with data-voice="de-DE"; SayLine does the same for
// single lines. A second tap on the same words says them slowly.

import { sayRuns } from '../core/say.ts';
import { canSpeak, deviceSpeaks, hush, sayAgainSlower, voice } from './voice.svelte.ts';

const LINES = 'p, li, td, th, dt, dd, h1, h2, h3, h4, h5, h6';
const SCOPE = '[data-voice] .prose, .prose[data-voice], [data-voice] .cf-sheet-lesson, [data-voice] .cf-sheet-terms';
const SKIP = 'button:not(.cf-term), code, pre, a, .katex, .cf-diagram, .cf-drawing, .cf-say, input, textarea, select';

/** Marks one line. Its runs are found over the whole line, so a bold word inside a sentence says the sentence. */
function markLine(line: HTMLElement, lang: string): void {
  if (line.querySelector('.cf-say')) return;
  const nodes: { node: Text; at: number }[] = [];
  let text = '';
  const walker = document.createTreeWalker(line, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode() as Text | null; n; n = walker.nextNode() as Text | null) {
    // A list inside a list item is a line of its own.
    if (n.parentElement?.closest(LINES) !== line) continue;
    if (n.parentElement.closest(SKIP)) {
      text += '\n'.repeat(n.data.length);
      continue;
    }
    nodes.push({ node: n, at: text.length });
    text += n.data;
  }
  const runs = sayRuns(text);
  if (runs.length === 0) return;
  const named = new Set<number>();
  for (const { node, at } of nodes) {
    const parts: (string | HTMLElement)[] = [];
    let last = 0;
    runs.forEach((run, i) => {
      const from = Math.max(run.start - at, 0);
      const to = Math.min(run.end - at, node.data.length);
      if (from >= to) return;
      if (from > last) parts.push(node.data.slice(last, from));
      const span = document.createElement('span');
      span.className = 'cf-say';
      span.lang = lang;
      span.dataset.say = run.say;
      span.dataset.voice = lang;
      span.textContent = node.data.slice(from, to);
      // One stop for the keyboard per sentence, however many pieces bold type cuts it into.
      if (!named.has(i)) {
        named.add(i);
        span.setAttribute('role', 'button');
        span.tabIndex = 0;
      }
      parts.push(span);
      last = to;
    });
    if (parts.length === 0) continue;
    if (last < node.data.length) parts.push(node.data.slice(last));
    node.replaceWith(...parts);
  }
}

function scan(): void {
  if (!canSpeak()) return;
  for (const prose of document.querySelectorAll<HTMLElement>(SCOPE)) {
    // A card is a button itself and has its own speaker.
    if (prose.closest('button')) continue;
    const lang = prose.closest<HTMLElement>('[data-voice]')?.dataset.voice;
    if (!lang) continue;
    for (const line of prose.querySelectorAll<HTMLElement>(LINES)) if (!line.classList.contains('cf-say')) markLine(line, lang);
  }
}

const ID = 'tapped';

function tap(el: HTMLElement): void {
  const { say, voice: lang } = el.dataset;
  if (!say || !lang) return;
  for (const old of document.querySelectorAll('.cf-say.speaking')) old.classList.remove('speaking');
  sayAgainSlower(ID, lang, say);
  // Every piece of the sentence lights up while it is said.
  const line = el.closest(LINES) ?? el.parentElement;
  const pieces = [...(line?.querySelectorAll<HTMLElement>('.cf-say') ?? [el])].filter((p) => p.dataset.say === say);
  for (const p of pieces) p.classList.add('speaking');
  const wait = setInterval(() => {
    if (voice.id === ID && el.isConnected) return;
    clearInterval(wait);
    for (const p of pieces) if (!(voice.id === ID && p.isConnected)) p.classList.remove('speaking');
  }, 150);
}

/** Watches course text for foreign words. Call once at start-up. */
export function watchSay(): void {
  if (typeof MutationObserver === 'undefined') return;
  // Safari fills its list of voices only after it was asked once.
  if (deviceSpeaks()) window.speechSynthesis.getVoices();
  let queued = false;
  const queue = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      scan();
    });
  };
  new MutationObserver(queue).observe(document.body, { childList: true, subtree: true, characterData: true });
  const target = (event: Event) => (event.target as HTMLElement | null)?.closest<HTMLElement>('.cf-say');
  document.addEventListener('click', (event) => {
    const el = target(event);
    // Selecting text to copy it is not a tap.
    if (el && (window.getSelection()?.toString() ?? '') === '') tap(el);
  });
  document.addEventListener('keydown', (event) => {
    const el = target(event);
    if (!el || (event.key !== 'Enter' && event.key !== ' ')) return;
    event.preventDefault();
    event.stopPropagation();
    tap(el);
  }, true);
  window.addEventListener('hashchange', () => hush());
  queue();
}
