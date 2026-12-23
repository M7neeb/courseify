<script lang="ts" module>
  import type { FormulaShelf } from '../../core/formulas/formula.ts';
  /** The shelf that was open, for the way back from a formula. */
  let last: FormulaShelf | 'starred' | '' = '';
</script>

<script lang="ts">
  // The formula collection: marked ones and those for the next test on top, then by subject.
  import { dayKey } from '../../core/activity.ts';
  import { formulasFor, searchFormulas, SHELVES } from '../../core/formulas/find.ts';
  import { FORMULAS } from '../../core/formulas/list.ts';
  import { homework, loadTasks } from '../../core/homeworkStore.svelte.ts';
  import { app, getCourse } from '../../core/state.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { taskName } from '../../ui/homework/plan.ts';
  import { t } from '../../i18n/i18n.ts';
  import { formulasToCards } from './cards.ts';
  import FormulaRow from './FormulaRow.svelte';

  void loadTasks().catch(() => {});
  const FIRST = 5;
  let query = $state('');
  let only = $state(last);
  $effect(() => void (last = only));

  const starred = $derived(app.settings.formulaStars.flatMap((id) => FORMULAS.find((f) => f.id === id) ?? []));
  const found = $derived(query.trim() ? searchFormulas(query, app.settings.uiLanguage) : null);
  const picked = $derived(only === 'starred' ? starred : only ? FORMULAS.filter((f) => f.shelf === only) : []);
  const today = $derived(dayKey(new Date(clock.now)));
  /** The next test that needs formulas. */
  const forTest = $derived.by(() => {
    for (const test of homework.tasks.filter((x) => x.kind === 'test' && !x.done && x.due >= today).sort((a, b) => a.due.localeCompare(b.due))) {
      const units = test.study ? (getCourse(test.study.courseId)?.modules.filter((m) => test.study!.moduleIds.includes(m.id)).map((m) => m.title) ?? []) : [];
      const list = formulasFor(test.subject, [test.text, ...(test.topics ?? []).map((x) => x.name), ...units]);
      if (list.length > 0) return { test, list };
    }
    return null;
  });
  const shelfName = (s: string) => t(`formulas.shelf.${s}`);
</script>

<section class="stack cf-formulas">
  <div class="page-head"><div class="page-title-group"><h1>{t('formulas.title')}</h1><p class="muted page-intro">{t('formulas.intro')}</p></div></div>
  <label class="library-search">
    <span class="sr-only">{t('formulas.search')}</span>
    <input type="search" bind:value={query} placeholder={t('formulas.search')} />
  </label>

  {#if found}
    {#if found.length > 0}<ul class="cf-formula-list">{#each found as f (f.id)}<FormulaRow formula={f} />{/each}</ul>
    {:else}<p role="status">{t('formulas.none')}</p>{/if}
  {:else}
    <div class="cf-note-filter" role="group" aria-label={t('formulas.subjects')}>
      <button type="button" aria-pressed={only === ''} onclick={() => (only = '')}>{t('snotes.all')}</button>
      {#if starred.length > 0 || only === 'starred'}<button type="button" aria-pressed={only === 'starred'} onclick={() => (only = only === 'starred' ? '' : 'starred')}>{t('formulas.starred')}</button>{/if}
      {#each SHELVES as s (s)}<button type="button" aria-pressed={only === s} onclick={() => (only = only === s ? '' : s)}>{shelfName(s)}</button>{/each}
    </div>
    {#if only}
      <section aria-labelledby="formulas-picked">
        <h2 id="formulas-picked" class="cf-formula-head">{only === 'starred' ? t('formulas.starred') : shelfName(only)}</h2>
        {#if picked.length > 0}
          <div class="cf-actions cf-formula-do">
            <button type="button" class="cf-btn cf-btn-secondary" onclick={() => void formulasToCards(picked, only === 'starred' ? t('formulas.title') : t('formulas.deck', { shelf: shelfName(only) }))}>{t('formulas.toCards')}</button>
            <button type="button" class="cf-btn cf-btn-ghost" onclick={() => window.print()}>{t('sheet.print')}</button>
          </div>
          <ul class="cf-formula-list">{#each picked as f (f.id)}<FormulaRow formula={f} />{/each}</ul>
        {:else}<p>{t('formulas.noStars')}</p>{/if}
      </section>
    {:else}
      {#if starred.length > 0}
        <section aria-labelledby="formulas-starred"><h2 id="formulas-starred" class="cf-formula-head">{t('formulas.starred')}</h2><ul class="cf-formula-list">{#each starred as f (f.id)}<FormulaRow formula={f} />{/each}</ul></section>
      {/if}
      {#if forTest}
        <section aria-labelledby="formulas-test"><h2 id="formulas-test" class="cf-formula-head">{t('drills.forTest', { test: taskName(forTest.test) })}</h2><ul class="cf-formula-list">{#each forTest.list as f (f.id)}<FormulaRow formula={f} />{/each}</ul></section>
      {/if}
      {#each SHELVES as s (s)}
        {@const all = FORMULAS.filter((f) => f.shelf === s)}
        <section aria-labelledby="formulas-{s}">
          <h2 id="formulas-{s}" class="cf-formula-head">{shelfName(s)}</h2>
          <ul class="cf-formula-list">{#each all.slice(0, FIRST) as f (f.id)}<FormulaRow formula={f} />{/each}</ul>
          <button type="button" class="cf-link cf-formula-all" onclick={() => { only = s; window.scrollTo({ top: 0 }); }}>{t('formulas.all', { n: all.length, shelf: shelfName(s) })}</button>
        </section>
      {/each}
    {/if}
  {/if}
</section>
