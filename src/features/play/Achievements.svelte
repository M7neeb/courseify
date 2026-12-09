<script lang="ts">
  // Every chess achievement, grouped, with the date each was earned. Locked ones say what to do.
  import Badge from '../../ui/chess/Badge.svelte';
  import { ACHIEVEMENTS, ACHIEVEMENT_CATEGORIES } from '../../core/achievements.ts';
  import { app } from '../../core/state.svelte.ts';
  import { chess } from './chessStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  const earned = $derived(chess.record.achievements ?? {});
  const count = $derived(ACHIEVEMENTS.filter((a) => earned[a.id]).length);

  function when(iso: string): string {
    try {
      return new Date(iso).toLocaleDateString(app.settings.uiLanguage === 'de' ? 'de-DE' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch {
      return iso.slice(0, 10);
    }
  }
</script>

<div class="cf-achievements">
  <div class="cf-achievements-head">
    <h2 class="cf-section-title">{t('achievements.title')}</h2>
    <p class="cf-achievements-count" data-testid="achievement-count">{t('achievements.count', { n: count, total: ACHIEVEMENTS.length })}</p>
    <div class="cf-achievements-meter" aria-hidden="true"><span style:width={(100 * count) / ACHIEVEMENTS.length + '%'}></span></div>
    <p class="muted small">{t('achievements.note')}</p>
  </div>

  {#each ACHIEVEMENT_CATEGORIES as cat (cat)}
    <section class="cf-achievement-group" aria-labelledby={'cf-ach-' + cat}>
      <h3 id={'cf-ach-' + cat}>{t('achievements.cat.' + cat)}</h3>
      <ul class="cf-achievement-list">
        {#each ACHIEVEMENTS.filter((a) => a.category === cat) as a (a.id)}
          <li class:earned={!!earned[a.id]} data-id={a.id}>
            <Badge category={a.category} tier={a.tier} earned={!!earned[a.id]} size={52} />
            <div class="cf-achievement-text">
              <p class="cf-achievement-name">{t('achievements.' + a.id + '.name')}</p>
              <p class="cf-achievement-how">{t('achievements.' + a.id + '.text')}</p>
              {#if earned[a.id]}<p class="cf-achievement-date">{t('achievements.earnedOn', { date: when(earned[a.id]!) })}</p>{/if}
            </div>
          </li>
        {/each}
      </ul>
    </section>
  {/each}
</div>
