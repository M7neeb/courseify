<script lang="ts">
  // "How sure are you?": answer, say how sure, next question. The answers come at the end.
  import { onMount, untrack } from 'svelte';
  import { app } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { iq, loadIq, saveSure } from '../../core/iq/iqStore.svelte.ts';
  import { FACTS } from '../../core/tests/facts.ts';
  import { pickFacts, summary, SURE_LEVELS, SURE_QUESTIONS, type SureAnswer, type SureRun } from '../../core/tests/sure.ts';
  import type { TestView } from '../../core/types.ts';
  import { dateText } from './format.ts';

  let { view, id }: { view?: TestView; id?: string } = $props();

  // An open run stays on this device, so closing the app costs nothing.
  const DRAFT = 'courseify:sureTest';
  interface Draft {
    order: { q: string; rightFirst: boolean }[];
    answers: SureAnswer[];
  }
  const facts = new Map(FACTS.map((f) => [f.id, f]));

  function readDraft(): Draft | null {
    try {
      const d = JSON.parse(localStorage.getItem(DRAFT) ?? 'null') as Draft | null;
      const fine = d && Array.isArray(d.order) && Array.isArray(d.answers) && d.order.length === SURE_QUESTIONS && d.answers.length < d.order.length && d.order.every((o) => facts.has(o.q));
      return fine ? d : null;
    } catch {
      return null;
    }
  }
  function keepDraft() {
    try {
      if (draft) localStorage.setItem(DRAFT, JSON.stringify(draft));
      else localStorage.removeItem(DRAFT);
    } catch {
      /* the run lives as long as the page */
    }
  }

  let draft = $state.raw<Draft | null>(readDraft());
  let choice = $state<boolean | null>(null);
  let heading = $state<HTMLElement>();
  const lang = $derived(app.settings.uiLanguage === 'de' ? 'de' : 'en');

  onMount(() => void loadIq().then(() => view === 'run' && !draft && begin()));

  function begin() {
    draft = { order: pickFacts(untrack(() => iq.record.sure ?? []), Math.random).map((f) => ({ q: f.id, rightFirst: f.rightFirst })), answers: [] };
    keepDraft();
  }

  const at = $derived(draft?.answers.length ?? 0);
  const now = $derived(draft?.order[at]);
  const fact = $derived(now ? facts.get(now.q) : undefined);

  function answer(sure: number) {
    if (!draft || !now || choice === null) return;
    const answers = [...draft.answers, { q: now.q, sure, right: choice }];
    choice = null;
    if (answers.length < draft.order.length) {
      draft = { ...draft, answers };
      keepDraft();
      heading?.focus();
      return;
    }
    const date = new Date();
    const run: SureRun = { id: `s-${date.getTime().toString(36)}`, at: date.toISOString(), answers };
    void saveSure(run).then(() => {
      draft = null;
      keepDraft();
      location.replace(`#/tests/sure/result/${run.id}`);
    });
  }

  function back() {
    if (!draft || at === 0) return;
    draft = { ...draft, answers: draft.answers.slice(0, -1) };
    choice = null;
    keepDraft();
    heading?.focus();
  }

  const runs = $derived([...(iq.record.sure ?? [])].sort((a, b) => b.at.localeCompare(a.at)));
  const shown = $derived(view === 'result' ? runs.find((r) => r.id === id) : undefined);
  const result = $derived(shown ? summary(shown.answers) : undefined);
  const together = $derived(runs.length > 1 ? summary(runs.flatMap((r) => r.answers)) : undefined);
  const missed = $derived((shown?.answers ?? []).filter((a) => !a.right).sort((a, b) => b.sure - a.sure));
  const known = $derived((shown?.answers ?? []).filter((a) => a.right));
</script>

