<script lang="ts">
  // What Courseify has on a topic: lessons, drills and own cards, as links in a row.
  import type { Source } from '../../core/practiceTest.ts';
  import { t } from '../../i18n/i18n.ts';

  let { sources, max }: { sources: readonly Source[]; max: number } = $props();
  const link = (s: Source) =>
    s.kind === 'lesson'
      ? { href: `#/course/${encodeURIComponent(s.courseId)}/${encodeURIComponent(s.lessonId)}`, text: s.title }
      : s.kind === 'drill'
        ? { href: `#/drills/${s.drill}`, text: t('paper.drill', { name: t(`drill.${s.drill}.name`) }) }
        : { href: `#/my-cards/learn/${encodeURIComponent(s.deck)}`, text: t('paper.cards', { deck: s.deck }) };
  // One of each kind before the second lesson.
  const shown = $derived([...sources.map((s, i) => ({ s, order: sources.slice(0, i).filter((x) => x.kind === s.kind).length }))].sort((a, b) => a.order - b.order).slice(0, max).map((x) => link(x.s)));
</script>

<span class="cf-sources">{#each shown as x (x.href)}<a href={x.href}>{x.text}</a>{/each}{#if sources.length > shown.length}<span class="cf-muted">{t('paper.moreSources', { n: sources.length - shown.length })}</span>{/if}</span>
