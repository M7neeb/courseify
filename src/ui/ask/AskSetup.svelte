<script lang="ts">
  // Which chatbot answers, with which key and model. In the chat's own settings and on the Settings page.
  import { ASK, ASK_PROVIDERS } from '../../core/ask.ts';
  import { isShared } from '../../core/shared.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { ask, choose, loadAsk, modelOf, removeKey, setKey } from './ask.svelte.ts';

  let { onready }: { onready?: () => void } = $props();
  const id = $props.id();

  void loadAsk();
  let key = $state('');
  let bad = $state(false);
  const now = $derived(ASK[ask.provider]);
  const has = $derived(!!ask.keys[ask.provider]);

  async function keep(event: SubmitEvent) {
    event.preventDefault();
    bad = !(await setKey(key));
    if (bad) return;
    key = '';
    showToast(t('ask.keySaved'));
    onready?.();
  }
</script>

<div class="cf-ask-setup">
  <p class="cf-ask-note">{t('ask.hereText')}</p>
  <fieldset>
    <legend>{t('ask.with')}</legend>
    {#each ASK_PROVIDERS as p (p)}
      <label class="cf-choice"><input type="radio" name={`${id}-who`} value={p} checked={ask.provider === p} onchange={() => { bad = false; key = ''; void choose({ provider: p }); }} />{ASK[p].name} <span class="cf-ask-dim">({ASK[p].company})</span></label>
    {/each}
  </fieldset>

  {#if has}
    <p class="cf-ask-key">{t(isShared() ? 'ask.keyThereShared' : 'ask.keyThere', { name: now.name })} <button type="button" class="link small" onclick={() => void removeKey().then(() => showToast(t('ask.keyRemoved')))}>{t('ask.keyRemove')}</button></p>
  {:else}
    <form onsubmit={keep}>
      <label for={`${id}-key`}>{t('ask.key', { name: now.name })}</label>
      <input id={`${id}-key`} type="password" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder={`${now.keyStart}…`} bind:value={key} oninput={() => (bad = false)} aria-invalid={bad} aria-describedby={bad ? `${id}-bad` : undefined} />
      {#if bad}<p id={`${id}-bad`} class="cf-ask-bad" role="alert">{t('ask.keyBad', { name: now.name, start: now.keyStart })}</p>{/if}
      <div class="row">
        <button type="submit" class="btn primary" disabled={!key.trim()}>{t('ask.keySave')}</button>
        <a href={now.keys} target="_blank" rel="noopener noreferrer">{t('ask.keyGet', { company: now.company })}</a>
      </div>
    </form>
  {/if}

  <fieldset>
    <legend>{t('ask.model')}</legend>
    {#each now.models as m (m.id)}
      <label class="cf-choice"><input type="radio" name={`${id}-model`} value={m.id} checked={modelOf(ask.provider) === m.id} onchange={() => void choose({ model: m.id })} /><span>{m.name}<span class="cf-ask-dim cf-ask-cost">{t(`ask.cost.${m.cost}`)}</span></span></label>
    {/each}
  </fieldset>
  <p class="cf-ask-note">{t('ask.costNote', { company: now.company })}</p>
  <p class="cf-ask-note">{t('ask.privacy', { company: now.company })}</p>
  <p class="cf-ask-note">{t('ask.age')}</p>
</div>
