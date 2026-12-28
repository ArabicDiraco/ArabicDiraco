<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';

  export let data;

  type SortKey = 'name' | 'price' | 'rent' | 'net' | 'charge' | 'sales';
  /** On a phone the `wide` ones stand in small letters under the name of the area. */
  const COLUMNS: { key: SortKey; label: string; wide?: boolean }[] = [
    { key: 'name', label: 'Area' },
    { key: 'price', label: 'Price per sq ft' },
    { key: 'rent', label: 'Rent per sq ft a year', wide: true },
    { key: 'net', label: 'Yield after service charge' },
    { key: 'charge', label: 'Service charge per sq ft', wide: true },
    { key: 'sales', label: 'Sales counted', wide: true }
  ];

  let sort: SortKey = 'net';
  let down = true;
  let query = '';

  function sortBy(key: SortKey) {
    if (sort === key) down = !down;
    else [sort, down] = [key, key !== 'name'];
  }

  $: areas = data.areas
    .filter((a) => a.name.toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a, b) => {
      const order = sort === 'name' ? a.name.localeCompare(b.name, 'en') : a[sort] - b[sort];
      return down ? -order : order;
    });

  const number = (n: number, digits = 0) =>
    n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

  const formatAed = (n: number) => `AED ${number(Math.round(n))}`;

  function formatDay(iso: string): string {
    const d = new Date(iso);
    return Number.isNaN(d.getTime())
      ? iso
      : d.toLocaleDateString('en-US', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }

  const W = 720;
  const H = 260;
  const LEFT = 48;
  const RIGHT = 72;
  const TOP = 16;
  const BOTTOM = 28;
  const GRID = [60, 80, 100, 120];
  const x = (i: number) => LEFT + (i / (data.index.length - 1)) * (W - LEFT - RIGHT);
  const y = (v: number) => TOP + ((120 - v) / 60) * (H - TOP - BOTTOM);
  const line = data.index.map((p, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(p.value).toFixed(1)}`).join('');
  const last = data.index.length - 1;
  let at: number | null = null;

  function point(e: PointerEvent) {
    const box = (e.currentTarget as SVGElement).getBoundingClientRect();
    const px = ((e.clientX - box.left) / box.width) * W;
    at = Math.min(last, Math.max(0, Math.round(((px - LEFT) / (W - LEFT - RIGHT)) * last)));
  }

  function keys(e: KeyboardEvent) {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
    e.preventDefault();
    at = Math.min(last, Math.max(0, (at ?? last) + (e.key === 'ArrowRight' ? 1 : -1)));
  }

  const quarter = (q: string) => `Q${q.slice(5)} ${q.slice(0, 4)}`;
  $: change = Math.round((data.index[last].value / data.index[0].value - 1) * 100);
</script>

<SeoHead
  title="Dubai property market: real prices, rents and yields | HomeNet"
  description="What homes in Dubai really sold and rented for, per area, from the open records of the Dubai Land Department."
/>

<div class="mk-wrap">
  <a href="/homenet" class="mk-back">← Back to HomeNet</a>
  <h1>What Dubai homes really cost</h1>
  <p class="mk-lead">
    Counted from {number(data.city.sales)} registered sales and {number(data.city.contracts)} rental contracts of finished
    apartments, {formatDay(data.period.from)} to {formatDay(data.period.to)}.
  </p>

  <section class="mk-city">
    <dl>
      <div><dt>Price per sq ft</dt><dd>{formatAed(data.city.price)}</dd></div>
      <div><dt>Rent per sq ft a year</dt><dd>{formatAed(data.city.rent)}</dd></div>
      <div><dt>Yield before service charge</dt><dd>{number(data.city.gross, 1)}%</dd></div>
      <div><dt>Yield after service charge</dt><dd>{number(data.city.net, 1)}%</dd></div>
    </dl>
    <ul aria-label="Yield after service charge, by size">
      <li class="by-size" aria-hidden="true">Yield after service charge, by size</li>
      {#each data.beds as b}
        <li>
          <span>{b.beds ? `${b.beds} bed` : 'Studio'}</span>
          <strong>{number(b.net, 1)}%</strong>
        </li>
      {/each}
    </ul>
  </section>

  <section class="mk-section">
    <div class="mk-head">
      <h2>Prices per area</h2>
      <input class="mk-input" type="search" bind:value={query} placeholder="Find an area" aria-label="Find an area" />
    </div>
    <div class="mk-scroll">
      <table>
        <thead>
          <tr>
            {#each COLUMNS as c}
              <th scope="col" class:wide={c.wide} aria-sort={sort === c.key ? (down ? 'descending' : 'ascending') : undefined}>
                <button type="button" on:click={() => sortBy(c.key)}>
                  {c.label}<span aria-hidden="true">{sort === c.key ? (down ? '↓' : '↑') : ''}</span>
                </button>
              </th>
            {/each}
          </tr>
        </thead>
        <tbody>
          {#each areas as a (a.name)}
            <tr>
              <th scope="row">
                {a.name}
                <span class="under">Rent {formatAed(a.rent)} · charge {formatAed(a.charge)} · {number(a.sales)} sales</span>
              </th>
              <td>{formatAed(a.price)}</td>
              <td class="wide">{formatAed(a.rent)}</td>
              <td>{number(a.net, 1)}%</td>
              <td class="wide">{formatAed(a.charge)}</td>
              <td class="wide">{number(a.sales)}</td>
            </tr>
          {:else}
            <tr><td colspan={COLUMNS.length}>No area with that name.</td></tr>
          {/each}
        </tbody>
      </table>
    </div>
  </section>

  <section class="mk-section">
    <h2>Home prices since 2020</h2>
    <p class="mk-sub">
      Official price index for all homes, where the average of 2024 is 100. It rose {change}% from
      {quarter(data.index[0].quarter)} to {quarter(data.index[last].quarter)}.
    </p>
    <div class="mk-chart" dir="ltr">
      <!-- svelte-ignore a11y_no_noninteractive_tabindex, a11y_no_noninteractive_element_interactions -->
      <svg
        viewBox="0 0 {W} {H}"
        role="img"
        tabindex="0"
        aria-label="Home prices since 2020"
        on:pointermove={point}
        on:pointerleave={() => (at = null)}
        on:keydown={keys}
        on:blur={() => (at = null)}
      >
        {#each GRID as g}
          <line class="grid" x1={LEFT} x2={W - RIGHT} y1={y(g)} y2={y(g)} />
          <text class="tick" x={LEFT - 8} y={y(g) + 4} text-anchor="end">{g}</text>
        {/each}
        {#each data.index as p, i}
          {#if p.quarter.endsWith('Q1')}
            <text class="tick" x={x(i)} y={H - 8} text-anchor="middle">{p.quarter.slice(0, 4)}</text>
          {/if}
        {/each}
        <path class="line" d={line} />
        <circle class="dot" cx={x(last)} cy={y(data.index[last].value)} r="5" />
        {#if at === null}
          <text class="end" x={x(last) + 10} y={y(data.index[last].value) + 5}>
            {number(data.index[last].value, 1)}
          </text>
        {/if}
        {#if at !== null}
          <line class="cross" x1={x(at)} x2={x(at)} y1={TOP} y2={H - BOTTOM} />
          <circle class="dot" cx={x(at)} cy={y(data.index[at].value)} r="5" />
        {/if}
      </svg>
      {#if at !== null}
        <div class="mk-tip" role="status" style="left:clamp(4rem, {(x(at) / W) * 100}%, calc(100% - 4rem))">
          <strong>{number(data.index[at].value, 1)}</strong> {quarter(data.index[at].quarter)}
        </div>
      {/if}
    </div>
    <details>
      <summary>Show the numbers</summary>
      <div class="mk-scroll mk-small">
        <table>
          <thead><tr><th scope="col">Quarter</th><th scope="col">Index</th></tr></thead>
          <tbody>
            {#each data.index as p}
              <tr><th scope="row">{quarter(p.quarter)}</th><td>{number(p.value, 1)}</td></tr>
            {/each}
          </tbody>
        </table>
      </div>
    </details>
  </section>

  <section class="mk-source">
    <h2>Where the numbers come from</h2>
    <p>
      Prices, rents, yields and service charges:
      <a href={data.sources.publisher} target="_blank" rel="noopener">Taza</a>,
      <a href={data.sources.figures} target="_blank" rel="noopener">dubai-net-rental-yields</a>,
      <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="license noopener">CC BY 4.0</a>.
      Counted from open data of the Dubai Land Department.
    </p>
    <p>
      Price index: Dubai Data and Statistics Establishment and Dubai Land Department, Dubai Open Data Licence,
      <a href={data.sources.records} target="_blank" rel="noopener">data.dubai</a>
      (<a href={data.sources.index} target="_blank" rel="noopener">dubai-official-indices</a>).
    </p>
    <p>These publishers did not review or endorse HomeNet. The figures are averages from the past, not a valuation or advice.</p>
    <p><a href="/homenet/news">Real estate news &amp; insights</a></p>
  </section>
</div>

<style>
  .mk-wrap {
    padding: 1.5rem var(--gutter) 4rem;
  }

  .mk-back {
    display: inline-block;
    margin-bottom: 1rem;
    font-size: 0.88rem;
    font-weight: 600;
    color: #0071b3;
    text-decoration: none;
  }

  .mk-back:hover {
    text-decoration: underline;
  }

  h1 {
    font-size: clamp(1.8rem, 4vw, 2.7rem);
    margin: 0;
  }

  h2 {
    font-size: 1.45rem;
    margin: 0;
  }

  .mk-lead,
  .mk-sub {
    max-width: 62ch;
    margin: 0.75rem 0 0;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .mk-city {
    display: grid;
    grid-template-columns: 1.6fr 1fr;
    gap: 2rem;
    margin-top: 2rem;
    padding: 1.75rem;
    border-radius: 16px;
    background: #003268;
    color: #ffffff;
  }

  dl {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 1.5rem 2rem;
    margin: 0;
  }

  dt,
  .by-size {
    font-size: 0.85rem;
    opacity: 0.88;
  }

  dd {
    margin: 0.2rem 0 0;
    font-size: clamp(1.4rem, 3vw, 2rem);
    font-weight: 600;
  }

  ul {
    display: grid;
    align-content: center;
    gap: 0.55rem;
    margin: 0;
    padding: 0;
    list-style: none;
  }

  li:not(.by-size) {
    display: flex;
    justify-content: space-between;
    padding-bottom: 0.45rem;
    border-bottom: 1px solid rgba(255, 255, 255, 0.25);
  }

  .mk-section {
    margin-top: 3rem;
  }

  .mk-head {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
  }

  .mk-input {
    max-width: 16rem;
    width: 100%;
    padding: 0.6rem 0.9rem;
    border: 0;
    border-radius: 10px;
    background: var(--ad-fill);
    font: inherit;
    font-size: 0.92rem;
    color: var(--ad-ink);
  }

  .mk-scroll {
    margin-top: 1rem;
    overflow-x: auto;
  }

  .mk-small {
    max-width: 22rem;
    max-height: 20rem;
  }

  table {
    width: 100%;
    border-collapse: collapse;
    font-size: 0.92rem;
    font-variant-numeric: tabular-nums;
  }

  th,
  td {
    padding: 0.7rem 0.75rem;
    border-bottom: 1px solid var(--ad-line);
    text-align: end;
    white-space: nowrap;
  }

  th:first-child {
    text-align: start;
    font-weight: 600;
    color: var(--ad-ink);
  }

  .under {
    display: none;
  }

  @media (max-width: 760px) {
    .wide {
      display: none;
    }

    th,
    td {
      padding-inline: 0.5rem;
    }

    th:first-child {
      padding-inline-start: 0;
      white-space: normal;
    }

    .under {
      display: block;
      margin-top: 0.125rem;
      font-size: 0.8rem;
      font-weight: 400;
      line-height: 1.4;
      color: var(--ad-muted);
    }
  }

  thead th {
    font-size: 0.8rem;
    font-weight: 600;
    color: var(--ad-muted);
    vertical-align: bottom;
    white-space: normal;
  }

  thead button {
    padding: 0;
    border: none;
    background: none;
    font: inherit;
    color: inherit;
    text-align: inherit;
    cursor: pointer;
  }

  thead button:hover,
  thead [aria-sort] {
    color: #0071b3;
  }

  thead span {
    display: inline-block;
    width: 1em;
  }

  tbody tr:hover {
    background: var(--ad-fill);
  }

  .mk-chart {
    position: relative;
    margin-top: 1rem;
  }

  .mk-chart svg {
    display: block;
    width: 100%;
    height: auto;
    touch-action: pan-y;
  }

  .grid {
    stroke: var(--ad-line);
  }

  .cross {
    stroke: var(--ad-muted);
  }

  .line {
    fill: none;
    stroke: #0071b3;
    stroke-width: 2.5;
    stroke-linejoin: round;
    stroke-linecap: round;
  }

  .dot {
    fill: #0071b3;
    stroke: #ffffff;
    stroke-width: 2;
  }

  .tick {
    font-size: 12px;
    fill: var(--ad-muted);
  }

  .end {
    font-size: 14px;
    font-weight: 600;
    fill: var(--ad-ink);
  }

  .mk-tip {
    position: absolute;
    top: 0;
    translate: -50% 0;
    padding: 0.4rem 0.7rem;
    border-radius: 8px;
    background: var(--ad-ink);
    color: #ffffff;
    font-size: 0.82rem;
    white-space: nowrap;
    pointer-events: none;
  }

  summary {
    margin-top: 0.75rem;
    cursor: pointer;
    font-weight: 600;
    color: #0071b3;
  }

  .mk-source {
    margin-top: 3rem;
    font-size: 0.9rem;
    line-height: 1.6;
    color: var(--ad-muted);
  }

  .mk-source h2 {
    font-size: 1.1rem;
  }

  .mk-source p {
    max-width: 75ch;
    margin: 0.6rem 0 0;
  }

  .mk-source a {
    color: #0071b3;
    text-decoration: underline;
  }

  @media (max-width: 760px) {
    .mk-city {
      grid-template-columns: 1fr;
      padding: 1.25rem;
    }

    .tick {
      font-size: 20px;
    }

    .end {
      font-size: 22px;
    }

    .mk-scroll th:first-child {
      position: sticky;
      inset-inline-start: 0;
      background: #ffffff;
      white-space: normal;
    }
  }
</style>
