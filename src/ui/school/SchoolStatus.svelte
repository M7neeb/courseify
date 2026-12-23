<script lang="ts">
  // Which school apps are connected and how old their news is, with a button to ask again.
  import { refreshSchool, school } from '../../core/schoolStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { ago } from './ago.ts';
  import { t } from '../../i18n/i18n.ts';

  /** `here`: on the page of the school apps itself. */
  let { here = false }: { here?: boolean } = $props();
  const names = $derived([...new Set(school.logins.map((l) => t(`school.app.${l.app}`)))]);
  /** The oldest of them: nothing on the page is older than that. */
  const at = $derived(school.logins.map((l) => school.state[l.id]?.at ?? '').sort()[0]);
  const wrong = $derived(school.logins.filter((l) => school.state[l.id]?.problem));
</script>

{#if school.loaded}
  {#if school.logins.length === 0}
    <p class="cf-calendar-school"><a class="cf-link" href="#/school">{t('calendar.school')}</a></p>
  {:else}
    <div class="cf-status" data-testid="school-status">
      <p>{#if here}<strong>{names.join(', ')}</strong>{:else}<a href="#/school">{names.join(', ')}</a>{/if} <span class="cf-muted">{t('school.updated', { ago: ago(at, clock.now) })}</span></p>
      <button type="button" class="cf-link" disabled={school.busy} onclick={() => refreshSchool(true)}>{t(school.busy ? 'school.refreshing' : 'school.refresh')}</button>
      {#each wrong as l (l.id)}<p class="cf-school-problem">{t(`school.app.${l.app}`)}: {t(`school.error.${school.state[l.id]!.problem}`)}</p>{/each}
    </div>
  {/if}
{/if}
