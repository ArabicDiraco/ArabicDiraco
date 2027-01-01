<script lang="ts">
  import { lang, t, tx } from '$lib/i18n';
  import { amount, buckets, niceTop, type Period, type UsageDay } from '$lib/usage';

  export let items: UsageDay[];
  export let lines: { id: string; label: string }[];
  /** Minutes between checks with the supplier, or null when readings are entered by hand. */
  export let everyMinutes: number | null;

  const PERIODS: [Period, string][] = [['day', tx('By day')], ['week', tx('By week')], ['month', tx('By month')]];
  let period: Period = 'day';
  let line = '';
  let country = '';
  let active = -1;
  let width = 0;

  $: countries = [...new Set(items.map((i) => i.country).filter(Boolean))].sort();
  $: ofLine = items.filter((i) => !line || i.simId === line);
  $: bars = buckets(ofLine.filter((i) => !country || i.country === country), period);
  $: most = Math.max(...bars.map((b) => b.usedMb));
  // Small amounts read better in MB. One unit for the whole chart.
  $: unit = most >= 1024 ? 'GB' : 'MB';
  $: size = unit === 'GB' ? 1024 : 1;
  $: top = niceTop(most / size) * size;
  $: axis = (mb: number) => `${Number((mb / size).toFixed(2))} ${unit}`;
  $: total = bars.reduce((n, b) => n + b.usedMb, 0);
  $: format = new Intl.DateTimeFormat($lang === 'ar' ? 'ar-u-nu-latn' : 'en-GB', period === 'month' ? { month: 'short', year: '2-digit', timeZone: 'UTC' } : { day: 'numeric', month: 'short', timeZone: 'UTC' });
  $: name = (start: string) => (period === 'week' ? $t('Week of {day}', { day: format.format(new Date(start)) }) : format.format(new Date(start)));
  $: every = Math.max(1, Math.ceil(bars.length / Math.max(2, Math.floor(width / 76))));
  $: byCountry = countries
    .map((c) => ({ country: c, usedMb: ofLine.filter((i) => i.country === c).reduce((n, i) => n + i.usedMb, 0) }))
    .filter((c) => c.usedMb > 0)
    .sort((a, b) => b.usedMb - a.usedMb);

  function key(e: KeyboardEvent) {
    const step = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const by = $lang === 'ar' ? -step : step;
    active = active < 0 ? bars.length - 1 : Math.min(bars.length - 1, Math.max(0, active + by));
  }
</script>

