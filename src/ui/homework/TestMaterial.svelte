<script lang="ts">
  // What there is to practise with for a test: a deck that comes with the app, drills, a worksheet.
  import { own } from '../../core/ownCardsStore.svelte.ts';
  import { app } from '../../core/state.svelte.ts';
  import { drillsForTest, readyFor, sheetFor } from '../../core/testMaterial.ts';
  import type { Task } from '../../core/types.ts';
  import NavIcon from '../NavIcon.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { task }: { task: Task } = $props();
  const lang = $derived(app.settings.uiLanguage === 'de' ? 'de' : 'en');
  const decks = $derived(
    readyFor(task).map((r) => {
      const mine = own.cards.find((c) => c.deck === r.de || c.deck === r.en)?.deck;
      return { id: r.id, name: r[lang], n: r.n, mine, href: mine === undefined ? `#/my-cards/ready/${r.id}` : `#/my-cards/learn/${encodeURIComponent(mine)}` };
    })
  );
  const drills = $derived(drillsForTest(task));
  const sheet = $derived(sheetFor(drills));
</script>

{#if decks.length + drills.length > 0}
  <section class="cf-homework-day" aria-labelledby="plan-material" data-testid="test-material">
    <h2 id="plan-material">{t('material.title')}</h2>
    <ul class="cf-deck-ways">
      {#each decks as d (d.id)}
        <li><a href={d.href}><NavIcon name="cards" size={24} /><span><strong>{d.name}</strong><span>{d.mine === undefined ? t('material.ready', { n: d.n }) : t('material.yours')}</span></span></a></li>
      {/each}
      {#each drills as id (id)}
        <li><a href="#/drills/{id}"><NavIcon name="exercise" size={24} /><span><strong>{t(`drill.${id}.name`)}</strong><span>{t(`drill.${id}.desc`)}</span></span></a></li>
      {/each}
      {#if sheet}
        <li><a href={sheet}><NavIcon name="article" size={24} /><span><strong>{t('worksheet.title')}</strong><span>{t('material.sheet')}</span></span></a></li>
      {/if}
    </ul>
  </section>
{/if}
