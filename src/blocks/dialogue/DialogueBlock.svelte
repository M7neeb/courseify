<script lang="ts">
  // A conversation to listen to: by ear first, then with the text, then with one part spoken by
  // the learner. The course's recordings are played, or the device's own voices read it: both work offline.
  import { onDestroy } from 'svelte';
  import type { Block, BlockContext } from '../../core/types.ts';
  import { dialogueLines, sayAll, spoken } from '../../core/say.ts';
  import { pickLang } from '../../core/localize.ts';
  import SayButton from '../../ui/SayButton.svelte';
  import SayLine from '../../ui/SayLine.svelte';
  import { canSpeak, hush, NORMAL_RATE, SLOW_RATE, speak, voice, voiceLang } from '../../ui/voice.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { block, ctx }: { block: Block; ctx: BlockContext } = $props();

  const local = $derived(pickLang(block.i18n, ctx.explanationLanguage));
  const lines = $derived(dialogueLines(local?.lines ?? block.lines));
  const title = $derived(String(local?.title ?? block.title ?? ''));
  const lang = $derived(voiceLang(ctx.courseId) ?? 'de-DE');
  const people = $derived([...new Set(lines.map((l) => l.who).filter(Boolean))]);

  const id = $props.id();
  const audible = canSpeak();
  const playing = $derived(voice.id === id);
  let slow = $state(false);
  // Listening comes before reading; without a voice there is only reading.
  let showText = $state(!audible);
  let showTranslation = $state(false);

  // Practising a part: the others speak, the learner's lines wait for them.
  let part = $state<string | null>(null);
  let first = $state(0);
  let turn = $state<number | null>(null);
  let compared = $state(false);
  let over = $state(false);

  // Which line is being said: the voice counts from the first line of this stretch.
  const now = $derived(playing ? first + voice.piece : -1);

  function play(from: number, to: number, onDone?: () => void) {
    first = from;
    speak(
      id,
      lang,
      lines.slice(from, to).map((l) => ({ text: spoken(l.text), rate: slow ? SLOW_RATE : NORMAL_RATE, speaker: Math.max(0, people.indexOf(l.who)), who: l.who })),
      onDone
    );
  }

  function listen() {
    if (playing) hush(id);
    else play(0, lines.length);
  }

  function goOn(from: number) {
    turn = null;
    compared = false;
    let own = from;
    while (own < lines.length && lines[own]!.who !== part) own += 1;
    const arrive = () => {
      if (own < lines.length) turn = own;
      else over = true;
    };
    if (own > from) play(from, own, arrive);
    else arrive();
  }

  function take(who: string) {
    part = who;
    over = false;
    goOn(0);
  }

  function compare() {
    if (turn === null) return;
    compared = true;
    play(turn, turn + 1);
  }

  function leave() {
    hush(id);
    part = null;
    turn = null;
    over = false;
    compared = false;
  }

  const textShown = (i: number) => (part === null ? showText : lines[i]!.who !== part || over || (turn !== null && (i < turn || (i === turn && compared))));

  onDestroy(() => hush(id));
</script>

{#if lines.length > 0}
  <section class="block dialogue" lang={ctx.explanationLanguage} aria-label={title || t('dialogue.title')}>
    <p class="dialogue-title">{title || t('dialogue.title')}</p>
    {#if audible && part === null}
      <div class="dialogue-tools">
        <button type="button" class="cf-btn cf-btn-primary cf-btn-icon" aria-pressed={playing} onclick={listen}>
          <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
            {#if playing}<rect x="6" y="6" width="12" height="12" rx="1.5" fill="currentColor" />{:else}<path d="M7 4.5v15l12-7.5z" fill="currentColor" />{/if}
          </svg>
          {playing ? t('dialogue.stop') : t('dialogue.listen')}
        </button>
        <label class="check"><input type="checkbox" bind:checked={slow} />{t('dialogue.slow')}</label>
        <label class="check"><input type="checkbox" bind:checked={showText} />{t('dialogue.text')}</label>
        <label class="check"><input type="checkbox" bind:checked={showTranslation} />{t('dialogue.translation')}</label>
      </div>
    {:else if part === null}
      <label class="check"><input type="checkbox" bind:checked={showTranslation} />{t('dialogue.translation')}</label>
    {/if}

    <ol class="dialogue-lines">
      {#each lines as line, i (i)}
        <li class:now={now === i} class:own={part !== null && line.who === part} class:waiting={turn === i}>
          <SayButton text={sayAll(line.text) ? spoken(line.text) : ''} {lang} who={line.who} />
          <div>
            {#if line.who}<span class="dialogue-who">{line.who}</span>{/if}
            {#if textShown(i)}
              <p class="dialogue-text" dir="ltr" lang={lang}><SayLine text={line.text} {lang} /></p>
            {:else if part === null}
              <p class="dialogue-hidden" aria-hidden="true"><span style:width={Math.min(100, 24 + line.text.length * 1.5) + '%'}></span></p>
            {/if}
            {#if line.translation && (part === null ? showTranslation : textShown(i) || turn === i)}<p class="dialogue-translation" dir="auto">{line.translation}</p>{/if}
            {#if turn === i}
              <div class="dialogue-turn">
                {#if !compared}
                  <p>{t('dialogue.yourTurn')}</p>
                  <button type="button" class="cf-btn cf-btn-primary cf-btn-small" onclick={compare}>{t('dialogue.compare')}</button>
                {:else}
                  <button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={compare}>{t('dialogue.compareAgain')}</button>
                  <button type="button" class="cf-btn cf-btn-primary cf-btn-small" onclick={() => goOn(i + 1)}>{t('dialogue.goOn')}</button>
                {/if}
              </div>
            {/if}
          </div>
        </li>
      {/each}
    </ol>

    {#if audible && people.length > 1}
      <div class="dialogue-part" role="group" aria-label={t('dialogue.practise')}>
        {#if part === null}
          <span>{t('dialogue.practise')}</span>
          {#each people as who (who)}<button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={() => take(who)}>{who}</button>{/each}
        {:else}
          {#if over}
            <span role="status">{t('dialogue.done')}</span>
            {#each people as who (who)}<button type="button" class="cf-btn cf-btn-secondary cf-btn-small" onclick={() => take(who)}>{who}</button>{/each}
          {/if}
          <button type="button" class="cf-btn cf-btn-ghost cf-btn-small" onclick={leave}>{t('dialogue.leave')}</button>
        {/if}
      </div>
    {/if}
  </section>
{/if}
