<script lang="ts">
  import { date, l, t } from '$lib/i18n';
  import type { PageData } from './$types';

  export let data: PageData;
  $: o = data.order;
  const usd = (cents: number) => `$${(cents / 100).toFixed(2)}`;
</script>

<svelte:head><title>{$t('Invoice {id}', { id: o.id })} | Telebey</title><meta name="robots" content="noindex" /></svelte:head>

<div class="tb-container invoice">
  <div class="btn-row no-print">
    <a class="btn btn--soft btn--small" href={$l('/billing')}>{$t('Back to bills')}</a>
    <button type="button" class="btn btn--small" on:click={() => print()}>{$t('Print or save as PDF')}</button>
  </div>
  <div class="sheet">
    <div class="row">
      <h1>{$t('Invoice')}</h1>
      <address><strong>Telebey</strong>{#each data.seller as line}<br />{line}{/each}</address>
    </div>
    <dl>
      <div><dt>{$t('Number')}</dt><dd>{o.id}</dd></div>
      <div><dt>{$t('Date')}</dt><dd>{$date(o.createdAt)}</dd></div>
      <div><dt>{$t('For')}</dt><dd>{#if data.buyer.length}{#each data.buyer as line, n}{#if n}<br />{/if}{line}{/each}{:else}{o.userName}<br />{o.userEmail}{/if}</dd></div>
      {#if o.shipping}<div><dt>{$t('Delivered to')}</dt><dd>{o.shipping.address}, {o.shipping.city} {o.shipping.postcode}, {o.shipping.country}</dd></div>{/if}
    </dl>
    <table>
      <thead><tr><th scope="col">{$t('Item')}</th><th scope="col">{$t('Amount')}</th></tr></thead>
      <tbody>
        {#each o.items as i}<tr><td>{i.quantity} × {$t(i.productName)}<div class="fine">{$t(i.variantName)}</div></td><td>{usd(i.unitPrice * i.quantity)}</td></tr>{/each}
      </tbody>
      <tfoot>
        <tr><th scope="row">{$t('Total')}</th><td>{usd(o.totalCents)} {o.currency}</td></tr>
        {#if o.refundedCents > 0}
          <tr><th scope="row">{$t('Paid back')}</th><td>−{usd(o.refundedCents)}</td></tr>
          <tr><th scope="row">{$t('You paid')}</th><td>{usd(o.totalCents - o.refundedCents)}</td></tr>
        {/if}
      </tfoot>
    </table>
  </div>
</div>

<style>
  .invoice { padding-block: 2rem 4rem; max-width: 820px; }
  .sheet { margin-top: 1.25rem; padding: clamp(1.25rem, 4vw, 2.5rem); border: 1.5px solid var(--line); border-radius: var(--r-m); }
  h1 { font-size: 2.2rem; }
  address { font-style: normal; text-align: end; }
  dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(12rem, 1fr)); gap: 1rem; margin: 1.75rem 0; }
  dt { color: var(--muted); font-size: 0.94rem; }
  dd { margin: 0; color: var(--ink); font-weight: 600; overflow-wrap: anywhere; }
  table { width: 100%; border-collapse: collapse; }
  th, td { padding: 0.7rem 0; border-bottom: 1.5px solid var(--line); text-align: start; vertical-align: top; }
  th:last-child, td:last-child { text-align: end; white-space: nowrap; }
  tfoot { color: var(--ink); font-weight: 700; }
  @media print {
    .no-print, :global(header), :global(footer) { display: none !important; }
    .sheet { border: 0; padding: 0; }
  }
</style>
