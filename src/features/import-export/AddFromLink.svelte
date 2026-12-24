<script lang="ts">
  // Opened from a course link someone sent. Shows what the link holds and adds it only when asked;
  // nothing is saved just by opening the link.
  import { getCourse, navigate, saveCourse, showToast, stillHere } from '../../core/state.svelte.ts';
  import { decodeCourse } from '../../core/courseLink.ts';
  import { validateCourse } from '../../core/validate.ts';
  import type { Course } from '../../core/types.ts';
  import { t } from '../../i18n/i18n.ts';

  let { data }: { data: string } = $props();

  type View = { kind: 'reading' } | { kind: 'bad' } | { kind: 'ready'; course: Course };
  let view = $state.raw<View>({ kind: 'reading' });
  let saving = $state(false);

  $effect(() => {
    const link = data;
    view = { kind: 'reading' };
    void decodeCourse(link).then((value) => {
      if (link !== data) return;
      const check = value === null ? null : validateCourse(value);
      view = check?.ok && check.course ? { kind: 'ready', course: check.course } : { kind: 'bad' };
    });
  });

  const lessons = $derived(view.kind === 'ready' ? view.course.modules.reduce((n, m) => n + m.lessons.length, 0) : 0);
  const exists = $derived(view.kind === 'ready' && getCourse(view.course.id) !== undefined);

  async function add() {
    if (view.kind !== 'ready' || saving) return;
    saving = true;
    const course = view.course;
    const here = stillHere();
    await saveCourse(course);
    showToast(t('import.success', { title: course.title }));
    // Replacing the route also takes the course data out of the address bar.
    if (here()) navigate({ name: 'player', courseId: course.id });
  }
</script>

<section class="stack" data-testid="add-from-link">
  <h1>{t('link.title')}</h1>
  {#if view.kind === 'reading'}
    <p class="muted">{t('link.reading')}</p>
  {:else if view.kind === 'bad'}
    <p data-testid="link-bad">{t('link.bad')}</p>
    <div class="row"><a class="btn" href="#/import">{t('link.toImport')}</a></div>
  {:else}
    <div class="cf-link-course">
      <h2 data-testid="link-course-title">{view.course.title}</h2>
      <p class="muted">{t('link.size', { units: view.course.modules.length, lessons })}</p>
      <p class="small muted">{t('link.privacy')}</p>
    </div>
    {#if exists}<p class="small" data-testid="link-exists">{t('link.exists')}</p>{/if}
    <div class="row">
      <button type="button" class="btn primary" data-testid="link-add" disabled={saving} onclick={add}>{exists ? t('link.replace') : t('link.add')}</button>
      <a class="btn" href="#/home">{t('link.cancel')}</a>
    </div>
  {/if}
</section>
