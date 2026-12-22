<script lang="ts">
  import AccountShell from '$lib/components/AccountShell.svelte';
  import { orders } from '$lib/stores/shop';
  import type { PageData } from './$types';

  export let data: PageData;

  $: displayOrders =
    data.serverOrders.length > 0
      ? data.serverOrders.map((o) => ({
          id: o.id,
          createdAt: o.createdAt,
          status: o.status,
          total: o.totalCents,
          items: o.items
        }))
      : $orders;
</script>

<svelte:head><title>Order History | Telebey</title></svelte:head>

{#if data.user}
  <AccountShell user={data.user}>
    <div class="dash-card">
      <div class="card-head">
        <h2>Order History</h2>
        <a href="/shop" class="btn-primary">Browse Store</a>
      </div>

      {#if displayOrders.length === 0}
        <p class="muted">No orders placed yet. Once you order a plan or device, it will appear here.</p>
      {:else}
        <div class="list">
          {#each displayOrders as order (order.id)}
            <article class="ord-card">
              <div class="row">
                <strong>Order {order.id}</strong>
                <span class="badge">{order.status}</span>
              </div>
              <p class="date">{new Date(order.createdAt).toLocaleString()}</p>
              <ul>
                {#each order.items as i}
                  <li>{i.quantity} × {i.productName} (${((i.unitPrice * i.quantity) / 100).toFixed(2)})</li>
                {/each}
              </ul>
              <strong>Total: ${(order.total / 100).toFixed(2)} USD</strong>
            </article>
          {/each}
        </div>
      {/if}
    </div>
  </AccountShell>
{:else}
  <section class="sub-sec">
    <div class="tb-container sub-box">
      <h1>Order History</h1>
      <div class="ad-card card">
        <p>Sign in with AUTHENTIC to view your Telebey orders.</p>
        <a href="/login?next=/order-history" class="btn-primary">Sign in with AUTHENTIC</a>
      </div>
    </div>
  </section>
{/if}

<style>
  .dash-card { background: #ffffff; border: 1px solid #e2e5e9; border-radius: 16px; padding: 1.75rem; box-shadow: 0 2px 6px rgba(16, 18, 24, 0.03); }
  .card-head { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin-bottom: 1.25rem; }
  .card-head h2 { margin: 0; font-size: 1.35rem; }
  .muted { margin: 0; color: #64748b; line-height: 1.6; }
  .list { display: grid; gap: 0.9rem; }
  .ord-card { padding: 1.15rem 1.25rem; border-radius: 12px; background: #f8fafc; border: 1px solid #edf0f4; }
  .row { display: flex; justify-content: space-between; align-items: center; }
  .badge { padding: 0.2rem 0.65rem; border-radius: 999px; background: #dcfce7; color: #166534; font-size: 0.74rem; font-weight: 700; text-transform: uppercase; }
  .date { margin: 0.25rem 0 0.75rem; font-size: 0.82rem; color: #64748b; }
  ul { margin: 0 0 0.75rem; padding-left: 1.15rem; color: #1f242e; }
  .sub-sec { padding: 3.5rem 0 5rem; }
  .sub-box { max-width: 720px; }
  .card { margin-top: 1.5rem; padding: 2rem; }
  .card p { margin: 0 0 1.25rem; color: var(--ad-muted); }
  .btn-primary { display: inline-flex; align-items: center; padding: 0.6rem 1.2rem; border-radius: 10px; background: #00aeff; color: #fff; font-weight: 700; font-size: 0.88rem; text-decoration: none; }
</style>
