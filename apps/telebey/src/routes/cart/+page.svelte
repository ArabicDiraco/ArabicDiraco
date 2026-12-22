<script lang="ts">
  import { goto } from '$app/navigation';
  import { cart, cartTotal, orders } from '$lib/stores/shop';
  import type { PageData } from './$types';

  export let data: PageData;

  let placedOrderId = '';
  let checkoutError = '';
  let placing = false;

  async function checkout() {
    if (!$cart.length || placing) return;
    if (!data.user) {
      goto('/login?next=/cart');
      return;
    }
    checkoutError = '';
    placing = true;
    try {
      const res = await fetch('/api/telebey/orders', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ items: $cart, currency: 'USD' })
      });
      const body = await res.json();
      if (!res.ok) {
        checkoutError = body?.error || 'Could not place order.';
        return;
      }
      orders.place($cart);
      cart.clear();
      placedOrderId = body.order?.id || 'TB-ORDER';
    } catch {
      checkoutError = 'Could not reach Telebey ApiGate.';
    } finally {
      placing = false;
    }
  }
</script>

<svelte:head>
  <title>Cart | Telebey</title>
</svelte:head>

<section class="cart-sec">
  <div class="tb-container">
    {#if placedOrderId}
      <div class="ad-card empty-box">
        <h1>Order confirmed</h1>
        <p>Your Telebey order <strong>{placedOrderId}</strong> has been placed.</p>
        <div class="actions">
          <a href="/order-history" class="btn-dark">View Order History</a>
          <a href="/plans" class="btn-ghost">Browse Plans</a>
        </div>
      </div>
    {:else if $cart.length === 0}
      <div class="ad-card empty-box">
        <h1>Your cart is empty</h1>
        <p>Looks like you haven't added any Telebey plans or devices to your cart yet.</p>
        <div class="actions">
          <a href="/plans" class="btn-dark">See Mobile Plans</a>
          <a href="/shop" class="btn-ghost">Browse Shop</a>
        </div>
      </div>
    {:else}
      <div class="cart-head">
        <h1>Your Cart</h1>
        <span class="pill">{$cart.length} {$cart.length === 1 ? 'item' : 'items'}</span>
      </div>

      <div class="cart-grid">
        <div class="cart-items">
          {#each $cart as item (item.id)}
            <article class="ad-card cart-row">
              {#if item.image}
                <img src={item.image} alt={item.productName} class="thumb" />
              {/if}
              <div class="info">
                <h3>{item.productName}</h3>
                <p>{item.variantName}</p>
                <strong>${(item.unitPrice / 100).toFixed(2)}</strong>
              </div>
              <div class="qty">
                <button type="button" on:click={() => cart.setQuantity(item.id, item.quantity - 1)} disabled={item.quantity <= 1}>−</button>
                <span>{item.quantity}</span>
                <button type="button" on:click={() => cart.setQuantity(item.id, item.quantity + 1)}>+</button>
              </div>
              <div class="row-total">${((item.unitPrice * item.quantity) / 100).toFixed(2)}</div>
              <button type="button" class="del" on:click={() => cart.remove(item.id)} aria-label="Remove item">×</button>
            </article>
          {/each}
        </div>

        <aside class="ad-card summary">
          <h2>Order Summary</h2>
          <div class="sum-line"><span>Subtotal</span><strong>${($cartTotal / 100).toFixed(2)}</strong></div>
          <div class="sum-line"><span>Shipping</span><span class="free">Free</span></div>
          <div class="sum-line"><span>Tax</span><span>$0.00</span></div>
          <hr />
          <div class="sum-total"><span>Total</span><strong>${($cartTotal / 100).toFixed(2)} USD</strong></div>
          {#if checkoutError}
            <p style="color:#b91c1c;font-size:0.86rem;margin:0;">{checkoutError}</p>
          {/if}
          <button type="button" class="btn-primary" disabled={placing} on:click={checkout}>
            {placing ? 'Placing order...' : data.user ? 'Complete Order' : 'Sign in to Checkout'}
          </button>
        </aside>
      </div>
    {/if}
  </div>
</section>

<style>
  .cart-sec {
    padding: 3.5rem 0 5rem;
    background: #fafbfc;
  }

  .empty-box {
    max-width: 520px;
    margin: 2rem auto;
    padding: 3rem 2rem;
    text-align: center;
  }

  .empty-box p {
    color: var(--ad-muted);
    margin: 0.75rem 0 1.75rem;
  }

  .actions {
    display: flex;
    justify-content: center;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .cart-head {
    display: flex;
    align-items: center;
    gap: 0.85rem;
    margin-bottom: 1.75rem;
  }

  .pill {
    padding: 0.25rem 0.75rem;
    border-radius: 999px;
    background: var(--ad-fill);
    color: #1877f2;
    font-size: 0.82rem;
    font-weight: 700;
  }

  .cart-grid {
    display: grid;
    grid-template-columns: minmax(0, 1fr) 340px;
    gap: 2rem;
    align-items: start;
  }

  .cart-items {
    display: grid;
    gap: 1rem;
  }

  .cart-row {
    padding: 1.25rem;
    display: flex;
    align-items: center;
    gap: 1rem;
  }

  .thumb {
    width: 64px;
    height: 64px;
    object-fit: contain;
    background: #f4f6f9;
    border-radius: 12px;
    padding: 0.35rem;
    flex-shrink: 0;
  }

  .info {
    flex: 1;
    min-width: 0;
  }

  .info h3 {
    font-size: 1.05rem;
  }

  .info p {
    margin: 0.2rem 0 0.4rem;
    font-size: 0.84rem;
    color: var(--ad-muted);
  }

  .qty {
    display: inline-flex;
    align-items: center;
    border: 1px solid var(--ad-line);
    border-radius: 999px;
    overflow: hidden;
  }

  .qty button {
    width: 2rem;
    height: 2rem;
    border: 0;
    background: transparent;
    cursor: pointer;
    font-weight: 700;
  }

  .qty span {
    min-width: 1.75rem;
    text-align: center;
    font-size: 0.88rem;
    font-weight: 600;
  }

  .row-total {
    font-weight: 700;
    min-width: 4.5rem;
    text-align: right;
  }

  .del {
    border: 0;
    background: transparent;
    color: var(--ad-muted);
    font-size: 1.35rem;
    cursor: pointer;
    padding: 0.25rem 0.5rem;
  }

  .del:hover {
    color: #b91c1c;
  }

  .summary {
    padding: 1.75rem;
    display: grid;
    gap: 0.85rem;
  }

  .summary h2 {
    font-size: 1.2rem;
    margin-bottom: 0.35rem;
  }

  .sum-line,
  .sum-total {
    display: flex;
    justify-content: space-between;
    font-size: 0.92rem;
  }

  .sum-line span {
    color: var(--ad-muted);
  }

  .free {
    color: #16a34a !important;
    font-weight: 700;
  }

  .summary hr {
    border: 0;
    border-top: 1px solid var(--ad-line);
    margin: 0.25rem 0;
  }

  .sum-total strong {
    font-size: 1.25rem;
    color: #1877f2;
  }

  .btn-primary,
  .btn-dark,
  .btn-ghost {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    height: 2.9rem;
    padding: 0 1.4rem;
    border: 0;
    border-radius: 999px;
    font-weight: 600;
    font-size: 0.92rem;
    cursor: pointer;
  }

  .btn-primary {
    width: 100%;
    margin-top: 0.5rem;
    background: var(--ad-ink);
    color: #ffffff;
  }

  .btn-dark {
    background: var(--ad-ink);
    color: #ffffff;
  }

  .btn-ghost {
    background: var(--ad-fill);
    color: var(--ad-ink);
  }

  @media (max-width: 900px) {
    .cart-grid {
      grid-template-columns: 1fr;
    }

    .cart-row {
      flex-wrap: wrap;
    }
  }
</style>
