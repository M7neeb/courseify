<script lang="ts">
  // One line of course text that is not full Markdown (an explanation, a hint, a pair): bold,
  // code and formulas are set, and in a language course its foreign words can be tapped to hear them.
  import { renderTex } from '../core/markdown.ts';
  import { lineParts, sayRuns } from '../core/say.ts';
  import { canSpeak } from './voice.svelte.ts';

  let { text, lang }: { text: string; lang?: string | null } = $props();

  interface Bit {
    text: string;
    say?: string;
  }

  // The runs are found in the whole line, so a bold word inside a sentence says the sentence.
  const parts = $derived.by(() => {
    const pieces = lineParts(text);
    const runs = lang && canSpeak() ? sayRuns(pieces.map((p) => (p.code || p.tex ? ' '.repeat(p.text.length) : p.text)).join('')) : [];
    let at = 0;
    return pieces.map((p) => {
      const from = at;
      const to = (at += p.text.length);
      const bits: Bit[] = [];
      let last = from;
      for (const r of runs) {
        const a = Math.max(r.start, from);
        const b = Math.min(r.end, to);
        if (a >= b) continue;
        if (a > last) bits.push({ text: p.text.slice(last - from, a - from) });
        bits.push({ text: p.text.slice(a - from, b - from), say: r.say });
        last = b;
      }
      if (last < to) bits.push({ text: p.text.slice(last - from) });
      return { ...p, bits };
    });
  });
</script>

{#snippet inner(bits: Bit[])}{#each bits as bit, i (i)}{#if bit.say}<span class="cf-say" role="button" tabindex="0" lang={lang} data-say={bit.say} data-voice={lang}>{bit.text}</span>{:else}{bit.text}{/if}{/each}{/snippet}
{#each parts as part, i (i)}{#if part.tex}{@html renderTex(part.text, part.tex === 'display')}{:else if part.code}<code>{part.text}</code>{:else if part.bold}<strong>{@render inner(part.bits)}</strong>{:else}{@render inner(part.bits)}{/if}{/each}
