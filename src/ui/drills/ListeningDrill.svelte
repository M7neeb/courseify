<script lang="ts">
  // Listening comprehension: read the questions, listen, answer, and afterwards see the text with the spots
  // where the answers are.
  import { onDestroy, tick, untrack } from 'svelte';
  import type { Level } from '../../core/drills.ts';
  import { drillStats, recordDrill, statFor } from '../../core/drillsStore.svelte.ts';
  import { isRight, listeningOf, listeningPercent, listeningSeconds, PASS, type Listening, type ListeningQuestion } from '../../core/listening.ts';
  import { app, recordActivity } from '../../core/state.svelte.ts';
  import NavIcon from '../NavIcon.svelte';
  import { playCelebrate, playWrong } from '../sound.ts';
  import { canSpeak, hush, NORMAL_RATE, SLOW_RATE, speak, voice } from '../voice.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { level, onResult }: { level: Level; onResult?: (r: { firstTry: boolean; solved: boolean }) => void } = $props();

  const LANG = 'en-GB';
  /** In an exam a text is played twice. */
  const TIMES = 2;
  const uid = $props.id();
  const list = $derived(listeningOf(level));
  let text = $state.raw<Listening | null>(null);
  let given = $state<string[]>([]);
  let orders = $state.raw<string[][]>([]);
  let exam = $state(false);
  let heard = $state(0);
  let handedIn = $state(false);
  let heading = $state<HTMLElement>();
  const playing = $derived(voice.id === uid);
  const right = $derived(text ? text.questions.map((q, i) => isRight(q, given[i] ?? '')) : []);
  const percent = $derived(text ? listeningPercent(text, given) : 0);
  const open = $derived(given.filter((x) => !x.trim()).length);
  const statId = (l: Listening) => `listening-${l.id}`;
  onDestroy(() => hush(uid));

  const shuffled = (all: readonly string[]) => all.map((x) => ({ x, at: Math.random() })).sort((a, b) => a.at - b.at).map((o) => o.x);

  async function begin(l: Listening | null) {
    hush(uid);
    text = l;
    given = l ? l.questions.map(() => '') : [];
    orders = l ? l.questions.map((q) => (q.kind === 'pick' ? shuffled(q.options) : [])) : [];
    heard = 0;
    handedIn = false;
    await tick();
    heading?.focus({ preventScroll: false });
  }
  // Another level shows its own list.
  let started = untrack(() => level);
  $effect(() => {
    if (started === level) return;
    started = level;
    untrack(() => void begin(null));
  });

  /** Has to start inside a tap, or a phone stays silent. */
  function play(rate = NORMAL_RATE) {
    if (!text) return;
    if (playing) return hush(uid);
    if (!handedIn) heard += 1;
    speak(uid, LANG, text.lines.map(([who, line]) => ({ text: line, speaker: who, who: text!.people[who], rate })));
  }
  function playLine(at: number) {
    const [who, line] = text!.lines[at]!;
    speak(`${uid}-${at}`, LANG, [{ text: line, speaker: who, who: text!.people[who], rate: NORMAL_RATE }]);
  }

  async function handIn(event: SubmitEvent) {
    event.preventDefault();
    if (!text || handedIn) return;
    if (open > 0 && !confirm(t(open === 1 ? 'listening.openAskOne' : 'listening.openAsk', { n: open }))) return;
    hush(uid);
    handedIn = true;
    const passed = percent >= PASS;
    void recordDrill(statId(text), passed, percent);
    if (passed) void recordActivity('correct');
    if (app.settings.sounds) (passed ? playCelebrate : playWrong)();
    onResult?.({ firstTry: passed, solved: passed });
    await tick();
    heading?.focus();
  }

  const answerOf = (q: ListeningQuestion): string => (q.kind === 'pick' ? q.options[0] : q.kind === 'gap' ? q.answers[0]! : t(`listening.${q.answer}`));
  const minutes = (l: Listening) => {
    const s = listeningSeconds(l);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  };
  /** Lines somebody needed for an answer. */
  const spots = $derived(new Set(text?.questions.flatMap((q) => (q.at === undefined ? [] : [q.at])) ?? []));
</script>

