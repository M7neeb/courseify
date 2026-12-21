<script lang="ts">
  // One mark of the speed test. They come in pairs that look alike (0 and 1, 2 and 3, ...).
  let { n }: { n: number } = $props();

  const RING = 'M20 8a12 12 0 1 0 0 24a12 12 0 1 0 0-24';
  const PATHS = [
    'M8 32L20 8L32 32',
    'M8 32L20 8L32 32M13 24H27',
    'M10 10H30V31',
    'M10 10H30V31H19',
    `${RING}M20 8V20`,
    `${RING}M20 20V32`,
    'M10 8V32M10 20H31',
    'M10 8V32M10 20H31M31 13V27',
    'M7 14L16 27L24 14L33 27',
    'M7 27L16 14L24 27L33 14',
    'M20 8V32M8 20H32',
    'M20 8V32M8 20H32V11',
    'M9 9L31 31M9 31H31',
    'M9 9L31 31M9 9H31'
  ];
</script>

<svg class="cf-speed-mark" viewBox="0 0 40 40" aria-hidden="true"><path d={PATHS[n]} /></svg>
