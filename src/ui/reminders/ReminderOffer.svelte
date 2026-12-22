<script lang="ts">
  // Home: offers reminders once there is something to be reminded of. "Not now" is kept.
  import { homework } from '../../core/homeworkStore.svelte.ts';
  import { school } from '../../core/schoolStore.svelte.ts';
  import { timetable } from '../../core/timetableStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { t } from '../../i18n/i18n.ts';
  import { obstacle, reminders, startReminders } from './reminders.svelte.ts';

  const KEY = 'courseify.remindersLater';
  let later = $state(localStorage.getItem(KEY) !== null);
  let why = $state(obstacle());
  const useful = $derived(school.logins.length > 0 || timetable.hours.length > 0 || homework.tasks.some((x) => !x.done));
  const shown = $derived(reminders.loaded && !reminders.on && !later && useful && (why === 'none' || why === 'install'));

  function dismiss() {
    later = true;
    localStorage.setItem(KEY, '1');
  }
  async function start() {
    try {
      if (await startReminders()) showToast(t('reminder.on'));
      else why = obstacle();
    } catch {
      showToast(t('reminder.failed'));
    }
  }
</script>

{#if shown}
  <section class="cf-reminder-offer" aria-labelledby="home-reminders">
    <div>
      <h2 id="home-reminders">{t('reminder.title')}</h2>
      <p>{t(why === 'install' ? 'reminder.install' : 'reminder.about')}</p>
    </div>
    <div class="cf-actions">
      {#if why === 'none'}<button type="button" class="cf-btn cf-btn-primary" disabled={reminders.busy} onclick={start}>{t('reminder.start')}</button>{/if}
      <button type="button" class="cf-btn cf-btn-secondary" onclick={dismiss}>{t('reminder.later')}</button>
    </div>
  </section>
{/if}
