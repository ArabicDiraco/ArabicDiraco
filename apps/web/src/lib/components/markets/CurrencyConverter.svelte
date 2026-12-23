<script lang="ts">
  import { CURRENCIES, amountText, convert, ratesTime, type Rates } from '$lib/markets/currencies';

  export let rates: Rates;
  export let from = 'AED';
  export let to = 'USD';
  /** Which currencies people can choose; all of them when left out. */
  export let codes: string[] | null = null;

  let amount: number | null = 1000;

  $: options = CURRENCIES.filter((c) => rates.perDollar[c.code] && (!codes || codes.includes(c.code)));
  $: result = convert(amount ?? 0, from, to, rates);
  $: one = convert(1, from, to, rates);
  $: back = convert(1, to, from, rates);

  function swap() {
    [from, to] = [to, from];
  }
</script>

<div class="converter">
  <div class="sides">
    <div class="side">
      <label for="cc-amount">Amount</label>
      <div class="row">
        <input id="cc-amount" class="ad-input" type="number" min="0" step="any" inputmode="decimal" bind:value={amount} />
        <select class="ad-input" bind:value={from} aria-label="From">
          {#each options as c (c.code)}<option value={c.code}>{c.code} · {c.name}</option>{/each}
        </select>
      </div>
    </div>

    <button type="button" class="swap" on:click={swap} aria-label="Swap the two currencies">
      <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5" />
      </svg>
    </button>

    <div class="side">
      <label for="cc-result">Is worth</label>
      <div class="row">
        <output id="cc-result" for="cc-amount">{amountText(result)}</output>
        <select class="ad-input" bind:value={to} aria-label="To">
          {#each options as c (c.code)}<option value={c.code}>{c.code} · {c.name}</option>{/each}
        </select>
      </div>
    </div>
  </div>
  <p class="one">1 {from} = {amountText(one)} {to} <span aria-hidden="true">·</span> 1 {to} = {amountText(back)} {from}</p>
  <p class="mk-note">
    World market prices from CoinGecko, {ratesTime(rates.at)}. A bank or exchange office adds its own costs, so you usually get a
    little less.
  </p>
</div>

<style>
  .converter {
    min-width: 0;
  }

  .sides {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr);
    align-items: end;
    gap: 0.75rem;
  }

  label {
    display: block;
    margin-bottom: 0.375rem;
    font-size: 0.875rem;
    font-weight: 600;
    color: var(--ad-text);
  }

  .row {
    display: grid;
    grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
    gap: 0.5rem;
  }

  input,
  output {
    font-weight: 700;
    font-variant-numeric: tabular-nums;
  }

  output {
    display: flex;
    align-items: center;
    padding: 0 0.875rem;
    border-radius: 12px;
    background: var(--ad-fill);
    color: var(--ad-ink);
    overflow-x: auto;
    scrollbar-width: none;
  }

  select {
    text-overflow: ellipsis;
  }

  .swap {
    display: inline-grid;
    place-items: center;
    width: 2.75rem;
    height: 2.75rem;
    margin-bottom: 0.125rem;
    border: 0;
    border-radius: 999px;
    background: var(--ad-ink);
    color: #ffffff;
    cursor: pointer;
  }

  .one {
    margin: 1rem 0 0;
    font-size: 0.9375rem;
    font-weight: 600;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .one span {
    margin: 0 0.25rem;
    color: var(--ad-muted);
  }

  .mk-note {
    margin-top: 0.375rem;
    max-width: 42rem;
    line-height: 1.55;
  }

  @media (max-width: 820px) {
    .sides {
      grid-template-columns: minmax(0, 1fr);
    }

    .swap {
      justify-self: center;
      margin: 0;
      rotate: 90deg;
    }

    .row {
      min-height: 3rem;
    }
  }
</style>
