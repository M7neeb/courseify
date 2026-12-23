<script lang="ts">
  // How many school days are left until the next holidays.
  import { dayKey } from '../../core/activity.ts';
  import { nextBreak } from '../../core/schoolNow.ts';
  import { schoolHolidays } from '../../core/schoolStore.svelte.ts';
  import { today as clock } from '../../core/today.svelte.ts';
  import { dateText } from '../homework/days.ts';
  import { t } from '../../i18n/i18n.ts';

  const next = $derived(nextBreak(schoolHolidays(), dayKey(new Date(clock.now))));
</script>

{#if next}<p class="cf-until" data-testid="until-break">{t(next.days === 1 ? 'until.one' : 'until.many', { n: next.days, name: next.holiday.title })} <span class="cf-muted">{t('until.from', { day: dateText(next.holiday.day) })}</span></p>{/if}
