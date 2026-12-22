<script lang="ts">
  // The weekly timetable, one list per weekday with today marked.
  import { untrack } from 'svelte';
  import { dayKey } from '../../core/activity.ts';
  import { app, showToast, updateSettings } from '../../core/state.svelte.ts';
  import { addLesson, editLesson, weekday, weekPlan, type ClassHour, type NewLesson } from '../../core/timetable.ts';
  import { bringBackHour, changeTimetable, loadTimetable, timetable } from '../../core/timetableStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { weekdayName } from '../../ui/homework/days.ts';
  import HourForm from './HourForm.svelte';
  import { t } from '../../i18n/i18n.ts';

  let blocked = $state(false);
  void loadTimetable().catch(() => (blocked = true));

  const plan = $derived(weekPlan(timetable.hours));
  const today = $derived(weekday(dayKey(new Date(clock.now))));
  const back = $derived(app.settings.schoolBack > dayKey(new Date(clock.now)) ? app.settings.schoolBack : '');
  // Its own value: while a year is typed the date passes through the year 2.
  let backField = $state(untrack(() => back));
  function saveBack() {
    if (backField === '' || backField > dayKey(new Date())) void updateSettings({ schoolBack: backField });
  }
  let adding = $state(false);
  let editing = $state('');

  async function add(hour: NewLesson) {
    // First, or the form closes with the first lesson and forgets the times.
    adding = true;
    await changeTimetable((all) => addLesson(all, hour));
  }
  async function save(id: string, hour: NewLesson) {
    await changeTimetable((all) => editLesson(all, id, hour));
    editing = '';
  }
  async function remove(hour: ClassHour) {
    const copy = $state.snapshot(hour) as ClassHour;
    editing = '';
    await changeTimetable((all) => all.filter((x) => x.id !== copy.id));
    showToast(t('homework.deleted'), { actionLabel: t('common.undo'), onAction: () => void bringBackHour(copy) });
  }
</script>

<section class="stack cf-homework">
  <div class="page-head">
    <div class="page-title-group">
      <h1>{t('timetable.title')}</h1>
      <p class="muted page-intro">{t('timetable.intro')}</p>
    </div>
  </div>

  {#if blocked}
    <p role="alert">{t('timetable.blocked')}</p>
  {:else if timetable.loaded}
    {#if timetable.hours.length > 0 && !adding}
      <div class="cf-actions"><button type="button" class="cf-btn cf-btn-primary" onclick={() => (adding = true)}>{t('timetable.new')}</button></div>
    {:else}
      <HourForm onSave={add} onCancel={timetable.hours.length > 0 ? () => (adding = false) : undefined} />
    {/if}

    {#each plan as d (d.day)}
      <section class="cf-homework-day" aria-labelledby="day-{d.day}" data-testid="school-day">
        <h2 id="day-{d.day}">{weekdayName(d.day)}{#if d.day === today}<span class="cf-timetable-today">{t('homework.today')}</span>{/if}</h2>
        <ul>
          {#each d.lessons as hour (hour.id)}
            <li>
              {#if editing === hour.id}
                <HourForm {hour} onSave={(next) => save(hour.id, next)} onCancel={() => (editing = '')} onDelete={() => remove(hour)} />
              {:else}
                <div class="cf-timetable-hour">
                  <span class="cf-timetable-time">{hour.start}<span class="sr-only">{t('timetable.until')}</span><span>{hour.end}</span></span>
                  <span class="cf-task-text"><span>{hour.subject}</span>{#if hour.room}<span class="cf-muted cf-small">{t('timetable.inRoom', { room: hour.room })}</span>{/if}</span>
                  <span class="cf-grades-do"><button type="button" class="cf-link" aria-label={t('mycards.editLabel', { card: `${hour.subject}, ${weekdayName(d.day)} ${hour.start}` })} onclick={() => (editing = hour.id)}>{t('mycards.edit')}</button></span>
                </div>
              {/if}
            </li>
          {/each}
        </ul>
      </section>
    {/each}

    {#if timetable.hours.length > 0}
      <section class="cf-homework-day" aria-labelledby="holidays">
        <h2 id="holidays">{t('timetable.holidays')}</h2>
        <div class="cf-gradeform">
          <label class="cf-field"><span>{t('timetable.back')}</span><input type="date" min={dayKey(new Date(clock.now))} bind:value={backField} onchange={saveBack} /></label>
          <p class="cf-gradeform-wide cf-muted cf-small">{t('timetable.backHint')}</p>
          {#if back}<div class="cf-actions cf-gradeform-wide"><button type="button" class="cf-link" onclick={() => { backField = ''; saveBack(); }}>{t('timetable.noHolidays')}</button></div>{/if}
        </div>
      </section>
    {/if}
  {/if}
</section>
