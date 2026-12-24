<script lang="ts" module>
  import type { ToolShelf } from '../../core/calc/way.ts';
  /** The subject that was open, for the way back from a tool. */
  let last: ToolShelf | '' = '';
</script>

<script lang="ts">
  // The calculator, and next to it the tools that show the way: one for each kind of task.
  import { searchTools, TOOLS, TOOL_SHELVES } from '../../core/calc/tools.ts';
  import { app } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import Pad from './Pad.svelte';
  import ToolRow from './ToolRow.svelte';

  const lang = $derived(app.settings.uiLanguage);
  let query = $state('');
  let only = $state(last);
  $effect(() => void (last = only));
  const found = $derived(searchTools(query, lang));
  const plot = $derived({ name: t('graph.plotter'), about: t('calc.plotAbout') });
  const plotFits = $derived(query.trim().toLocaleLowerCase().split(/\s+/).every((w) => `${plot.name} ${plot.about} graph plot`.toLocaleLowerCase().includes(w)));
</script>

<section class="stack cf-calc">
  <div class="page-head"><div class="page-title-group"><h1>{t('calc.title')}</h1></div></div>
  <div class="cf-calc-cols">
    <Pad />
    <div class="cf-calc-tools">
      <h2>{t('calc.withWay')}</h2>
      <p class="cf-muted">{t('calc.withWayText')}</p>
      <label class="library-search"><span class="sr-only">{t('calc.search')}</span><input type="search" bind:value={query} placeholder={t('calc.search')} /></label>
      {#if query.trim()}
        {#if found.length > 0 || plotFits}
          <ul>{#if plotFits}<ToolRow href="#/calc/plot" sign="f(x)" name={plot.name} about={plot.about} />{/if}{#each found as tool (tool.id)}<ToolRow href="#/calc/{tool.id}" sign={tool.sign} name={tool[lang]} about={tool.about[lang]} />{/each}</ul>
        {:else}<p role="status">{t('calc.none')}</p>{/if}
      {:else}
        <div class="cf-note-filter" role="group" aria-label={t('formulas.subjects')}>
          <button type="button" aria-pressed={only === ''} onclick={() => (only = '')}>{t('snotes.all')}</button>
          {#each TOOL_SHELVES as s (s)}<button type="button" aria-pressed={only === s} onclick={() => (only = only === s ? '' : s)}>{t(`formulas.shelf.${s}`)}</button>{/each}
        </div>
        {#each TOOL_SHELVES.filter((s) => !only || s === only) as shelf (shelf)}
          <section aria-labelledby="calc-{shelf}">
            <h3 id="calc-{shelf}">{t(`formulas.shelf.${shelf}`)}</h3>
            <ul>
              {#if shelf === 'maths'}<ToolRow href="#/calc/plot" sign="f(x)" name={plot.name} about={plot.about} />{/if}
              {#each TOOLS.filter((x) => x.shelf === shelf) as tool (tool.id)}<ToolRow href="#/calc/{tool.id}" sign={tool.sign} name={tool[lang]} about={tool.about[lang]} />{/each}
            </ul>
          </section>
        {/each}
      {/if}
      <p class="cf-calc-more"><a href="#/formulas">{t('calc.formulas')}</a></p>
    </div>
  </div>
</section>
