<script lang="ts">
  // One test on the Tests page: what it is, the main result, and a test left open.
  import { t } from '../../i18n/i18n.ts';
  import { iq } from '../../core/iq/iqStore.svelte.ts';
  import { mainAttempt, partDone, partNumber, rawCounts, testOf, testResult, unfinishedAttempt, type IqAttempt } from '../../core/iq/attempt.ts';
  import type { TestId } from '../../core/iq/plans.ts';
  import type { BankItem, IqPart } from '../../core/iq/types.ts';
  import { dateText, iqText, rangeText, scoreText } from './format.ts';

  let { id, bank }: { id: TestId; bank: BankItem[] } = $props();

  const rightOf = (a: IqAttempt, part: IqPart) => {
    const { right, total } = rawCounts(a, bank, part);
    return t('tests.result.rightOf', { right, total });
  };

  const all = $derived(iq.record.attempts);
  const finished = $derived(all.filter((a) => testOf(a) === id && a.finishedAt).sort((x, y) => y.finishedAt!.localeCompare(x.finishedAt!)));
  // Under 16 nothing is the main result, so the entry links to the newest finished attempt instead.
  const main = $derived(mainAttempt(all, id) ?? finished[0]);
  const result = $derived(main ? testResult(main, bank).overall : null);
  const open = $derived(unfinishedAttempt(all, id));
  // Only the full test has enough puzzles in each part to score the parts on their own.
  const openResult = $derived(open && id === 'iq' ? testResult(open, bank) : null);
  const openParts = $derived(
    open && id === 'iq'
      ? open.partOrder
          .filter((p) => partDone(open, p))
          .map((part) => {
            const d = openResult?.parts[part];
            return { part, score: d ? scoreText(d).toLowerCase() : rightOf(open, part) };
          })
      : []
  );
</script>

<li class="cf-tests-entry" data-testid="{id}-card">
  <h2><a href="#/tests/{id}">{t(`tests.${id}.title`)}</a></h2>
  <p>{t(`tests.${id}.text`)}</p>
  {#if main && result}
    <p class="cf-tests-result">
      {id === 'iq'
        ? t('tests.iq.resultLine', { date: dateText(main.finishedAt!), iq: iqText(result), range: rangeText(result) })
        : t('tests.hub.resultLine', { date: dateText(main.finishedAt!), iq: iqText(result), range: rangeText(result) })}
    </p>
  {:else if main}
    <p class="cf-tests-result">{t('tests.hub.seeFrom', { date: dateText(main.finishedAt!) })}</p>
  {/if}
  {#if open}
    <p class="cf-tests-note">{open.partOrder.length > 1 ? t('tests.iq.openLine', { n: partNumber(open), total: open.partOrder.length }) : t('tests.hub.openLine')}</p>
    {#if openParts.length}
      <ul class="cf-tests-parts-done">
        {#each openParts as row (row.part)}
          <li data-testid="iq-part">{t('tests.hub.partLine', { part: t('tests.part.' + row.part), score: row.score })}</li>
        {/each}
      </ul>
      <p class="cf-tests-note">{t('tests.result.unfinished')}</p>
    {/if}
  {/if}
  <p class="cf-tests-meta">{t(`tests.${id}.meta`)}</p>
  {#if main}
    <p class="cf-tests-more"><a href="#/tests/{id}/result/{encodeURIComponent(main.id)}">{t('tests.hub.see')}</a></p>
  {/if}
</li>
