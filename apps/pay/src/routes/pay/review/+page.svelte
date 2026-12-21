<script lang="ts">
  import Steps from '$lib/components/Steps.svelte';
  import { formatMoney } from '$lib/payment';
  import type { PageData } from './$types';

  export let data: PageData;
  $: d = data.details;
  let busy = false;
</script>

<svelte:head>
  <title>Review your payment — Diraco Pay</title>
</svelte:head>

<section class="band">
  <div class="container narrow">
    <h1>Review your payment</h1>
    <p>Check the details. You can still change them.</p>
    <Steps current={2} />
  </div>
</section>

<section class="section">
  <div class="container narrow">
    <div class="card card--wide">
      <p class="kicker">You pay</p>
      <p class="amount">{formatMoney(d.amount, d.currency)}</p>
      <dl class="details">
        <div><dt>Invoice or reference</dt><dd>{d.reference}</dd></div>
        <div><dt>To</dt><dd>DIRACO</dd></div>
        <div><dt>From</dt><dd>{d.payerName}</dd></div>
        <div><dt>Receipt to</dt><dd>{d.payerEmail}</dd></div>
        {#if d.note}<div><dt>Note</dt><dd>{d.note}</dd></div>{/if}
      </dl>

      <form method="POST" on:submit={() => (busy = true)}>
        <div class="actions">
          <button type="submit" class="btn" disabled={busy}>{data.testMode ? 'Confirm test payment' : `Pay ${formatMoney(d.amount, d.currency)}`}</button>
          <a href="/pay" class="btn btn--secondary">Change details</a>
        </div>
      </form>
      {#if data.testMode}
        <p class="fine">Test mode: confirming creates a test receipt. No money is taken.</p>
      {/if}
    </div>
  </div>
</section>

<style>
  .amount {
    margin: 0 0 1rem;
  }

  .fine {
    margin: 1rem 0 0;
    font-size: 0.8125rem;
    color: var(--ad-muted);
  }
</style>
