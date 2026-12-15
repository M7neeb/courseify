<script lang="ts">
  // After a round: each term that was in it, with its meaning and the lesson that teaches it.
  // Terms that need practice (their lesson has reviews due or wrong answers, or the word was lost
  // here before) carry a "To review" mark, so the link to the lesson is the obvious next step.
  import type { StudyTerm } from '../../core/studyTerms.ts';
  import { isWeak } from '../../core/termFocus.ts';
  import { focusFor } from './studyStore.svelte.ts';
  import { t } from '../../i18n/i18n.ts';

  let { terms, courseId }: { terms: readonly StudyTerm[]; courseId: string } = $props();
  const focus = $derived(focusFor(courseId));
</script>

<section class="cf-study-recap" aria-labelledby="cf-study-recap-h" data-testid="study-recap">
  <h2 id="cf-study-recap-h">{terms.length === 1 ? t('study.recapOne') : t('study.recap')}</h2>
  <dl>
    {#each terms as term (term.id)}
      <div>
        <dt>{term.term}{#if isWeak(term, focus)} <span class="cf-study-due" data-testid="study-due">{t('study.toReview')}</span>{/if}</dt>
        <dd>
          {term.meaning}
          {#if term.lessonId}
            <a href={`#/course/${encodeURIComponent(courseId)}/${encodeURIComponent(term.lessonId)}`}>{t('study.openLesson')}</a>
          {/if}
        </dd>
      </div>
    {/each}
  </dl>
</section>
