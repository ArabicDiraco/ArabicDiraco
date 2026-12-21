<script lang="ts">
  import { amountText } from '$lib/bank';

  /**
   * Sales per day (one currency, one series): thin bars with 4px rounded tops on the baseline, a 2px gap between bars,
   * a recessive grid, today's and the best day's value labelled, and a tooltip per bar on hover or focus.
   * A table with the same numbers sits underneath for screen readers.
   */
  export let days: { date: string; amount: string; count: number }[] = [];
  export let currency = 'AED';

  const W = 640, H = 200, top = 24, bottom = 26, left = 0;
  $: values = days.map((d) => Number(d.amount) || 0);
  $: max = Math.max(...values, 0);
  $: nice = niceMax(max);
  $: step = days.length ? (W - left) / days.length : 0;
  $: bar = Math.max(4, step - 2 - Math.min(18, step * 0.35));
  $: best = values.indexOf(max);
  let hover = -1;

  function niceMax(v: number) {
    if (v <= 0) return 1;
    const p = 10 ** Math.floor(Math.log10(v));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10) * p;
  }
  const y = (v: number) => top + (H - top - bottom) * (1 - v / nice);
  const day = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const weekday = (iso: string) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { weekday: 'short', timeZone: 'UTC' }).charAt(0);
  // a bar with a 4px rounded top, anchored square on the baseline
  function path(x: number, w: number, v: number) {
    const y0 = H - bottom, y1 = Math.min(y(v), y0 - 1), r = Math.min(4, w / 2, y0 - y1);
    return `M${x},${y0}V${y1 + r}Q${x},${y1} ${x + r},${y1}H${x + w - r}Q${x + w},${y1} ${x + w},${y1 + r}V${y0}Z`;
  }
</script>

<div class="chart">
  <svg viewBox="0 0 {W} {H}" role="img" aria-label="Sales per day, last {days.length} days, in {currency}">
    <line x1="0" x2={W} y1={y(nice)} y2={y(nice)} class="grid" />
    <line x1="0" x2={W} y1={y(nice / 2)} y2={y(nice / 2)} class="grid" />
    <text x="0" y={y(nice) - 6} class="tick">{amountText(nice.toFixed(2), currency)}</text>
    <line x1="0" x2={W} y1={H - bottom} y2={H - bottom} class="base" />
    {#each days as d, i}
      {@const x = left + i * step + (step - bar) / 2}
      <g
        class="col"
        class:dim={hover !== -1 && hover !== i}
        role="button"
        tabindex="0"
        aria-label="{day(d.date)}: {amountText(d.amount, currency)} {currency}, {d.count} payments"
        on:mouseenter={() => (hover = i)}
        on:mouseleave={() => (hover = -1)}
        on:focus={() => (hover = i)}
        on:blur={() => (hover = -1)}
      >
        <rect x={left + i * step} y="0" width={step} height={H} fill="transparent" />
        {#if values[i] > 0}<path d={path(x, bar, values[i])} class="bar" />{/if}
        <text x={x + bar / 2} y={H - 8} class="tick" text-anchor="middle" class:today={i === days.length - 1}>{i === days.length - 1 ? 'Today' : weekday(d.date)}</text>
        {#if values[i] > 0 && (i === days.length - 1 || i === best) && hover === -1}
          <text x={x + bar / 2} y={y(values[i]) - 7} class="val" text-anchor="middle">{amountText(d.amount, currency)}</text>
        {/if}
      </g>
    {/each}
  </svg>
  {#if hover !== -1 && days[hover]}
    <div class="tip" style="left: {((left + hover * step + step / 2) / W) * 100}%; top: {(Math.max(y(values[hover]), top) / H) * 100}%">
      <b>{amountText(days[hover].amount, currency)} {currency}</b>
      <span>{day(days[hover].date)} · {days[hover].count} {days[hover].count === 1 ? 'payment' : 'payments'}</span>
    </div>
  {/if}
  <table class="sr-only">
    <caption>Sales per day in {currency}</caption>
    <thead><tr><th>Day</th><th>Sales</th><th>Payments</th></tr></thead>
    <tbody>{#each days as d}<tr><td>{day(d.date)}</td><td>{d.amount} {currency}</td><td>{d.count}</td></tr>{/each}</tbody>
  </table>
</div>

<style>
  .chart { position: relative; }
  svg { display: block; width: 100%; height: auto; overflow: visible; }
  .grid { stroke: var(--ad-line); stroke-width: 1; stroke-dasharray: 3 4; }
  .base { stroke: #d9dbe0; stroke-width: 1; }
  .bar { fill: #257de0; }
  .col { outline: none; cursor: default; }
  .col.dim .bar { opacity: 0.35; }
  .col:focus-visible .bar { stroke: var(--ad-ink); stroke-width: 2; }
  .tick { font-size: 11px; fill: var(--ad-muted); font-family: var(--font-sans); }
  .tick.today { fill: var(--ad-ink); font-weight: 600; }
  .val { font-size: 11px; font-weight: 600; fill: var(--ad-text); font-family: var(--font-sans); font-variant-numeric: tabular-nums; }
  .tip { position: absolute; transform: translate(-50%, calc(-100% - 10px)); display: grid; gap: 0.125rem; padding: 0.5rem 0.75rem; border-radius: 10px; background: #ffffff; border: 1px solid var(--ad-border); font-size: 0.75rem; color: var(--ad-muted); white-space: nowrap; pointer-events: none; }
  .tip b { font-size: 0.875rem; color: var(--ad-ink); font-variant-numeric: tabular-nums; }
  .sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
</style>
