<script lang="ts">
  // The Tests page: every test with its main result, and all attempts once there is more than one.
  import { onMount } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { iq, loadIq } from '../../core/iq/iqStore.svelte.ts';
  import { isMain, rawCounts, testOf, testResult } from '../../core/iq/attempt.ts';
  import { loadBank } from '../../core/iq/bank.ts';
  import { TEST_LIST } from '../../core/iq/plans.ts';
  import { bestSpeed, speedScore } from '../../core/tests/speed.ts';
  import { bestReaction } from '../../core/tests/reaction.ts';
  import { bestTyping } from '../../core/tests/typing.ts';
  import { summary } from '../../core/tests/sure.ts';
  import { dateText, scoreText } from './format.ts';
  import Together from './Together.svelte';
  import TestEntry from './TestEntry.svelte';

  onMount(() => void loadIq());
  const bank = loadBank();

  const all = $derived(iq.record.attempts);
  const finished = $derived(all.filter((a) => a.finishedAt).sort((x, y) => y.finishedAt!.localeCompare(x.finishedAt!)));
  const fastest = $derived(bestSpeed(iq.record.speed ?? []));
  const quickest = $derived(bestReaction(iq.record.reaction ?? []));
  const typed = $derived((['keyboard', 'touch'] as const).map((on) => bestTyping(iq.record.typing ?? [], on)).filter((r) => r !== undefined));
  const judged = $derived(iq.record.sure?.length ? summary(iq.record.sure.flatMap((r) => r.answers)) : undefined);
  /** The questionnaires, with their newest result and whether one is still open. */
  const questionnaires = $derived(
    (['personality', 'interests'] as const).map((id) => {
      const runs = iq.record[id] ?? [];
      return { id, open: runs.some((r) => !r.finishedAt), last: runs.filter((r) => r.finishedAt).sort((x, y) => y.finishedAt!.localeCompare(x.finishedAt!))[0] };
    })
  );
</script>

<section class="cf-tests">
  <header class="cf-tests-head">
    <h1>{t('tests.title')}</h1>
    <p class="cf-tests-lead">{t('tests.lead')}</p>
  </header>

  <Together {bank} />

  <ul class="cf-tests-list">
    {#each TEST_LIST as id (id)}<TestEntry {id} {bank} />{/each}
    <li class="cf-tests-entry" data-testid="speed-card">
      <h2><a href="#/tests/speed">{t('tests.speed.title')}</a></h2>
      <p>{t('tests.speed.text')}</p>
      {#if fastest}<p class="cf-tests-result">{t('tests.speed.best', { n: speedScore(fastest), date: dateText(fastest.at) })}</p>{/if}
      <p class="cf-tests-meta">{t('tests.speed.meta')}</p>
    </li>
    <li class="cf-tests-entry" data-testid="reaction-card">
      <h2><a href="#/tests/reaction">{t('tests.reaction.title')}</a></h2>
      <p>{t('tests.reaction.text')}</p>
      {#if quickest}<p class="cf-tests-result">{t('tests.reaction.best', { n: quickest.simple, date: dateText(quickest.at) })}</p>{/if}
      <p class="cf-tests-meta">{t('tests.reaction.meta')}</p>
    </li>
    <li class="cf-tests-entry" data-testid="typing-card">
      <h2><a href="#/tests/typing">{t('tests.typing.title')}</a></h2>
      <p>{t('tests.typing.text')}</p>
      {#each typed as r (r.on)}<p class="cf-tests-result">{t(`tests.typing.on.${r.on}`)}: {t('tests.typing.score', { n: Math.round(r.wpm) })}</p>{/each}
      <p class="cf-tests-meta">{t('tests.typing.meta')}</p>
    </li>
    <li class="cf-tests-entry" data-testid="sure-card">
      <h2><a href="#/tests/sure">{t('tests.sure.title')}</a></h2>
      <p>{t('tests.sure.text')}</p>
      {#if judged}<p class="cf-tests-result">{t('tests.sure.line', { sure: judged.sure, right: judged.right })}</p>{/if}
      <p class="cf-tests-meta">{t('tests.sure.meta')}</p>
    </li>
    {#each questionnaires as q (q.id)}
      <li class="cf-tests-entry" data-testid="{q.id}-card">
        <h2><a href="#/tests/{q.id}">{t(`tests.${q.id}.title`)}</a></h2>
        <p>{t(`tests.${q.id}.text`)}</p>
        {#if q.open}<p class="cf-tests-note">{t('tests.hub.openLine')}</p>{/if}
        <p class="cf-tests-meta">{t(`tests.${q.id}.meta`)}</p>
        {#if q.last}<p class="cf-tests-more"><a href="#/tests/{q.id}/result/{q.last.id}">{t('tests.hub.seeFrom', { date: dateText(q.last.finishedAt!) })}</a></p>{/if}
      </li>
    {/each}
  </ul>

  {#if finished.length > 1}
    <h2>{t('tests.hub.historyTitle')}</h2>
    <ul class="cf-tests-history" data-testid="iq-history">
      {#each finished as a (a.id)}
        {@const d = testResult(a, bank).overall}
        <li>
          <a href="#/tests/{testOf(a)}/result/{encodeURIComponent(a.id)}">{dateText(a.finishedAt!)}</a>
          <span>{t(`tests.${testOf(a)}.title`)}</span>
          <span>{d ? scoreText(d) : t('tests.result.rightOf', { right: a.partOrder.reduce((n, p) => n + rawCounts(a, bank, p).right, 0), total: a.partOrder.reduce((n, p) => n + rawCounts(a, bank, p).total, 0) })}</span>
          {#if !isMain(a, all)}<span class="cf-tests-tag">{t('tests.hub.practiceTag')}</span>{/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>
