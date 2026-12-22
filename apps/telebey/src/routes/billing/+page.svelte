<script lang="ts">
  import AccountShell from '$lib/components/AccountShell.svelte';
  import type { PageData } from './$types';

  export let data: PageData;
</script>

<svelte:head><title>Billing &amp; Payments | Telebey</title></svelte:head>

{#if data.user}
  <AccountShell user={data.user}>
    <div class="dash-card">
      <div class="card-head">
        <h2>Billing &amp; Payments</h2>
        <a href="/plans" class="btn-primary">Change Plan</a>
      </div>

      {#if data.orders.length === 0}
        <p class="muted">
          Your Telebey invoices, monthly auto-renew settings, and payment history appear here once you place an order.
        </p>
      {:else}
        <div class="list">
          {#each data.orders as inv (inv.id)}
            <article class="inv-row">
              <div>
                <strong>Invoice {inv.id}</strong>
                <p class="date">{new Date(inv.createdAt).toLocaleString()} · {inv.items.map((i) => i.productName).join(', ')}</p>
              </div>
              <div class="inv-right">
                <strong>${(inv.totalCents / 100).toFixed(2)} {inv.currency}</strong>
                <span class="badge">{inv.status}</span>
              </div>
            </article>
          {/each}
        </div>
      {/if}
    </div>
  </AccountShell>
{:else}
  <section class="sub-sec">
    <div class="tb-container sub-box">
      <h1>Billing &amp; Payments</h1>
      <div class="ad-card card">
        <p>Sign in with AUTHENTIC to view your Telebey invoices and payment history.</p>
        <a href="/login?next=/billing" class="btn-primary">Sign in with AUTHENTIC</a>
      </div>
    </div>
  </section>
{/if}

<style>
  .dash-card { background: #ffffff; border: 1px solid #e2e5e9; border-radius: 16px; padding: 1.75rem; box-shadow: 0 2px 6px rgba(16, 18, 24, 0.03); }
  .card-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1.25rem; }
  .card-head h2 { margin: 0; font-size: 1.35rem; }
  .muted { margin: 0; color: #64748b; line-height: 1.6; }
  .list { display: grid; gap: 0.75rem; }
  .inv-row { display: flex; justify-content: space-between; align-items: center; gap: 1rem; padding: 1rem 1.15rem; border-radius: 12px; background: #f8fafc; border: 1px solid #edf0f4; }
  .date { margin: 0.25rem 0 0; font-size: 0.82rem; color: #64748b; }
  .inv-right { display: flex; align-items: center; gap: 0.75rem; }
  .badge { padding: 0.2rem 0.65rem; border-radius: 999px; background: #dcfce7; color: #166534; font-size: 0.74rem; font-weight: 700; text-transform: uppercase; }
  .sub-sec { padding: 3.5rem 0 5rem; }
  .sub-box { max-width: 720px; }
  .card { margin-top: 1.5rem; padding: 2rem; }
  .card p { margin: 0 0 1.25rem; color: var(--ad-muted); }
  .btn-primary { display: inline-flex; align-items: center; padding: 0.6rem 1.2rem; border-radius: 10px; background: #00aeff; color: #fff; font-weight: 700; font-size: 0.88rem; text-decoration: none; }
</style>
