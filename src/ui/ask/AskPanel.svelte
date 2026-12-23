<script lang="ts">
  // The chat at the side: beside the page on a computer, over it on a phone.
  import { untrack } from 'svelte';
  import { ASK, ASK_PROVIDERS, askToPaste, type AskProvider } from '../../core/ask.ts';
  import { renderReply } from '../../core/markdown.ts';
  import { app, showToast } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { copyNow, copyText } from '../clipboard.ts';
  import { trapTab } from '../focusTrap.ts';
  import NavIcon from '../NavIcon.svelte';
  import { answer, ask, loadAsk, newChat, sendAsk, stopAsk } from './ask.svelte.ts';
  import AskSetup from './AskSetup.svelte';
  import { noHelpHere, openPage } from './page.ts';
  import { smallPicture } from '../picture.ts';

  void loadAsk();
  const page = $derived(openPage());
  const about = $derived(ask.leaveOut ? null : page);
  const ready = $derived(!!ask.keys[ask.provider]);
  /** No answer came, or only a part of one. */
  const canRetry = $derived(ready && !ask.busy && (ask.turns.at(-1)?.from === 'me' || ask.turns.at(-1)?.cut === true));
  const name = $derived(ASK[ask.provider].name);
  const ideas = $derived(
    !about ? [] : about.open ? ['hint', 'explain'] : ask.picked ? ['why', 'explain', 'example'] : app.route.name === 'homework' ? ['plan', 'quiz'] : ['explain', 'example', 'quiz']
  );

  let panel = $state<HTMLElement>();
  let field = $state<HTMLTextAreaElement>();
  let list = $state<HTMLElement>();
  let files = $state<HTMLInputElement>();
  let pasted = $state<AskProvider | null>(null);
  let byHand = $state('');

  const phone = matchMedia('(max-width: 699px)');
  let narrow = $state(phone.matches);
  $effect(() => {
    const change = () => (narrow = phone.matches);
    phone.addEventListener('change', change);
    return () => phone.removeEventListener('change', change);
  });

  // The keyboard of a phone lies over fixed boxes, so the panel follows the part that can be seen.
  $effect(() => {
    const seen = window.visualViewport;
    if (!narrow || !seen || !panel) return;
    const box = panel;
    const fit = () => {
      box.style.height = `${seen.height}px`;
      box.style.top = `${seen.offsetTop}px`;
    };
    fit();
    seen.addEventListener('resize', fit);
    seen.addEventListener('scroll', fit);
    document.documentElement.classList.add('cf-ask-over');
    return () => {
      seen.removeEventListener('resize', fit);
      seen.removeEventListener('scroll', fit);
      box.removeAttribute('style');
      document.documentElement.classList.remove('cf-ask-over');
    };
  });

  // Focus goes in when the panel opens and back to where it was when it closes.
  $effect(() => {
    const before = document.activeElement as HTMLElement | null;
    untrack(() => (matchMedia('(pointer: coarse)').matches ? panel : field ?? panel)?.focus({ preventScroll: true }));
    return () => (before?.isConnected ? before : document.querySelector<HTMLElement>('.cf-ask-btn'))?.focus({ preventScroll: true });
  });

  // Another page: the question that was picked there is no longer what is open.
  let last = JSON.stringify(untrack(() => app.route));
  $effect(() => {
    const now = JSON.stringify(app.route);
    if (now === last) return;
    last = now;
    ask.picked = null;
    ask.leaveOut = false;
    if (narrow) ask.open = false;
  });
  $effect(() => {
    if (noHelpHere()) ask.open = false;
  });

  // The new question moves up to the top and the answer grows under it, so it can be read from its start.
  let follow = true;
  $effect(() => {
    void [ask.live, ask.turns.length, ask.busy, ask.problem];
    if (!follow || !list) return;
    const question = [...list.querySelectorAll<HTMLElement>('.cf-ask-me')].at(-1);
    if (question) list.scrollTop = question.offsetTop - 12;
  });

  // Scrolling by hand ends that until the next question.
  $effect(() => {
    if (!list) return;
    const box = list;
    const byHand = () => (follow = false);
    box.addEventListener('wheel', byHand, { passive: true });
    box.addEventListener('touchmove', byHand, { passive: true });
    return () => {
      box.removeEventListener('wheel', byHand);
      box.removeEventListener('touchmove', byHand);
    };
  });

  function send(text: string) {
    if (!ready || ask.busy) return;
    follow = true;
    void sendAsk(text || (ask.picture ? t('ask.photoOnly') : ''), about);
  }
  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation();
      ask.open = false;
    } else if (narrow && panel) trapTab(event, panel);
  }
  function typed(event: KeyboardEvent) {
    // On a phone the return key makes a new line, as in every chat there.
    if (event.key !== 'Enter' || event.shiftKey || event.isComposing || matchMedia('(pointer: coarse)').matches) return;
    event.preventDefault();
    send(ask.draft);
  }
  async function photo(file: File | undefined) {
    if (files) files.value = '';
    if (!file) return;
    try {
      ask.picture = await smallPicture(file);
    } catch {
      showToast(t('ask.photoBad'));
    }
  }
  function takeAway(event: MouseEvent, p: AskProvider) {
    const text = askToPaste(ask.draft, about, { page: t('ask.pastePage'), hint: t('ask.pasteHint') });
    byHand = '';
    pasted = null;
    if (!text) return;
    if (copyNow(text)) pasted = p;
    else {
      event.preventDefault();
      byHand = text;
    }
  }