{#if !canSpeak()}
  <p role="alert">{t('dictation.noVoice')}</p>
{:else if !text}
  <p>{t('listening.intro')}</p>
  <ul class="drills-list">
    {#each list as l (l.id)}
      {@const best = drillStats.loaded ? statFor(statId(l)).best : 0}
      <li>
        <button type="button" class="drills-item cf-listening-item" onclick={() => begin(l)}>
          <span class="drills-name" lang="en">{l.title}</span>
          <span class="drills-desc muted small">{t(`listening.kind.${l.kind}`)}, {t('listening.about', { time: minutes(l), n: l.questions.length })}</span>
          {#if best > 0}<span class="drills-count small">{t('listening.best', { n: best })}</span>{/if}
        </button>
      </li>
    {/each}
  </ul>
{:else}
  <form class="cf-listening" onsubmit={handIn}>
    <button type="button" class="link small" onclick={() => begin(null)}>{t('listening.all')}</button>
    <h2 bind:this={heading} tabindex="-1" lang="en">{text.title}</h2>
    {#if handedIn}
      <p role="status" class="cf-listening-score"><strong>{t('listening.score', { right: right.filter(Boolean).length, total: right.length })}</strong> {t(percent >= PASS ? 'listening.passed' : 'listening.notYet')}</p>
    {:else}
      <p class="muted">{t('listening.first')}</p>
      <label class="check"><input type="checkbox" bind:checked={exam} disabled={heard > 0} />{t('listening.exam')}</label>
    {/if}

    <div class="cf-listening-play">
      <button type="button" class="cf-btn {heard > 0 ? 'cf-btn-secondary' : 'cf-btn-primary'}" disabled={!playing && !handedIn && exam && heard >= TIMES} onclick={() => play()}><NavIcon name="volume" size={22} />{t(playing ? 'dictation.stop' : heard > 0 ? 'dictation.again' : 'dictation.play')}</button>
      {#if !exam || handedIn}<button type="button" class="cf-btn cf-btn-ghost" disabled={playing} onclick={() => play(SLOW_RATE)}>{t('dictation.slow')}</button>{/if}
      <span class="muted small" aria-live="polite">{#if playing}{t('listening.part', { n: voice.piece + 1, total: text.lines.length })}{:else if exam && !handedIn}{t('listening.left', { n: Math.max(0, TIMES - heard) })}{/if}</span>
    </div>

    <ol class="cf-listening-questions">
      {#each text.questions as q, i (i)}
        <li data-state={handedIn ? (right[i] ? 'right' : 'wrong') : 'asking'}>
          {#if q.kind === 'gap'}
            {@const [before, after] = q.ask.split('___')}
            <label lang="en">{before}<input type="text" autocomplete="off" autocapitalize="off" spellcheck="false" bind:value={given[i]} readonly={handedIn} aria-label={q.ask.replace('___', '…')} />{after}</label>
          {:else}
            <fieldset>
              <legend lang="en">{q.ask}</legend>
              {#each q.kind === 'pick' ? orders[i]! : ['true', 'false', 'open'] as o (o)}
                <label class="check" class:is-right={handedIn && isRight(q, o)}><input type="radio" name="{uid}-{i}" value={o} bind:group={given[i]} disabled={handedIn} /><span lang={q.kind === 'pick' ? 'en' : undefined}>{q.kind === 'pick' ? o : t(`listening.${o}`)}</span></label>
              {/each}
            </fieldset>
          {/if}
          {#if handedIn}
            <p class="cf-listening-answer">
              <span class={right[i] ? 'drill-right' : 'drill-wrong'}>{t(right[i] ? 'drill.right' : 'listening.wrong')}</span>
              {#if !right[i]}{t('listening.answer')} <strong lang="en">{answerOf(q)}</strong>{/if}
              {#if q.at !== undefined}<button type="button" class="link small" onclick={() => playLine(q.at!)}>{t('listening.spot')}</button>{:else}<span class="muted">{t('listening.nowhere')}</span>{/if}
            </p>
          {/if}
        </li>
      {/each}
    </ol>

    {#if !handedIn}
      <button type="submit" class="cf-btn cf-btn-primary" disabled={heard === 0}>{t('listening.handIn')}</button>
      {#if heard === 0}<p class="muted small">{t('listening.listenFirst')}</p>{/if}
    {:else}
      <section class="cf-listening-text" aria-labelledby="{uid}-text">
        <h3 id="{uid}-text">{t('listening.text')}</h3>
        {#each text.lines as [who, line], i (i)}
          <p lang="en" class:spot={spots.has(i)} class:now={(playing && voice.piece === i) || voice.id === `${uid}-${i}`}>{#if text.people.length > 1}<b>{text.people[who]}:</b> {/if}{line}</p>
        {/each}
      </section>
      <div class="cf-actions">
        <button type="button" class="cf-btn cf-btn-primary" onclick={() => begin(null)}>{t('listening.next')}</button>
        <button type="button" class="cf-btn cf-btn-secondary" onclick={() => begin(text)}>{t('listening.again')}</button>
      </div>
    {/if}
  </form>
{/if}
