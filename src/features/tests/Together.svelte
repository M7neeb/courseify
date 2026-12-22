<script lang="ts">
  // The score from every finished test at once, with the parts. Empty until there are two.
  import { t } from '../../i18n/i18n.ts';
  import { iq } from '../../core/iq/iqStore.svelte.ts';
  import { together } from '../../core/iq/attempt.ts';
  import { PLANS } from '../../core/iq/plans.ts';
  import type { BankItem } from '../../core/iq/types.ts';
  import { iqText, rangeText } from './format.ts';

  let { bank }: { bank: BankItem[] } = $props();
  const all = $derived(together(iq.record.attempts, bank));
</script>

{#if all}
  <section class="cf-iq-together" data-testid="iq-together">
    <h2>{t('tests.together.title')}</h2>
    <p class="cf-iq-together-score">{t('tests.together.score', { iq: iqText(all.result.overall), range: rangeText(all.result.overall) })}</p>
    <dl>
      {#each PLANS.iq.order as part (part)}
        <div><dt>{t('tests.part.' + part)}</dt><dd>{iqText(all.result.parts[part]!)}</dd></div>
      {/each}
    </dl>
    <p class="cf-tests-note">{t('tests.together.note', { n: all.tests })}</p>
  </section>
{/if}
