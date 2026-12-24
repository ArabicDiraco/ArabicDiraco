<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import CurrencyConverter from '$components/markets/CurrencyConverter.svelte';
  import { CURRENCIES, KARATS, amountText, convert, goldGram, ratesTime } from '$lib/markets/currencies';

  export let data;

  /** In which currency the gold and the list are shown. */
  let base = 'AED';

  $: rates = data.rates;
  $: others = rates ? CURRENCIES.filter((c) => c.code !== base && rates.perDollar[c.code]) : [];
  $: baseName = CURRENCIES.find((c) => c.code === base)?.name ?? base;
</script>

<SeoHead
  title="Currencies and gold — Markets — Arabic Diraco"
  description="What the UAE dirham is worth today in dollars, euros, rupees and more, and the gold price per gram in 24, 22, 21 and 18 karat."
/>

<div class="au-page">
  <a class="ad-back" href="/markets">Markets</a>

  <header class="au-hero">
    <div>
      <p class="au-hero-small">What your money is worth</p>
      <h1 class="au-hero-big">Currencies and gold</h1>
    </div>
  </header>

  {#if rates}
    <section class="ad-card box" aria-labelledby="conv-h">
      <h2 id="conv-h">Convert</h2>
      <CurrencyConverter {rates} from="AED" to="USD" />
    </section>

    <div class="pick">
      <label for="base">Show prices in</label>
      <select id="base" class="ad-input" bind:value={base}>
        {#each CURRENCIES.filter((c) => rates?.perDollar[c.code]) as c (c.code)}<option value={c.code}>{c.code} · {c.name}</option>{/each}
      </select>
    </div>

    {#if rates.gold}
      <section class="au-section gold-section" aria-labelledby="gold-h">
        <h2 class="au-section-title" id="gold-h">Gold, per gram</h2>
        <ul class="gold">
          {#each KARATS as karat}
            <li>
              <span class="karat">{karat} karat</span>
              <strong>{amountText(goldGram(karat, base, rates))}</strong>
              <span class="cur">{base}</span>
            </li>
          {/each}
        </ul>
        <p class="mk-note">
          World market price, {ratesTime(rates.goldAt)}. In a shop you also pay for making the jewellery, and VAT.
          {#if rates.silver}One ounce of silver (31.1 grams) costs {amountText(convert(rates.silver, 'USD', base, rates))} {base}.{/if}
        </p>
      </section>
    {/if}

    <section class="au-section" aria-labelledby="list-h">
      <h2 class="au-section-title" id="list-h">{baseName} against other currencies</h2>
      <table class="mk-table">
        <caption class="sr-only">What one {baseName} is worth, and what the other currencies cost in {baseName}</caption>
        <thead>
          <tr><th scope="col">Currency</th><th scope="col">1 {base} is</th><th scope="col">Costs in {base}</th></tr>
        </thead>
        <tbody>
          {#each others as c (c.code)}
            <tr>
              <td><strong>{c.code}</strong> <span class="name">{c.name}</span></td>
              <td>{amountText(convert(1, base, c.code, rates))}</td>
              <td>{amountText(convert(1, c.code, base, rates))}</td>
            </tr>
          {/each}
        </tbody>
      </table>
      <p class="mk-note">Rates of {ratesTime(rates.at)}. Sources: the open Exchange API and CoinGecko. For information only: check the price of your bank or exchange office before you pay.</p>
    </section>
  {:else}
    <p class="mk-empty"><strong>The prices are not available right now</strong>Please try again in a few minutes.</p>
  {/if}
</div>

<style>
  .box {
    padding: 1.5rem;
  }

  .box h2 {
    margin: 0 0 1rem;
    font-family: var(--ad-heading-font);
    font-size: 1.25rem;
  }

  .pick {
    display: flex;
    align-items: center;
    flex-wrap: wrap;
    gap: 0.5rem 0.75rem;
    margin-top: 2.5rem;
  }

  .pick label {
    font-size: 0.9375rem;
    font-weight: 600;
  }

  .pick select {
    width: auto;
    max-width: 100%;
  }

  .gold-section {
    margin-top: 1.5rem;
  }

  .gold {
    display: grid;
    grid-template-columns: repeat(4, minmax(0, 1fr));
    gap: 0.75rem;
    margin: 1rem 0 0;
    padding: 0;
    list-style: none;
  }

  .gold li {
    display: grid;
    gap: 0.125rem;
    padding: 1.25rem;
    border-radius: 1rem;
    background: #fdf6e7;
  }

  .karat {
    font-size: 0.875rem;
    font-weight: 600;
    color: #7a5b18;
  }

  .gold strong {
    font-family: var(--ad-heading-font);
    font-size: 1.5rem;
    font-variant-numeric: tabular-nums;
    color: var(--ad-ink);
  }

  .cur {
    font-size: 0.8125rem;
    color: #7a5b18;
  }

  .mk-table {
    margin-top: 1rem;
  }

  .mk-table td {
    font-variant-numeric: tabular-nums;
  }

  .name {
    color: var(--ad-muted);
  }

  @media (max-width: 640px) {
    .gold {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }

    .box {
      margin-inline: calc(-1 * var(--gutter));
      border-radius: 0;
    }

    .name {
      display: block;
      font-size: 0.8125rem;
    }

    .mk-table th,
    .mk-table td:first-child {
      white-space: normal;
    }
  }
</style>