{#snippet levels(s: ReturnType<typeof summary>)}
  <ul class="cf-sure-levels">
    {#each s.levels as l (l.sure)}
      {@const pct = Math.round((100 * l.right) / l.count)}
      <li>
        <span class="cf-sure-said">{l.sure === 50 ? t('tests.sure.guess') : `${l.sure} %`}</span>
        <span class="cf-sure-bar" aria-hidden="true"><span style:width="{pct}%"></span><i style:left="{l.sure}%"></i></span>
        <span class="cf-sure-was">{t('tests.sure.rightOf', { right: l.right, count: l.count })}</span>
      </li>
    {/each}
  </ul>
{/snippet}

{#snippet facts_(list: SureAnswer[])}
  <ul class="cf-sure-facts">
    {#each list as a (a.q)}
      {@const f = facts.get(a.q)}
      {#if f}
        <li>
          <p>{f.ask[lang]} <strong>{f.right[lang]}</strong></p>
          <p class="cf-tests-meta">{f.why[lang]} {t('tests.sure.youWere', { n: a.sure })}</p>
        </li>
      {/if}
    {/each}
  </ul>
{/snippet}

{#if view === 'run'}
  <section class="cf-tests cf-iq-run">
    <div class="cf-iq-bar">
      <span>{t('tests.sure.title')}</span>
      {#if fact}<span>{t('tests.reaction.step', { n: at + 1, total: draft?.order.length ?? SURE_QUESTIONS })}</span>{/if}
      <a class="cf-iq-leave" href="#/tests/sure">{t('tests.sure.pause')}</a>
    </div>
    {#if fact && now}
      <h1 class="cf-iq-ask cf-sure-ask" bind:this={heading} tabindex="-1">{fact.ask[lang]}</h1>
      <div class="cf-sure-answers" role="group" aria-label={t('tests.sure.answers')}>
        {#each now.rightFirst ? [true, false] : [false, true] as right (right)}
          <button type="button" aria-pressed={choice === right} onclick={() => (choice = right)}>{right ? fact.right[lang] : fact.wrong[lang]}</button>
        {/each}
      </div>
      <div class="cf-sure-how" class:waiting={choice === null} role="group" aria-labelledby="sure-how">
        <p id="sure-how">{t('tests.sure.how')}</p>
        <div>
          {#each SURE_LEVELS as n (n)}<button type="button" disabled={choice === null} onclick={() => answer(n)}>{n} %</button>{/each}
        </div>
        <p class="cf-tests-meta cf-sure-ends"><span>{t('tests.sure.guess')}</span><span>{t('tests.sure.certain')}</span></p>
      </div>
      {#if at > 0}<button type="button" class="cf-link cf-sure-back" onclick={back}>{t('tests.sure.back')}</button>{/if}
    {/if}
  </section>
{:else}
  <section class="cf-tests">
    <a class="cf-tests-back" href={view === 'result' ? '#/tests/sure' : '#/tests'}>{view === 'result' ? t('tests.sure.title') : t('tests.iq.back')}</a>
    {#if view === 'result' && iq.loaded}
      {#if shown && result}
        <header class="cf-tests-head">
          <p class="cf-tests-meta">{t('tests.sure.title')}</p>
          <h1>{t(`tests.sure.verdict.${result.verdict}`)}</h1>
          <p class="cf-tests-lead">{t('tests.sure.line', { sure: result.sure, right: result.right })}</p>
          <p class="cf-tests-meta">{t('tests.result.taken', { date: dateText(shown.at) })}</p>
        </header>
        <p class="cf-sure-advice">{t(`tests.sure.advice.${result.verdict}`, { n: Math.abs(result.sure - result.right) })}</p>
        <h2>{t('tests.sure.levels')}</h2>
        <p class="cf-tests-meta">{t('tests.sure.levelsHelp')}</p>
        {@render levels(result)}
        {#if together}
          <h2>{t('tests.sure.together', { n: runs.length })}</h2>
          <p>{t('tests.sure.line', { sure: together.sure, right: together.right })} {t(`tests.sure.verdict.${together.verdict}`)}</p>
          {@render levels(together)}
        {/if}
        {#if missed.length > 0}
          <h2>{t('tests.sure.missed', { n: missed.length })}</h2>
          {@render facts_(missed)}
        {/if}
        {#if known.length > 0}
          <details class="cf-sure-known"><summary>{t('tests.sure.known', { n: known.length })}</summary>{@render facts_(known)}</details>
        {/if}
        <p class="cf-tests-note">{t('tests.sure.note')}</p>
      {:else}
        <h1>{t('tests.result.missing')}</h1>
      {/if}
      <p><a class="btn" href="#/tests/sure/run">{t('tests.result.again')}</a></p>
    {:else if view !== 'result'}
      <header class="cf-tests-head">
        <h1>{t('tests.sure.title')}</h1>
        <p class="cf-tests-lead">{t('tests.sure.lead')}</p>
      </header>
      <h2>{t('tests.iq.howTitle')}</h2>
      <ul class="cf-tests-rules">
        <li>{t('tests.sure.how1', { n: SURE_QUESTIONS })}</li>
        <li>{t('tests.sure.how2')}</li>
        <li>{t('tests.sure.how3')}</li>
        <li>{t('tests.sure.how4')}</li>
      </ul>
      <div class="cf-tests-go"><a class="btn primary" href="#/tests/sure/run">{draft ? t('tests.sure.goOn', { n: at, total: SURE_QUESTIONS }) : t('tests.iq.start')}</a></div>
      {#if runs.length}
        <h2>{t('tests.speed.runs')}</h2>
        <ul class="cf-tests-history">
          {#each runs as r (r.id)}
            {@const s = summary(r.answers)}
            <li><a href="#/tests/sure/result/{r.id}">{dateText(r.at)}</a><span>{t('tests.sure.score', { sure: s.sure, right: s.right })}</span></li>
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
{/if}
