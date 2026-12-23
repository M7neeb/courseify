<script lang="ts">
  // The formulas a test needs, as links into the collection.
  import { formulasFor } from '../core/formulas/find.ts';
  import { formulaTex, mainOf } from '../core/formulas/formula.ts';
  import { app } from '../core/state.svelte.ts';
  import Tex from './Tex.svelte';
  import { t } from '../i18n/i18n.ts';

  let { subject, topics }: { subject: string; topics: readonly string[] } = $props();
  const list = $derived(formulasFor(subject, topics));
  const lang = $derived(app.settings.uiLanguage);
</script>

{#if list.length > 0}
  <details class="cf-rate-units cf-formulas-for">
    <summary>{t(list.length === 1 ? 'formulas.forThisOne' : 'formulas.forThis', { n: list.length })}</summary>
    <ul class="cf-formula-list">{#each list as f (f.id)}<li class="cf-formula-row"><a href="#/formulas/{f.id}"><span class="cf-formula-name">{f[lang]}</span><span class="cf-formula-tex"><Tex tex={formulaTex(f, mainOf(f), lang)} tall /></span></a></li>{/each}</ul>
  </details>
{/if}
