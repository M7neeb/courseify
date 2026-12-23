<script lang="ts">
  import { t } from '../../i18n/i18n.ts';
  import Plot from './Plot.svelte';
</script>

<section class="stack cf-calc cf-tool-page">
  <p class="cf-testplan-back"><a href="#/calc">{t('calc.title')}</a></p>
  <h1>{t('graph.plotter')}</h1>
  <Plot />
</section>
