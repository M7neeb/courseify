<script lang="ts">
  // Lessons missed while away, one tap from being planned as homework.
  import { dayKey } from '../../core/activity.ts';
  import { dayAfter } from '../../core/homework.ts';
  import { changeTasks, homework } from '../../core/homeworkStore.svelte.ts';
  import { missedLessons, type Missed } from '../../core/missed.ts';
  import { fetchedLessons, schoolAbsences } from '../../core/schoolStore.svelte.ts';
  import { showToast } from '../../core/state.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText, dayName } from '../homework/days.ts';
  import { nextLessonOf } from '../homework/next.ts';
  import { subjectColor } from '../subjects/color.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  const KEY = 'courseify.missedSeen';
  function read(): string[] {
    try {
      const list: unknown = JSON.parse(localStorage.getItem(KEY) ?? '[]');
      return Array.isArray(list) ? list.filter((x): x is string => typeof x === 'string') : [];
    } catch {
      return [];
    }
  }
  let seen = $state(read());
  function settle(id: string) {
    seen = [...seen, id].slice(-80);
    try {
      localStorage.setItem(KEY, JSON.stringify(seen));
    } catch {
      /* it is offered again next time */
    }
  }

  const today = $derived(dayKey(new Date(clock.now)));
  const missed = $derived(homework.loaded ? missedLessons(schoolAbsences(), (day) => fetchedLessons(day) ?? [], today).filter((x) => !seen.includes(x.id) && !homework.tasks.some((y) => y.id === x.id)) : []);

  async function plan(x: Missed) {
    const at = new Date().toISOString();
    const due = nextLessonOf(x.subject) ?? dayAfter(today, 3);
    const text = t('missed.text', { days: x.days.map(dateText).join(', ') });
    await changeTasks((all) => [...all.filter((y) => y.id !== x.id), { id: x.id, kind: 'homework', subject: x.subject, text, due, hard: 2, createdAt: at, changedAt: at }]);
    settle(x.id);
    showToast(t('missed.done', { day: dayName(due, today) }));
  }
</script>

{#if missed.length > 0}
  <section class="cf-coming" aria-labelledby="home-missed" data-testid="catch-up">
    <h2 id="home-missed">{t('missed.title')}</h2>
    <p class="cf-muted cf-small">{t('missed.hint')}</p>
    <ul class="cf-missed">
      {#each missed as x (x.id)}
        <li style={subjectColor(x.subject)}>
          <span class="cf-task-text"><strong>{x.subject}</strong><span class="cf-muted cf-small">{x.days.map(dateText).join(', ')}</span></span>
          <span class="cf-missed-do"><button type="button" class="cf-btn cf-btn-secondary" aria-label={t('missed.addOne', { subject: x.subject })} onclick={() => void plan(x)}>{t('missed.add')}</button><button type="button" class="cf-link" aria-label={t('missed.dismissOne', { subject: x.subject })} onclick={() => settle(x.id)}>{t('missed.dismiss')}</button></span>
        </li>
      {/each}
    </ul>
  </section>
{/if}