<div class="filters">
  <div class="seg" role="group" aria-label={$t('Period')}>
    {#each PERIODS as [key, label]}
      <button type="button" aria-pressed={period === key} on:click={() => { period = key; active = -1; }}>{$t(label)}</button>
    {/each}
  </div>
  {#if lines.length > 1}
    <select class="input" aria-label={$t('Line')} bind:value={line}>
      <option value="">{$t('All lines')}</option>
      {#each lines as s (s.id)}<option value={s.id}>{s.label}</option>{/each}
    </select>
  {/if}
  {#if countries.length > 1}
    <select class="input" aria-label={$t('Country')} bind:value={country}>
      <option value="">{$t('All countries')}</option>
      {#each countries as c}<option value={c}>{$t(c)}</option>{/each}
    </select>
  {/if}
</div>

{#if total === 0}
  <p class="muted">{$t('Nothing measured in this period.')}</p>
{:else}
  <p class="total"><strong>{amount(total)}</strong> {period === 'day' ? $t('in the last 30 days') : period === 'week' ? $t('in the last 12 weeks') : $t('in the last 12 months')}</p>
  <!-- svelte-ignore a11y-no-noninteractive-tabindex a11y-no-noninteractive-element-interactions -->
  <div class="plot" role="img" tabindex="0" aria-label={$t('Data used')} on:keydown={key} on:blur={() => (active = -1)} on:pointerleave={() => (active = -1)}>
    <div class="ticks" aria-hidden="true"><span>{axis(top)}</span><span>{axis(top / 2)}</span><span>0</span></div>
    <div class="area" bind:clientWidth={width}>
      <i class="line" style="top:0"></i><i class="line" style="top:50%"></i><i class="line base" style="top:100%"></i>
      {#each bars as b, n (b.start)}
        <!-- svelte-ignore a11y-no-static-element-interactions -->
        <div class="slot" class:on={active === n} on:pointerenter={() => (active = n)} on:pointerdown={() => (active = n)}>
          {#if b.usedMb > 0}<span style="height:{(b.usedMb / top) * 100}%"></span>{/if}
          {#if (bars.length - 1 - n) % every === 0}<small aria-hidden="true">{format.format(new Date(b.start))}</small>{/if}
        </div>
      {/each}
      {#if active >= 0}
        <div class="tip" style="inset-inline-start:clamp(4.5rem, {((active + 0.5) / bars.length) * 100}%, calc(100% - 4.5rem))">
          <strong>{amount(bars[active].usedMb)}</strong>{name(bars[active].start)}
        </div>
      {/if}
    </div>
  </div>
{/if}

{#if byCountry.length > 0 && !country}
  <h3>{$t('By country, last 12 months')}</h3>
  <ul>
    {#each byCountry as c}
      <li><span>{$t(c.country)}</span><i><b style="width:{(c.usedMb / byCountry[0].usedMb) * 100}%"></b></i><strong>{amount(c.usedMb)}</strong></li>
    {/each}
  </ul>
{/if}

{#if total > 0}
  <details>
    <summary>{$t('Show as a table')}</summary>
    <table>
      <thead><tr><th scope="col">{$t('Period')}</th><th scope="col">{$t('Data used')}</th></tr></thead>
      <tbody>{#each bars.filter((b) => b.usedMb > 0).reverse() as b (b.start)}<tr><td>{name(b.start)}</td><td>{amount(b.usedMb)}</td></tr>{/each}</tbody>
    </table>
  </details>
{/if}
<p class="fine">{everyMinutes ? $t('Your lines are checked every {n} minutes. Days are in UTC.', { n: everyMinutes }) : $t('We enter readings by hand, so your real use can be ahead of this.')}</p>

<style>
  .filters { display: flex; flex-wrap: wrap; gap: 0.6rem; margin-bottom: 1.1rem; }
  .filters .input { width: auto; max-width: 100%; min-height: 2.6rem; padding-block: 0.3rem; }
  .seg { display: flex; padding: 3px; border-radius: var(--r-s); background: var(--pale); }
  .seg button { padding: 0.35rem 0.85rem; border: 0; border-radius: 6px; background: none; color: var(--ink); font-weight: 600; white-space: nowrap; }
  .seg button[aria-pressed='true'] { background: var(--ink); color: #fff; }
  @media (max-width: 860px) {
    .filters { flex-wrap: nowrap; overflow-x: auto; overscroll-behavior-x: contain; padding-block: 4px; scrollbar-width: none; }
    .filters::-webkit-scrollbar { display: none; }
    .filters > * { flex: none; }
  }
  .total strong { font-family: var(--font-display); font-size: 1.5rem; color: var(--ink); }
  .plot { display: grid; grid-template-columns: auto minmax(0, 1fr); gap: 0.6rem; margin: 2.75rem 0 2.2rem; border-radius: 4px; }
  .ticks { display: flex; flex-direction: column; justify-content: space-between; margin-block: -0.7em; height: calc(180px + 1.4em); font-size: 0.85rem; line-height: 1.4; color: var(--muted); text-align: end; font-variant-numeric: tabular-nums; }
  .area { position: relative; display: flex; height: 180px; }
  .line { position: absolute; inset-inline: 0; height: 1px; background: var(--line); }
  .line.base { background: #aab7c6; }
  .slot { position: relative; flex: 1; display: flex; align-items: flex-end; justify-content: center; padding-inline: 1px; }
  .slot span { width: 100%; max-width: 24px; min-height: 2px; border-radius: 4px 4px 0 0; background: var(--deep); }
  .slot.on span { background: var(--ink); }
  .slot small { position: absolute; top: calc(100% + 0.4rem); inset-inline-end: 50%; transform: translateX(50%); white-space: nowrap; font-size: 0.85rem; color: var(--muted); }
  :global([dir='rtl']) .slot small { transform: translateX(-50%); }
  .tip { position: absolute; bottom: calc(100% + 6px); transform: translateX(-50%); display: grid; min-width: 6rem; padding: 0.35rem 0.6rem; border-radius: 6px; background: var(--ink); color: #fff; font-size: 0.85rem; text-align: center; white-space: nowrap; pointer-events: none; }
  :global([dir='rtl']) .tip { transform: translateX(50%); }
  h3 { margin: 1.5rem 0 0.6rem; font-size: 1.1rem; }
  ul { margin: 0; padding: 0; list-style: none; display: grid; gap: 0.5rem; }
  li { display: grid; grid-template-columns: minmax(6rem, 10rem) 1fr auto; gap: 0.8rem; align-items: center; }
  li i { height: 14px; }
  li b { display: block; height: 100%; min-width: 2px; border-start-end-radius: 4px; border-end-end-radius: 4px; background: var(--deep); }
  li strong { color: var(--ink); }
  details { margin: 1.1rem 0; }
  summary { font-weight: 700; color: var(--deep); cursor: pointer; }
  table { width: 100%; max-width: 26rem; margin-top: 0.6rem; border-collapse: collapse; }
  th, td { padding: 0.45rem 0; border-bottom: 1px solid var(--line); text-align: start; }
  th:last-child, td:last-child { text-align: end; }
</style>
