<script lang="ts">
  // The leaderboard part of the own profile: join, show or hide, change the name, leave.
  import { formatHash } from '../../core/router.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { nameProblem, tidyName, NAME_MAX } from '../../core/leaderboard/names.ts';
  import { t } from '../../i18n/i18n.ts';
  import { account, lb, LbError, leave, loadLeaderboard, rename, setHidden } from './leaderboard.svelte.ts';

  $effect(() => void loadLeaderboard());

  const me = $derived(account());
  const joined = $derived(me?.choice === 'joined' && !lb.signedOut);

  let busy = $state(false);
  let error = $state('');
  let renaming = $state(false);
  let newName = $state('');
  let confirmLeave = $state(false);

  function problem(e: unknown): string {
    const code = e instanceof LbError ? e.code : 'offline';
    const text = t('lb.err.' + code);
    return text === 'lb.err.' + code ? t('lb.err.server_error') : text;
  }

  async function run(job: () => Promise<void>, done?: string) {
    busy = true;
    error = '';
    try {
      await job();
      if (done) showToast(done);
    } catch (e) {
      error = problem(e);
    } finally {
      busy = false;
    }
  }

  function startRename() {
    newName = me?.name ?? '';
    error = '';
    renaming = true;
  }

  async function saveName(event: SubmitEvent) {
    event.preventDefault();
    const issue = nameProblem(newName);
    if (issue) {
      error = t('lb.err.name_' + issue);
      return;
    }
    await run(async () => {
      await rename(tidyName(newName));
      renaming = false;
    }, t('lb.me.renamed'));
  }
</script>

<section class="cf-lb-mine" aria-labelledby="cf-lb-mine-title">
  <h2 id="cf-lb-mine-title">{t('lb.me.title')}</h2>
  {#if !lb.loaded}
    <p class="muted">{t('lb.loading')}</p>
  {:else if !joined}
    <p>{lb.signedOut ? t('lb.signedOut') : t('lb.me.notJoined')}</p>
    <div class="cf-lb-mine-actions">
      <button type="button" class="btn primary" onclick={() => (lb.ask = true)} data-testid="lb-join">{t('lb.joinCta')}</button>
    </div>
  {:else if me}
    <label class="cf-lb-mine-switch">
      <span>{t('lb.me.show')}</span>
      <input type="checkbox" role="switch" checked={!me.hidden} disabled={busy} onchange={(e) => void run(() => setHidden(!e.currentTarget.checked))} />
    </label>
    <p class="muted">{me.hidden ? t('lb.me.off') : t('lb.me.on', { name: `${me.name}#${me.tag}` })}</p>

    {#if renaming}
      <form class="cf-lb-mine-rename" onsubmit={saveName}>
        <label for="cf-lb-rename">{t('lb.join.name')}</label>
        <input id="cf-lb-rename" type="text" bind:value={newName} maxlength={NAME_MAX + 10} autocomplete="nickname" spellcheck="false" oninput={() => (error = '')} />
        <div class="cf-lb-mine-actions">
          <button type="submit" class="btn primary" disabled={busy}>{t('lb.me.save')}</button>
          <button type="button" class="btn" disabled={busy} onclick={() => ((renaming = false), (error = ''))}>{t('lb.me.cancel')}</button>
        </div>
      </form>
    {:else if confirmLeave}
      <div class="cf-lb-mine-confirm" role="alertdialog" aria-labelledby="cf-lb-leave-text">
        <p id="cf-lb-leave-text">{t('lb.me.leaveConfirm')}</p>
        <div class="cf-lb-mine-actions">
          <button type="button" class="btn danger" disabled={busy} onclick={() => void run(async () => { await leave(); confirmLeave = false; }, t('lb.me.left'))}>{t('lb.me.leave')}</button>
          <button type="button" class="btn" disabled={busy} onclick={() => (confirmLeave = false)}>{t('lb.me.cancel')}</button>
        </div>
      </div>
    {:else}
      <div class="cf-lb-mine-actions">
        {#if me.id && !me.hidden}<a class="btn" href={formatHash({ name: 'gamer', id: me.id })}>{t('lb.me.seeAsOthers')}</a>{/if}
        <button type="button" class="btn" onclick={startRename}>{t('lb.me.rename')}</button>
        <button type="button" class="link small" onclick={() => (confirmLeave = true)}>{t('lb.me.leave')}</button>
      </div>
    {/if}
  {/if}
  {#if error}<p class="cf-lb-mine-error" role="alert">{error}</p>{/if}
</section>
