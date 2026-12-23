<script lang="ts">
  // The pages of a questionnaire: statements to rate from 1 to 5, saved after every answer.
  import { tick, untrack } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { finishRun, firstOpenPage, rateAt, type QuestionRun } from '../../core/tests/questionnaire.ts';

  interface Props {
    /** Prefix of the texts, and the address of the test. */
    name: 'personality' | 'interests';
    statements: string[];
    perPage: number;
    start: QuestionRun;
    save: (run: QuestionRun) => Promise<void>;
  }
  let { name, statements, perPage, start, save }: Props = $props();

  let run = $state.raw(untrack(() => start));
  let page = $state(untrack(() => firstOpenPage(start, perPage)));
  let missing = $state(false);
  let top = $state<HTMLElement>();

  const pages = $derived(Math.ceil(statements.length / perPage));
  const here = $derived(statements.slice(page * perPage, (page + 1) * perPage).map((text, i) => ({ text, index: page * perPage + i })));

  function choose(index: number, value: number) {
    run = rateAt(run, index, value);
    void save(run);
  }

  async function go(to: number) {
    page = to;
    missing = false;
    await tick();
    window.scrollTo({ top: 0 });
    top?.focus({ preventScroll: true });
  }

  async function next() {
    const gap = here.find((s) => run.answers[s.index] === null);
    if (gap) {
      missing = true;
      const el = document.getElementById(`cf-rate-${gap.index}-1`);
      el?.closest('fieldset')?.scrollIntoView({ block: 'center' });
      el?.focus({ preventScroll: true });
      return;
    }
    if (page < pages - 1) return go(page + 1);
    run = finishRun(run, new Date());
    await save(run);
    location.replace(`#/tests/${name}/result/${run.id}`);
  }
</script>

<section class="cf-tests cf-iq-run">
  <div class="cf-iq-bar">
    <span>{t(`tests.${name}.title`)}</span>
    <span data-testid="rate-page">{t('tests.rate.page', { n: page + 1, total: pages })}</span>
    <a class="cf-iq-leave" href="#/tests/{name}">{t('tests.run.leave')}</a>
  </div>
  <h1 class="cf-iq-ask" tabindex="-1" bind:this={top}>{t(`tests.${name}.ask`)}</h1>
  <p class="cf-tests-note">{t(`tests.${name}.scale`)}</p>
  {#each here as s (s.index)}
    <fieldset class="cf-scale" class:open={missing && run.answers[s.index] === null}>
      <legend>{s.text}</legend>
      <div class="cf-scale-row">
        {#each [1, 2, 3, 4, 5] as v (v)}
          <label>
            <input id="cf-rate-{s.index}-{v}" type="radio" name="rate-{s.index}" value={v} checked={run.answers[s.index] === v} onchange={() => choose(s.index, v)} aria-label={t(`tests.${name}.rate${v}`)} />
            <span aria-hidden="true">{v}</span>
          </label>
        {/each}
      </div>
    </fieldset>
  {/each}
  {#if missing}<p role="alert">{t('tests.rate.missing')}</p>{/if}
  <div class="cf-iq-actions">
    <button class="btn primary" type="button" onclick={next}>{page < pages - 1 ? t('tests.rate.next') : t('tests.rate.finish')}</button>
    {#if page > 0}<button class="btn" type="button" onclick={() => go(page - 1)}>{t('tests.rate.back')}</button>{/if}
  </div>
</section>
