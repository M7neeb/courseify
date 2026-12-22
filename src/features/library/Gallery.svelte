<script lang="ts">
  // Every ready-made course in one place, by subject, each with a link to send on. New courses come
  // in through GitHub: anyone can suggest one, and it ships with the next version of the app.
  import { CATALOG } from '../../core/catalog.ts';
  import CourseCatalog from '../../ui/CourseCatalog.svelte';
  import { t } from '../../i18n/i18n.ts';

  let { id = '' }: { id?: string } = $props();

  const SUBMIT = 'https://github.com/M7neeb/courseify/issues/new?template=course.yml';
  const subjects = [...new Set(CATALOG.map((e) => e.subject))].sort((a, b) => a.localeCompare(b));
  let subject = $state('');
</script>

<section class="stack cf-gallery" data-testid="gallery">
  <div class="page-head"><h1>{t('gallery.title')}</h1></div>
  <p class="lead">{t('gallery.intro', { n: CATALOG.length })}</p>

  <div class="cf-gallery-filter" role="group" aria-label={t('gallery.subjects')}>
    <button type="button" class="cf-chip" aria-pressed={subject === ''} onclick={() => (subject = '')}>{t('gallery.all')}</button>
    {#each subjects as s (s)}
      <button type="button" class="cf-chip" aria-pressed={subject === s} onclick={() => (subject = s)}>{s}</button>
    {/each}
  </div>

  <CourseCatalog {subject} highlight={id} shareable titled={false} />

  <div class="cf-gallery-submit">
    <h2>{t('gallery.submitTitle')}</h2>
    <p class="muted">{t('gallery.submitText')}</p>
    <a class="btn" href={SUBMIT} target="_blank" rel="noopener">{t('gallery.submit')}</a>
  </div>
</section>
