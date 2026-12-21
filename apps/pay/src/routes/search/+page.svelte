<script lang="ts">
  import { formatDate, formatMoney } from '$lib/payment';
  import type { PageData } from './$types';

  export let data: PageData;
  $: r = data.results;
</script>

<svelte:head>
  <title>{r.query ? `${r.query} — ` : ''}Search — Diraco Pay</title>
  <meta name="robots" content="noindex" />
</svelte:head>

<section class="band">
  <div class="container narrow">
    <h1>Search</h1>
    {#if r.query}
      <p>{r.total} {r.total === 1 ? 'result' : 'results'} for “{r.query}”</p>
    {:else}
      <p>Use the search bar above to find an invoice or receipt number, or a question.</p>
    {/if}
  </div>
</section>

<section class="section">
  <div class="container narrow results">
    {#if r.query && r.total === 0}
      <div class="card card--wide empty">
        <h3>Nothing found</h3>
        <p>Check the number, or try fewer words. Receipts are only found on the device where you paid.</p>
        <div class="actions">
          <a href="/pay" class="btn">Pay an invoice</a>
          <a href="/help" class="btn btn--secondary">Help</a>
        </div>
      </div>
    {/if}

    {#if r.payments.length}
      <div>
        <p class="kicker">Your payments</p>
        <div class="list">
          {#each r.payments as p}
            <a href="/payments/{p.id}" class="card row">
              <div>
                <h3>{p.reference}</h3>
                <p>{p.id} · {formatDate(p.createdAtUtc)}</p>
              </div>
              <span class="money">{formatMoney(p.amount, p.currency)}</span>
            </a>
          {/each}
        </div>
      </div>
    {/if}

    {#if r.help.length}
      <div>
        <p class="kicker">Help</p>
        <div class="list">
          {#each r.help as h}
            <a href={h.href} class="card">
              <h3>{h.title}</h3>
              <p>{h.text}</p>
            </a>
          {/each}
        </div>
      </div>
    {/if}

    {#if r.pages.length}
      <div>
        <p class="kicker">Pages</p>
        <div class="list">
          {#each r.pages as pg}
            <a href={pg.href} class="card">
              <h3>{pg.title}</h3>
              <p>{pg.text}</p>
            </a>
          {/each}
        </div>
      </div>
    {/if}
  </div>
</section>

<style>
  .results {
    display: grid;
    gap: 2rem;
  }

  .list {
    display: grid;
    gap: 0.75rem;
  }

  .row {
    display: flex;
    justify-content: space-between;
    align-items: center;
    gap: 1rem;
  }

  .money {
    font-family: var(--ad-heading-font);
    font-weight: 600;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .empty {
    text-align: center;
    padding-block: 2.5rem;
  }

  .empty .actions {
    justify-content: center;
  }
</style>
