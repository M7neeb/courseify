<script lang="ts">
  // Turns the reminders on and sets when they come.
  import { MORNINGS } from '../../core/reminders.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { obstacle, reminders, setReminders, startReminders, stopReminders, tryReminder } from './reminders.svelte.ts';

  let why = $state(obstacle());
  let failed = $state(false);

  async function start() {
    failed = false;
    try {
      if (!(await startReminders())) why = obstacle();
    } catch {
      failed = true;
    }
  }

  let trying = $state(false);
  async function send() {
    trying = true;
    const ok = await tryReminder();
    trying = false;
    showToast(t(ok ? 'reminder.trySent' : 'reminder.tryFailed'));
  }
</script>

<div class="cf-reminders">
  {#if why === 'none'}
    {#if !reminders.on}
      <p>{t('reminder.about')}</p>
      <button type="button" class="btn primary" disabled={reminders.busy || !reminders.loaded} onclick={start}>{t('reminder.start')}</button>
      {#if failed}<p class="cf-reminders-problem" role="alert">{t('reminder.failed')}</p>{/if}
    {:else}
      <p class="cf-reminders-on">{t('reminder.on')}</p>
      {#if reminders.behind}<p class="cf-reminders-problem" role="status">{t('reminder.behind')}</p>{/if}
      <div class="cf-reminders-row">
        <label class="check"><input type="checkbox" checked={reminders.prefs.evening !== ''} onchange={(e) => setReminders({ evening: e.currentTarget.checked ? '19:00' : '' })} />{t('reminder.evening')}</label>
        {#if reminders.prefs.evening}<input type="time" aria-label={t('reminder.eveningAt')} value={reminders.prefs.evening} onchange={(e) => { if (e.currentTarget.value) void setReminders({ evening: e.currentTarget.value }); }} />{/if}
        <p>{t('reminder.eveningHint')}</p>
      </div>
      <div class="cf-reminders-row">
        <label class="check"><input type="checkbox" checked={reminders.prefs.morning > 0} onchange={(e) => setReminders({ morning: e.currentTarget.checked ? 60 : 0 })} />{t('reminder.morning')}</label>
        {#if reminders.prefs.morning > 0}
          <select aria-label={t('reminder.morningAt')} value={reminders.prefs.morning} onchange={(e) => setReminders({ morning: Number(e.currentTarget.value) })}>
            {#each MORNINGS as n (n)}<option value={n}>{t('reminder.before', { n })}</option>{/each}
          </select>
        {/if}
        <p>{t('reminder.morningHint')}</p>
      </div>
      <div class="cf-reminders-row">
        <label class="check"><input type="checkbox" checked={reminders.prefs.study} onchange={(e) => setReminders({ study: e.currentTarget.checked })} />{t('reminder.studyOn')}</label>
        <p>{t('reminder.studyHint')}</p>
      </div>
      <div class="row">
        <button type="button" class="btn" disabled={trying} onclick={send}>{t('reminder.try')}</button>
        <button type="button" class="btn" onclick={() => void stopReminders()}>{t('reminder.stop')}</button>
      </div>
    {/if}
    <p class="muted small">{t('reminder.privacy')}</p>
  {:else}
    <p>{t(`reminder.${why}`)}</p>
  {/if}
</div>