</script>

<!-- svelte-ignore a11y_no_noninteractive_element_interactions -->
<div class="cf-ask" role={narrow ? 'dialog' : 'complementary'} aria-modal={narrow ? 'true' : undefined} aria-label={t('ask.title')} tabindex="-1" bind:this={panel} onkeydown={keys}>
  <div class="cf-ask-head">
    {#if ask.setup}
      <button type="button" class="cf-icon-btn" aria-label={t('ask.back')} title={t('ask.back')} onclick={() => (ask.setup = false)}><NavIcon name="back" /></button>
      <h2>{t('ask.setup')}</h2>
    {:else}
      <h2>{t('ask.title')}{#if ready}{' '}<span class="cf-ask-dim">{name}</span>{/if}</h2>
      {#if ask.turns.length > 0}<button type="button" class="cf-icon-btn" aria-label={t('ask.new')} title={t('ask.new')} onclick={() => void newChat()}><NavIcon name="create" /></button>{/if}
      <button type="button" class="cf-icon-btn" aria-label={t('ask.setup')} title={t('ask.setup')} onclick={() => (ask.setup = true)}><NavIcon name="settings" /></button>
    {/if}
    <button type="button" class="cf-icon-btn" aria-label={t('shell.close')} onclick={() => (ask.open = false)}><NavIcon name="close" /></button>
  </div>

  {#if ask.setup}
    <div class="cf-ask-list"><AskSetup onready={() => (ask.setup = false)} /></div>
  {:else}
    <div class="cf-ask-list" bind:this={list}>
      {#if ask.turns.length === 0}<p class="cf-ask-start">{t('ask.start')}</p>{/if}
      {#each ask.turns as turn, i (i)}
        {#if turn.from === 'me'}
          <div class="cf-ask-me">
            <span class="sr-only">{t('ask.you')}:</span>
            {#if turn.about}<p class="cf-ask-on">{turn.about}</p>{/if}
            {#if turn.picture}<img src={`data:${turn.picture.type};base64,${turn.picture.data}`} alt={t('ask.photoAlt')} />{/if}
            <p>{turn.text}</p>
          </div>
        {:else}
          <article class="cf-ask-ai" aria-label={t('ask.answer')}>
            {@html renderReply(turn.text)}
            {#if turn.cut}<p class="cf-ask-dim">{t('ask.cut')}</p>{/if}
            <button type="button" class="link small" onclick={() => void copyText(turn.text).then((ok) => ok && showToast(t('common.copied')))}>{t('ask.copy')}</button>
          </article>
        {/if}
      {/each}
      {#if ask.busy}
        <article class="cf-ask-ai" aria-busy="true" aria-label={t('ask.answer')}>
          {#if ask.live}{@html renderReply(ask.live)}{:else}<p class="cf-ask-dim">{t('ask.thinking')}</p>{/if}
        </article>
      {/if}
      <div role="status">
        {#if ask.problem}
          <div class="cf-ask-problem">
            <p>{t(`ask.problem.${ask.problem}`, { name, company: ASK[ask.provider].company })}</p>
            {#if ask.problem === 'key' || ask.problem === 'model'}<button type="button" class="btn" onclick={() => (ask.setup = true)}>{t('ask.setup')}</button>{/if}
          </div>
        {/if}
      </div>
      {#if canRetry}<button type="button" class="btn cf-ask-retry" onclick={() => void answer(about)}>{t('ask.again')}</button>{/if}
    </div>

    <form class="cf-ask-form" onsubmit={(e) => { e.preventDefault(); send(ask.draft); }}>
      {#if page}
        {#if ask.leaveOut}
          <p class="cf-ask-along"><button type="button" class="link small" onclick={() => (ask.leaveOut = false)}>{t('ask.takeAlong')}</button></p>
        {:else}
          <p class="cf-ask-along"><span class="cf-ask-dim">{t('ask.goesAlong')}</span> <b>{page.label}</b> <button type="button" class="link small" onclick={() => (ask.leaveOut = true)}>{t('ask.leaveOut')}</button></p>
        {/if}
      {/if}
      {#if ready && ideas.length > 0 && !ask.busy && !ask.draft && ask.turns.at(-1)?.from !== 'me'}
        <div class="cf-ask-ideas">
          {#each ideas as idea (idea)}<button type="button" onclick={() => send(t(`ask.try.${idea}`))}>{t(`ask.try.${idea}`)}</button>{/each}
        </div>
      {/if}
      {#if ask.picture}
        <div class="cf-ask-photo">
          <img src={`data:${ask.picture.type};base64,${ask.picture.data}`} alt={t('ask.photoAlt')} />
          <button type="button" class="link small" onclick={() => (ask.picture = null)}>{t('ask.photoGone')}</button>
        </div>
      {/if}
      <div class="cf-ask-row">
        {#if ready}
          <button type="button" class="cf-icon-btn" aria-label={t('ask.photo')} title={t('ask.photo')} onclick={() => files?.click()}><NavIcon name="camera" /></button>
          <input type="file" accept="image/*" hidden bind:this={files} onchange={() => void photo(files?.files?.[0])} />
        {/if}
        <textarea rows={Math.min(6, ask.draft.split('\n').reduce((n, line) => n + 1 + Math.floor(line.length / 34), 0))} aria-label={t('ask.field')} placeholder={t('ask.placeholder')} bind:this={field} bind:value={ask.draft} onkeydown={typed}></textarea>
        {#if ask.busy}
          <button type="button" class="btn" onclick={stopAsk}>{t('ask.stop')}</button>
        {:else if ready}
          <button type="submit" class="btn primary cf-ask-send" aria-label={t('ask.send')} disabled={!ask.draft.trim() && !ask.picture}><NavIcon name="send" /></button>
        {/if}
      </div>
      {#if ready}
        <p class="cf-ask-foot cf-ask-dim">{t('ask.wrong')}</p>
      {:else if ask.loaded}
        <h3>{t('ask.paste')}</h3>
        <p class="cf-ask-note">{t('ask.pasteText')}</p>
        <div class="cf-ask-out">
          {#each ASK_PROVIDERS as p (p)}<a class="btn" href={ASK[p].site} target="_blank" rel="noopener noreferrer" onclick={(e) => takeAway(e, p)}>{t('ask.pasteIn', { name: ASK[p].name })}</a>{/each}
        </div>
        <div role="status">
          {#if pasted}<p class="cf-ask-done">{t('ask.pasted', { name: ASK[pasted].name })}</p>{/if}
          {#if byHand}<p>{t('ask.pasteFail')}</p><textarea readonly rows="4" aria-label={t('ask.pasteFail')} value={byHand}></textarea>{/if}
        </div>
        <h3>{t('ask.here')}</h3>
        <button type="button" class="link" onclick={() => (ask.setup = true)}>{t('ask.hereButton')}</button>
      {/if}
    </form>
  {/if}
</div>
