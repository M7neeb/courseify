<script lang="ts">
  // The normal curve of IQ scores from 55 to 145, with the score's likely range shaded and the
  // score itself marked. Values outside that span sit at its edge.
  import { t } from '../../i18n/i18n.ts';
  import type { IqDisplay } from '../../core/iq/types.ts';

  let { d }: { d: IqDisplay } = $props();

  const LO = 55;
  const HI = 145;
  const W = 320;
  const BASE = 96;
  const x = (iq: number) => 10 + ((Math.min(HI, Math.max(LO, iq)) - LO) / (HI - LO)) * (W - 20);
  const y = (iq: number) => BASE - 78 * Math.exp(-(((iq - 100) / 15) ** 2) / 2);
  const steps = Array.from({ length: 91 }, (_, i) => LO + i);
  const curve = steps.map((iq) => `${x(iq).toFixed(1)},${y(iq).toFixed(1)}`).join(' ');

  const range = $derived.by(() => {
    const from = Math.max(LO, d.low);
    const to = Math.min(HI, d.high);
    const top = steps.filter((iq) => iq >= from && iq <= to).map((iq) => `${x(iq).toFixed(1)},${y(iq).toFixed(1)}`);
    return `${x(from).toFixed(1)},${BASE} ${top.join(' ')} ${x(to).toFixed(1)},${BASE}`;
  });
</script>

<svg class="cf-iq-curve" data-testid="iq-curve" viewBox="0 0 {W} 118" role="img" aria-label={t('tests.result.curve')}>
  <polygon class="area" points="{x(LO)},{BASE} {curve} {x(HI)},{BASE}" />
  <polygon class="range" data-mark="range" points={range} />
  <polyline class="line" points={curve} />
  <line class="base" x1={x(LO)} y1={BASE} x2={x(HI)} y2={BASE} />
  {#each [70, 85, 100, 115, 130] as tick (tick)}
    <line class="tick" x1={x(tick)} y1={BASE} x2={x(tick)} y2={BASE + 4} />
    <text class="tick-label" x={x(tick)} y={BASE + 16} text-anchor="middle">{tick}</text>
  {/each}
  <line class="score" data-mark="score" x1={x(d.iq)} y1={BASE} x2={x(d.iq)} y2={Math.min(y(Math.min(HI, Math.max(LO, d.iq))), BASE) - 8} />
  <circle class="score-dot" cx={x(d.iq)} cy={Math.min(y(Math.min(HI, Math.max(LO, d.iq))), BASE) - 8} r="3.5" />
</svg>
