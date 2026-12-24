<script lang="ts">
  // Says that topics were found for a test, until some were picked.
  import type { Task } from '../../core/types.ts';
  import { openFinds } from './scope.ts';
  import { t } from '../../i18n/i18n.ts';

  let { task }: { task: Task } = $props();
  const found = $derived(openFinds(task));
  const said = $derived(found.filter((x) => x.sure === 'said').length);
</script>

{#if found.length > 0}
  <section class="cf-finds-card" aria-labelledby="scope-card" data-testid="scope-card">
    <h2 id="scope-card">{t('scope.title')}</h2>
    <p>{t('scope.card', { n: found.length })}{#if said > 0}{' '}{t(said === 1 ? 'scope.cardSaidOne' : 'scope.cardSaid', { n: said })}{/if}</p>
    <p class="cf-muted cf-small">{found.slice(0, 4).map((x) => x.name).join(', ')}{found.length > 4 ? ' …' : ''}</p>
    <a class="cf-btn cf-btn-primary" href="#/homework/topics/{encodeURIComponent(task.id)}">{t('scope.look')}</a>
  </section>
{/if}
