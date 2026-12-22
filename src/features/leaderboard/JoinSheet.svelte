<script lang="ts">
  // Asks once, after the first game that would count, whether to join the public leaderboard, and
  // with which name. Also opened by every "Join the leaderboard" button.
  import { tick } from 'svelte';
  import { app } from '../../core/state.svelte.ts';
  import { nameProblem, tidyName, NAME_MAX } from '../../core/leaderboard/names.ts';
  import { trapTab } from '../../ui/focusTrap.ts';
  import { sync } from '../../ui/sync/sync.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { decline, join, lb, LbError } from './leaderboard.svelte.ts';

  let open = $state(false);
  let name = $state('');
  let error = $state('');
  let busy = $state(false);
  let panel = $state<HTMLElement | null>(null);
  let field = $state<HTMLInputElement | null>(null);
  let returnTo: HTMLElement | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    if (lb.ask && !open) {
      // A moment after the game ends, so the result is seen first.
      timer = setTimeout(() => void show(), 900);
      return () => clearTimeout(timer);
    }
  });

  async function show() {
    if (!lb.ask) return;
    returnTo = document.activeElement as HTMLElement | null;
    name = (app.settings.username?.trim() || app.settings.profileName.trim()).slice(0, NAME_MAX);
    error = '';
    open = true;
    await tick();
    field?.focus();
    field?.select();
  }

  function close() {
    open = false;
    returnTo?.focus?.();
  }

  async function no() {
    await decline();
    close();
  }

  async function yes(event: SubmitEvent) {
    event.preventDefault();
    const problem = nameProblem(name);
    if (problem) {
      error = t('lb.err.name_' + problem);
      field?.focus();
      return;
    }
    busy = true;
    error = '';
    try {
      await join(tidyName(name));
      close();
    } catch (e) {
      const code = e instanceof LbError ? e.code : 'offline';
      error = t('lb.err.' + code) === 'lb.err.' + code ? t('lb.err.server_error') : t('lb.err.' + code);
    } finally {
      busy = false;
    }
  }

  function keys(event: KeyboardEvent) {
    if (event.key === 'Escape' && !busy) {
      event.preventDefault();
      void no();
    } else trapTab(event, panel);
  }

  const preview = $derived(tidyName(name) || '…');
</script>

{#if open}
  <div class="cf-join-backdrop" role="presentation" onclick={() => !busy && void no()}></div>
  <div class="cf-join" role="dialog" aria-modal="true" aria-labelledby="cf-join-title" tabindex="-1" bind:this={panel} onkeydown={keys}>
    <h2 id="cf-join-title">{t('lb.join.title')}</h2>
    <p>{t('lb.join.text')}</p>
    <p class="cf-join-help">{t('lb.join.help')}</p>
    <form onsubmit={yes}>
      <label for="cf-join-name">{t('lb.join.name')}</label>
      <input
        id="cf-join-name"
        bind:this={field}
        bind:value={name}
        type="text"
        maxlength={NAME_MAX + 10}
        autocomplete="nickname"
        autocapitalize="words"
        spellcheck="false"
        aria-invalid={error ? 'true' : undefined}
        aria-describedby="cf-join-preview cf-join-error"
        oninput={() => (error = '')}
      />
      <p id="cf-join-preview" class="cf-join-preview">{t('lb.join.preview', { name: preview })}</p>
      <p id="cf-join-error" class="cf-join-error" role="alert">{error}</p>
      <div class="cf-join-actions">
        <button type="button" class="btn" disabled={busy} onclick={() => void no()}>{t('lb.join.no')}</button>
        <button type="submit" class="btn primary" disabled={busy}>{busy ? t('lb.join.busy') : t('lb.join.yes')}</button>
      </div>
    </form>
    {#if sync.configured && !sync.account.connected}<p class="cf-join-later">{t('lb.join.elsewhere')}</p>{/if}
    <p class="cf-join-later">{t('lb.join.later')}</p>
  </div>
{/if}
