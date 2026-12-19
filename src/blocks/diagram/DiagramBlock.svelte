<script lang="ts">
  // A diagram the course writer drew as SVG. Palette words become theme colours; a drawing with
  // fixed colours sits on white paper. A drawing that is missing, too big or broken shows its
  // description instead, so the lesson never has a hole in it.
  import { tick } from 'svelte';
  import type { Block, BlockContext } from '../../core/types.ts';
  import { DIAGRAM_MAX_CHARS, resolveDiagram, themeDiagramColours, usesPalette } from '../../core/diagram.ts';
  import { sanitizeSvg } from '../../core/markdown.ts';
  import { t } from '../../i18n/i18n.ts';

  let { block, ctx }: { block: Block; ctx: BlockContext } = $props();

  const diagram = $derived(resolveDiagram(block, ctx.explanationLanguage));
  const themed = $derived(usesPalette(diagram.svg));
  const drawing = $derived.by(() => {
    const raw = diagram.svg.trim();
    if (raw === '' || raw.length > DIAGRAM_MAX_CHARS || !/<svg[\s>]/i.test(raw)) return '';
    const clean = sanitizeSvg(themed ? themeDiagramColours(raw) : raw);
    return /<svg[\s>]/i.test(clean) ? clean : '';
  });
  const label = $derived(diagram.alt || t('diagram.untitled'));

  let dialog = $state<HTMLDialogElement>();
  // The large copy is only in the page while it is open, so ids inside the drawing stay unique.
  let enlarged = $state(false);

  async function enlarge() {
    enlarged = true;
    await tick();
    dialog?.showModal();
  }
</script>

<figure class="block cf-diagram" class:themed class:paper={!themed}>
  {#if drawing}
    <button type="button" class="cf-diagram-pic" onclick={enlarge} aria-label={t('diagram.enlarge', { what: label })}>
      <span class="cf-diagram-svg" role="img" aria-label={label}>{@html drawing}</span>
    </button>
    {#if diagram.caption}<figcaption>{diagram.caption}</figcaption>{/if}
    <dialog class="cf-diagram-dialog" bind:this={dialog} aria-label={label} onclose={() => (enlarged = false)} onclick={(e) => { if (e.target === dialog) dialog?.close(); }}>
      {#if enlarged}
        <div class="cf-diagram-dialog-body" class:themed class:paper={!themed}>
          <span class="cf-diagram-svg" role="img" aria-label={label}>{@html drawing}</span>
          {#if diagram.caption}<p class="cf-small">{diagram.caption}</p>{/if}
          <button type="button" class="cf-btn cf-btn-secondary" onclick={() => dialog?.close()}>{t('diagram.close')}</button>
        </div>
      {/if}
    </dialog>
  {:else}
    <div class="cf-media-fallback" role="note">
      <p class="cf-media-fallback-title">{t('diagram.missing')}</p>
      {#if diagram.alt}<p>{diagram.alt}</p>{/if}
      {#if diagram.caption && diagram.caption !== diagram.alt}<p class="cf-small cf-muted">{diagram.caption}</p>{/if}
    </div>
  {/if}
</figure>
