<script lang="ts">
  import { l, t } from '$lib/i18n';
  import { browser } from '$app/environment';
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
    goto($l('/cart'));
  }
</script>

<svelte:head>
  <title>{$t('Saved items | Telebey')}</title>
  <meta name="robots" content="noindex" />
</svelte:head>

{#if !browser && !data.user}
  <div class="tb-container section" aria-busy="true"><h1>{$t('Saved items')}</h1></div>
{:else if items.length === 0}
  <div class="tb-container message">
    <img src="/stickers/love.svg" alt="" />
    <h1>{$t('Nothing saved yet')}</h1>
    <p>{$t('Tap the heart on anything in the shop to keep it here.')}</p>
    <a href={$l('/shop')} class="btn">{$t('Open the shop')}</a>
  </div>
{:else}
  <div class="tb-container section">
    <h1>{$t('Saved items')}</h1>
    <div class="grid">
      {#each items as item (item.id)}
        <article>
          {#if item.image}<img src={item.image} alt="" width="400" height="400" />{/if}
          <h2>{$t(item.productName)}</h2>
          <p>${(item.unitPrice / 100).toFixed(2)}</p>
          <div class="btn-row">
            <button type="button" class="btn btn--small" on:click={() => moveToCart(item)}>{$t('Move to cart')}</button>
            <button type="button" class="btn btn--soft btn--small" on:click={() => removeItem(item.id)}>{$t('Remove')}</button>
          </div>
        </article>
      {/each}
    </div>
  </div>
{/if}

<style>
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 2.25rem 1.5rem; margin-top: 2rem; }
  article img { width: 100%; height: auto; aspect-ratio: 1; object-fit: cover; border-radius: var(--r-l); }
  article h2 { margin-top: 0.9rem; font-size: 1.3rem; }
  article .btn-row { margin-top: 0.8rem; }
</style>
