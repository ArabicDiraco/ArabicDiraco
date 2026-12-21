<script lang="ts">
  import Steps from '$lib/components/Steps.svelte';
  import { formatDate, formatMoney } from '$lib/payment';
  import type { PageData } from './$types';

  export let data: PageData;
  $: r = data.receipt;
</script>

<svelte:head>
  <title>Receipt {r.id} — Diraco Pay</title>
</svelte:head>

<section class="band">
  <div class="container narrow">
    {#if data.isNew}
      <h1>{r.status === 'Test' ? 'Test payment recorded' : 'Thank you, payment received'}</h1>
      <p>Keep this receipt number for your records.</p>
      <Steps current={3} />
    {:else}
      <a href="/payments" class="back">← My payments</a>
      <h1>Receipt</h1>
    {/if}
  </div>
</section>

<section class="section">
  <div class="container narrow">
    <div class="card card--wide receipt">
      <div class="top">
        <div>
          <p class="kicker">Receipt number</p>
          <p class="id">{r.id}</p>
        </div>
        <span class="status" class:status--test={r.status === 'Test'}>{r.status === 'Test' ? 'Test — no money taken' : 'Paid'}</span>
      </div>
      <p class="amount">{formatMoney(r.amount, r.currency)}</p>
      <dl class="details">
        <div><dt>Invoice or reference</dt><dd>{r.reference}</dd></div>
        <div><dt>Paid to</dt><dd>DIRACO</dd></div>
        <div><dt>Paid by</dt><dd>{r.payerName}</dd></div>
        <div><dt>Email</dt><dd>{r.payerEmail}</dd></div>
        <div><dt>Date</dt><dd>{formatDate(r.createdAtUtc)}</dd></div>
        {#if r.note}<div><dt>Note</dt><dd>{r.note}</dd></div>{/if}
      </dl>
      <div class="actions no-print">
        <button type="button" class="btn btn--secondary" on:click={() => window.print()}>Print receipt</button>
        <a href="/pay" class="btn btn--secondary">Pay another invoice</a>
      </div>
    </div>
  </div>
</section>

<style>
  .back {
    display: inline-block;
    margin-bottom: 0.75rem;
    font-size: 0.875rem;
    text-decoration: none;
  }

  .top {
    display: flex;
    justify-content: space-between;
    align-items: flex-start;
    gap: 1rem;
  }

  .id {
    margin: 0;
    font-family: var(--ad-heading-font);
    font-weight: 600;
    font-size: 1.125rem;
    color: var(--ad-ink);
  }

  .amount {
    margin: 1rem 0;
  }

  @media print {
    .no-print {
      display: none;
    }
  }
</style>
