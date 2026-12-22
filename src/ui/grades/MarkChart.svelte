<script lang="ts">
  // The marks of one subject over time: a dot for each, larger the more it counts, and the line of
  // the average they made. The best mark is on top in every scale. The list below says the same in words.
  import type { MarkScale, TrendPoint } from '../../core/grades.ts';
  import { markDay, number, withUnit } from './format.ts';
  import { t } from '../../i18n/i18n.ts';

  let { points, scale, name }: { points: TrendPoint[]; scale: MarkScale; name: string } = $props();

  const STEPS: Record<MarkScale, number[]> = { marks: [1, 2, 3, 4, 5, 6], points: [15, 10, 5, 0], percent: [100, 75, 50, 25, 0] };
  let width = $state(320);
  const height = 190;
  const left = 34;
  const right = 40;
  const top = 14;
  const bottom = 26;
  const steps = $derived(STEPS[scale]);
  const y = (value: number) => top + ((value - steps[0]!) / (steps.at(-1)! - steps[0]!)) * (height - top - bottom);
  const time = (day: string) => Date.parse(`${day}T12:00:00Z`);
  const from = $derived(time(points[0]!.mark.date));
  const span = $derived(time(points.at(-1)!.mark.date) - from);
  const x = (day: string) => (span === 0 ? (left + width - right) / 2 : left + 10 + ((time(day) - from) / span) * (width - left - right - 20));
  const dots = $derived(points.map((p) => ({ ...p, x: x(p.mark.date), y: y(p.mark.value), avg: y(p.now), r: p.mark.weight >= 2 ? 7.5 : p.mark.weight < 1 ? 4 : 5.5 })));
  // From one average to the next it steps: between two tests nothing changes.
  const line = $derived(dots.map((d, i) => (i === 0 ? `M${d.x} ${d.avg}` : `H${d.x}V${d.avg}`)).join(''));
  const last = $derived(dots.at(-1)!);

  let picked = $state<number | null>(null);
  const shown = $derived(picked === null ? null : (dots[picked] ?? null));
  function near(event: PointerEvent) {
    const at = event.clientX - (event.currentTarget as SVGElement).getBoundingClientRect().left;
    picked = dots.reduce((best, d, i) => (Math.abs(d.x - at) < Math.abs(dots[best]!.x - at) ? i : best), 0);
  }
</script>

<figure class="cf-markchart" bind:clientWidth={width}>
  <svg {width} {height} role="img" aria-label={t('grades.chartLabel', { subject: name, first: withUnit(points[0]!.now, scale), last: withUnit(points.at(-1)!.now, scale) })} onpointermove={near} onpointerdown={near} onpointerleave={() => (picked = null)}>
    {#each steps as s (s)}
      <line class="grid" x1={left} x2={width - right} y1={y(s)} y2={y(s)} />
      <text class="axis" x={left - 10} y={y(s)} text-anchor="end" dominant-baseline="central">{s}</text>
    {/each}
    {#if shown}<line class="here" x1={shown.x} x2={shown.x} y1={top} y2={height - bottom} />{/if}
    <path class="average" d={line} />
    {#each dots as d, i (d.mark.id)}<circle class="mark" class:oral={d.mark.oral} class:picked={picked === i} cx={d.x} cy={d.y} r={d.r} />{/each}
    <text class="now" x={last.x + 12} y={last.avg} dominant-baseline="central">{number(last.now)}</text>
    <text class="axis" x={span === 0 ? last.x : left} y={height - 8} text-anchor={span === 0 ? 'middle' : 'start'}>{markDay(points[0]!.mark.date)}</text>
    {#if span > 0}<text class="axis" x={width - right} y={height - 8} text-anchor="end">{markDay(points.at(-1)!.mark.date)}</text>{/if}
  </svg>
  <figcaption>
    {#if shown}<strong>{withUnit(shown.mark.value, scale)}</strong> {shown.mark.name || markDay(shown.mark.date)}. {shown.before === null ? t('grades.averageIs', { now: number(shown.now) }) : t('grades.moved', { before: number(shown.before), now: number(shown.now) })}
    {:else}<span class="key"><span class="dot" aria-hidden="true"></span>{t('grades.keyMark')}</span> {#if points.some((p) => p.mark.oral)}<span class="key"><span class="dot open" aria-hidden="true"></span>{t('grades.oral')}</span> {/if}<span class="key"><span class="stroke" aria-hidden="true"></span>{t('grades.keyAverage')}</span>{/if}
  </figcaption>
</figure>
