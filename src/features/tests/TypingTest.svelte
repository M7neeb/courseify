<script lang="ts">
  // The typing test: its page, eight sentences to copy, and a run's result.
  import { onMount, tick } from 'svelte';
  import { t } from '../../i18n/i18n.ts';
  import { app } from '../../core/state.svelte.ts';
  import { iq, loadIq, saveTyping } from '../../core/iq/iqStore.svelte.ts';
  import { bestTyping, longEnough, slowerThan, TYPING_NORMS, typingResult, typingSentences, type TypedSentence, type TypingOn, type TypingRun } from '../../core/tests/typing.ts';
  import type { TestView } from '../../core/types.ts';
  import { dateText, numberText } from './format.ts';

  let { view, id }: { view?: TestView; id?: string } = $props();
  onMount(() => void loadIq());

  const lang = $derived(app.settings.uiLanguage === 'de' ? 'de' : 'en');
  // A phone opens its screen keyboard; anything with a fine pointer has a real one.
  let on = $state<TypingOn>(matchMedia('(pointer: coarse)').matches ? 'touch' : 'keyboard');

  let list = $state.raw<string[]>([]);
  let at = $state(0);
  let typed = $state('');
  let interrupted = $state(false);
  let field = $state<HTMLTextAreaElement>();
  let done: TypedSentence[] = [];
  let first = 0;
  let last = 0;

  const target = $derived(list[at]);
  const ready = $derived(target !== undefined && longEnough(target, typed));
  const runs = $derived([...(iq.record.typing ?? [])].sort((a, b) => b.at.localeCompare(a.at)));
  const shown = $derived(view === 'result' ? runs.find((r) => r.id === id) : undefined);
  const best = $derived(shown ? bestTyping(runs, shown.on) : undefined);

  async function start() {
    list = typingSentences(lang, Math.random);
    done = [];
    at = 0;
    interrupted = false;
    await fresh();
  }

  async function fresh() {
    typed = '';
    first = 0;
    last = 0;
    await tick();
    field?.focus();
  }

  function onInput(event: Event) {
    last = event.timeStamp;
    if (!first) first = event.timeStamp;
    interrupted = false;
  }

  function next() {
    if (!ready || target === undefined) return;
    done.push({ target, typed, ms: last - first });
    if (at + 1 < list.length) {
      at += 1;
      void fresh();
      return;
    }
    list = [];
    const now = new Date();
    const run: TypingRun = { id: `t-${now.getTime().toString(36)}`, at: now.toISOString(), on, lang, ...typingResult(done) };
    void saveTyping(run).then(() => location.replace(`#/tests/typing/result/${run.id}`));
  }

  function onKey(event: KeyboardEvent) {
    if (event.key !== 'Enter' || event.isComposing) return;
    event.preventDefault();
    next();
  }

  // Leaving the app in the middle of a sentence would count as typing time, so that sentence starts over.
  $effect(() => {
    const onHide = () => {
      if (document.visibilityState !== 'hidden' || !first) return;
      interrupted = true;
      void fresh();
    };
    document.addEventListener('visibilitychange', onHide);
    return () => document.removeEventListener('visibilitychange', onHide);
  });
</script>

