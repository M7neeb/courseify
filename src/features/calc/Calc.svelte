<script lang="ts">
  // The calculator, and next to it the tools that show the way: one for each kind of task.
  import { TOOLS, TOOL_SHELVES } from '../../core/calc/tools.ts';
  import { app } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import Pad from './Pad.svelte';
  import ToolRow from './ToolRow.svelte';

  const lang = $derived(app.settings.uiLanguage);
</script>

<section class="stack cf-calc">
  <div class="page-head"><div class="page-title-group"><h1>{t('calc.title')}</h1></div></div>
  <div class="cf-calc-cols">
    <Pad />
    <div class="cf-calc-tools">
      <h2>{t('calc.withWay')}</h2>
      <p class="cf-muted">{t('calc.withWayText')}</p>
      {#each TOOL_SHELVES as shelf (shelf)}
        <section aria-labelledby="calc-{shelf}">
          <h3 id="calc-{shelf}">{t(`formulas.shelf.${shelf}`)}</h3>
          <ul>
            {#each TOOLS.filter((x) => x.shelf === shelf) as tool (tool.id)}<ToolRow href="#/calc/{tool.id}" sign={tool.sign} name={tool[lang]} about={tool.about[lang]} />{/each}
            {#if shelf === 'maths'}<ToolRow href="#/calc/plot" sign="f(x)" name={t('graph.plotter')} about={t('calc.plotAbout')} />{/if}
          </ul>
        </section>
      {/each}
      <p class="cf-calc-more"><a href="#/formulas">{t('calc.formulas')}</a></p>
    </div>
  </div>
</section>
