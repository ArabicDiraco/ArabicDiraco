<script lang="ts">
  import { page } from '$app/stores';

  /**
   * Shown instead of a banking page when the payer can't bank yet: banking isn't connected on this server, the
   * backend can't be reached, the payer has no Diraco account yet, or it is still being verified.
   * Usage: {#if $page.data.overview?.customer.status === 'active'} … {:else} <BankGate /> {/if}
   */
  $: d = $page.data;
  $: state = !d.bankConfigured ? 'off' : d.bankError ? 'error' : !d.membership ? 'none' : d.membership.status === 'pending' ? 'pending' : d.membership.status === 'active' ? 'ok' : 'restricted';
</script>

<section class="bk-panel bk-panel--band gate">
  {#if state === 'off'}
    <h2>Banking is coming to Diraco Pay</h2>
    <p>Accounts, a payment card and crypto wallets aren’t switched on for this site yet. Your invoice receipts are under Invoices.</p>
  {:else if state === 'error'}
    <h2>Banking is unavailable right now</h2>
    <p>{d.bankError} Nothing has changed on your account.</p>
  {:else if state === 'none'}
    <h2>Open your Diraco account first</h2>
    <p>One account for money in AED, EUR, USD and GBP, a payment card, and wallets for USDC, Bitcoin and Ether.</p>
    <a href="/dashboard" class="btn">Open an account</a>
  {:else if state === 'pending' && d.membership.type === 'business'}
    <h2>We’re checking your business</h2>
    <p>We verify the company registration and the people behind it. The business account opens as soon as that’s done; switch to Personal to keep banking meanwhile.</p>
  {:else if state === 'pending'}
    <h2>We’re checking your details</h2>
    <p>Your Diraco account opens as soon as the verification is done. You’ll see it here; nothing else is needed from you now.</p>
  {:else}
    <h2>Your account is restricted</h2>
    <p>Payments are paused on this account. Please contact us through Help.</p>
    <a href="/help" class="btn btn--secondary">Help</a>
  {/if}
</section>

<style>
  .gate { display: grid; gap: 0.75rem; justify-items: start; }
  .gate h2 { margin: 0; }
  .gate p { margin: 0; color: var(--ad-muted); max-width: 40rem; }
</style>
