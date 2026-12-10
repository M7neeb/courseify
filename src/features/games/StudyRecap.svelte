<script lang="ts">
  // After a round: each term that was in it, with its meaning and the lesson that teaches it.
  import type { StudyTerm } from '../../core/studyTerms.ts';
  import { t } from '../../i18n/i18n.ts';

  let { terms, courseId }: { terms: readonly StudyTerm[]; courseId: string } = $props();
</script>

<section class="cf-study-recap" aria-labelledby="cf-study-recap-h" data-testid="study-recap">
  <h2 id="cf-study-recap-h">{terms.length === 1 ? t('study.recapOne') : t('study.recap')}</h2>
  <dl>
    {#each terms as term (term.id)}
      <div>
        <dt>{term.term}</dt>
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