{#if view === 'run'}
  <section class="cf-tests cf-iq-run">
    <div class="cf-iq-bar">
      <span>{t('tests.typing.title')}</span>
      {#if target !== undefined}<span>{t('tests.typing.step', { n: at + 1, total: list.length })}</span>{/if}
      <a class="cf-iq-leave" href="#/tests/typing">{t('tests.speed.stop')}</a>
    </div>
    {#if target !== undefined}
      <h1 class="sr-only">{t('tests.typing.ask')}</h1>
      <p class="cf-typing-target" id="typing-target" data-testid="typing-target" {lang}>{target}</p>
      <textarea
        class="cf-typing-field"
        rows="3"
        {lang}
        bind:this={field}
        bind:value={typed}
        aria-label={t('tests.typing.ask')}
        aria-describedby="typing-target"
        autocomplete="off"
        spellcheck="false"
        oninput={onInput}
        onkeydown={onKey}
        onpaste={(e) => e.preventDefault()}
        ondrop={(e) => e.preventDefault()}
      ></textarea>
      <!-- Keeping the focus in the field stops the phone's keyboard from closing between sentences. -->
      <div class="cf-iq-actions"><button class="btn primary" type="button" disabled={!ready} onpointerdown={(e) => e.preventDefault()} onclick={next}>{t(at + 1 < list.length ? 'tests.typing.next' : 'tests.typing.finish')}</button></div>
      {#if interrupted}<p class="cf-tests-note" role="status">{t('tests.typing.interrupted')}</p>{/if}
    {:else}
      <div class="cf-iq-part">
        <h1>{t('tests.speed.readyTitle')}</h1>
        <fieldset class="cf-tests-choice">
          <legend>{t('tests.typing.on')}</legend>
          <label><input type="radio" bind:group={on} value="keyboard" /> {t('tests.typing.on.keyboard')}</label>
          <label><input type="radio" bind:group={on} value="touch" /> {t('tests.typing.on.touch')}</label>
        </fieldset>
        <p>{t('tests.typing.readyText')}</p>
        <div class="cf-iq-actions"><button class="btn primary" type="button" disabled={!iq.loaded} onclick={start}>{t('tests.speed.start')}</button></div>
      </div>
    {/if}
  </section>
{:else}
  <section class="cf-tests">
    <a class="cf-tests-back" href={view === 'result' ? '#/tests/typing' : '#/tests'}>{view === 'result' ? t('tests.typing.title') : t('tests.iq.back')}</a>
    {#if view === 'result' && iq.loaded}
      {#if shown}
        <header class="cf-tests-head">
          <p class="cf-tests-meta">{t('tests.typing.title')}, {t(`tests.typing.on.${shown.on}`)}</p>
          <h1>{t('tests.result.title')}</h1>
          <p class="cf-tests-lead">{t('tests.result.taken', { date: dateText(shown.at) })}</p>
        </header>
        <div class="cf-iq-overall">
          <p class="cf-iq-score-unit">{t('tests.typing.unit')}</p>
          <p class="cf-iq-score" data-testid="typing-score">{Math.round(shown.wpm)}</p>
          <p class="cf-iq-range">{t('tests.typing.errors', { n: numberText(shown.errors) })}</p>
        </div>
        <p>{t('tests.typing.compare', { n: slowerThan(shown.wpm, shown.on) })}</p>
        {#if best && runs.filter((r) => r.on === shown.on).length > 1}
          <p>{best.id === shown.id ? t('tests.speed.isBest') : t('tests.typing.best', { n: Math.round(best.wpm), date: dateText(best.at) })}</p>
        {/if}
        <p class="cf-tests-note">{t(`tests.typing.study.${shown.on}`, { people: numberText(TYPING_NORMS[shown.on].people), mean: Math.round(TYPING_NORMS[shown.on].mean) })} {t('tests.typing.studyNote')}</p>
      {:else}
        <h1>{t('tests.result.missing')}</h1>
      {/if}
      <p><a class="btn" href="#/tests/typing/run">{t('tests.result.again')}</a></p>
    {:else if view !== 'result'}
      <header class="cf-tests-head">
        <h1>{t('tests.typing.title')}</h1>
        <p class="cf-tests-lead">{t('tests.typing.lead')}</p>
      </header>
      <h2>{t('tests.iq.howTitle')}</h2>
      <ul class="cf-tests-rules">
        <li>{t('tests.typing.how1')}</li>
        <li>{t('tests.typing.how2')}</li>
        <li>{t('tests.typing.how3')}</li>
      </ul>
      <div class="cf-tests-go"><a class="btn primary" href="#/tests/typing/run">{t('tests.iq.start')}</a></div>
      {#if runs.length}
        <h2>{t('tests.speed.runs')}</h2>
        <ul class="cf-tests-history">
          {#each runs as r (r.id)}
            <li>
              <a href="#/tests/typing/result/{r.id}">{dateText(r.at)}</a>
              <span>{t('tests.typing.score', { n: Math.round(r.wpm) })}, {t(`tests.typing.on.${r.on}`)}</span>
            </li>
          {/each}
        </ul>
      {/if}
    {/if}
  </section>
{/if}
