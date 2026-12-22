<script lang="ts">
  import { goto } from '$app/navigation';
  import { cart, wishlist, type WishlistItem } from '$lib/stores/shop';
  import type { PageData } from './$types';

  export let data: PageData;

  let dbItems: WishlistItem[] = data.savedItems.map((i) => ({
    id: i.productId,
    productName: i.productName,
    variantName: i.variantName,
    unitPrice: i.unitPrice,
    image: i.image
  }));

  $: items = data.user ? dbItems : $wishlist;

  async function removeItem(id: string) {
    if (data.user) {
      const res = await fetch(`/api/telebey/wishlist?productId=${encodeURIComponent(id)}`, { method: 'DELETE' });
      if (res.ok) {
        const body = await res.json();
        dbItems = (body.items || []).map((i: { productId: string; productName: string; variantName: string; unitPrice: number; image: string }) => ({
          id: i.productId,
          productName: i.productName,
          variantName: i.variantName,
          unitPrice: i.unitPrice,
          image: i.image
        }));
      }
      return;
    }
    wishlist.remove(id);
  }

  async function moveToCart(item: WishlistItem) {
    cart.add(item, 1);
    await removeItem(item.id);
    goto('/cart');
  }
</script>

<svelte:head>
  <title>Wishlist | Telebey</title>
</svelte:head>

<section class="wl-sec">
  <div class="tb-container">
    <h1>Saved Wishlist</h1>
    {#if items.length === 0}
      <div class="ad-card empty">
        <p>You haven't saved any Telebey devices or plans yet.</p>
        <a href="/shop" class="btn-dark">Explore Telebey Store</a>
      </div>
    {:else}
      <div class="wl-grid">
        {#each items as item (item.id)}
          <article class="ad-card wl-card">
            {#if item.image}
              <img src={item.image} alt={item.productName} />
            {/if}
            <h3>{item.productName}</h3>
            <p class="price">${(item.unitPrice / 100).toFixed(2)}</p>
            <div class="wl-actions">
              <button type="button" class="btn-dark" on:click={() => moveToCart(item)}>Move to Cart</button>
              <button type="button" class="btn-ghost" on:click={() => removeItem(item.id)}>Remove</button>
            </div>
          </article>
        {/each}
      </div>
    {/if}
  </div>
</section>

<style>
  .wl-sec { padding: 3.5rem 0 5rem; }
  h1 { margin-bottom: 1.75rem; }
  .empty { max-width: 480px; padding: 2.5rem; text-align: center; }
  .empty p { color: var(--ad-muted); margin: 0 0 1.25rem; }
  .wl-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 1.5rem; }
  .wl-card { padding: 1.5rem; display: grid; gap: 0.75rem; }
  .wl-card img { height: 150px; margin: 0 auto; object-fit: contain; }
  .price { margin: 0; font-weight: 700; font-size: 1.15rem; }
  .wl-actions { display: flex; gap: 0.5rem; }
  .btn-dark, .btn-ghost { display: inline-flex; align-items: center; justify-content: center; padding: 0.55rem 1rem; border: 0; border-radius: 999px; font-size: 0.85rem; font-weight: 600; cursor: pointer; }
  .btn-dark { background: var(--ad-ink); color: #ffffff; }
  .btn-ghost { background: var(--ad-fill); color: var(--ad-ink); }
  @media (max-width: 820px) { .wl-grid { grid-template-columns: 1fr; } }
</style>
