<script lang="ts">
  import { page } from '$app/stores';
  import { cart, wishlist } from '$lib/stores/shop';
  import type { PageData } from './$types';

  export let data: PageData;

  let activeCategory = 'All';
  let searchQuery = '';
  let addedMap: Record<string, boolean> = {};
  let serverSavedIds = new Set<string>(data.savedWishlist.map((w) => w.productId));

  $: categories = ['All', ...Array.from(new Set(data.products.map((p) => p.category)))];

  $: {
    const qParam = $page.url.searchParams.get('q');
    const catParam = $page.url.searchParams.get('category');
    if (qParam !== null) searchQuery = qParam;
    if (catParam && categories.includes(catParam)) activeCategory = catParam;
  }

  $: savedIds = data.user ? serverSavedIds : new Set($wishlist.map((w) => w.id));

  $: filtered = data.products.filter((p) => {
    const matchCat = activeCategory === 'All' || p.category === activeCategory;
    const needle = searchQuery.trim().toLowerCase();
    const matchText =
      !needle ||
      p.name.toLowerCase().includes(needle) ||
      p.description.toLowerCase().includes(needle) ||
      p.category.toLowerCase().includes(needle);
    return matchCat && matchText;
  });

  function addItem(product: PageData['products'][number]) {
    cart.add({
      id: product.id,
      productName: product.name,
      variantName: product.category,
      unitPrice: product.priceCents,
      image: product.image
    });
    addedMap = { ...addedMap, [product.id]: true };
    setTimeout(() => {
      addedMap = { ...addedMap, [product.id]: false };
    }, 1800);
  }

  async function toggleSave(product: PageData['products'][number]) {
    if (data.user) {
      const res = await fetch('/api/telebey/wishlist', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          productName: product.name,
          variantName: product.category,
          unitPrice: product.priceCents,
          image: product.image
        })
      });
      if (res.ok) {
        const body = await res.json();
        serverSavedIds = new Set((body.items || []).map((i: { productId: string }) => i.productId));
      }
      return;
    }

    wishlist.toggle({
      id: product.id,
      productName: product.name,
      variantName: product.category,
      unitPrice: product.priceCents,
      image: product.image
    });
  }
</script>

<svelte:head>
  <title>Telebey Store | Phones, Routers &amp; Plans</title>
  <meta name="description" content="5G phones, home routers, data SIMs, and accessories from the Telebey Store." />
</svelte:head>

<section class="shop-hero">
  <div class="tb-container">
    <span class="shop-pill">Telebey Store</span>
    <h1>Phones and the gear around them.</h1>
    <p>5G phones, a home router, and accessories. Use them with a Telebey plan, or bring a phone you already own.</p>
  </div>
</section>

<section class="shop-body">
  <div class="tb-container shop-layout">
    <aside class="shop-sidebar">
      <div class="side-block">
        <h3>Categories</h3>
        <div class="cat-list">
          {#each categories as cat}
            <button type="button" class="cat-btn" class:active={activeCategory === cat} on:click={() => (activeCategory = cat)}>
              {cat}
            </button>
          {/each}
        </div>
      </div>

      <div class="esim-promo">
        <h4>Need an eSIM now?</h4>
        <p>Instantly activate a global data plan without physical shipping.</p>
        <a href="/plans" class="esim-promo-btn">Browse eSIMs</a>
      </div>
    </aside>

    <div class="shop-main">
      <div class="shop-bar">
        <input type="search" bind:value={searchQuery} placeholder="Search products..." aria-label="Search products" />
        <span class="shop-count">Showing {filtered.length} {filtered.length === 1 ? 'Result' : 'Results'}</span>
      </div>

      <div class="shop-grid">
        {#each filtered as product (product.id)}
          <article class="product-card">
            <div class="product-media">
              <img src={product.image} alt={product.name} loading="lazy" />
              <span class="product-cat">{product.category}</span>
              <button
                type="button"
                class="wish-btn"
                class:saved={savedIds.has(product.id)}
                aria-label="Save to wishlist"
                on:click={() => toggleSave(product)}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill={savedIds.has(product.id) ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2">
                  <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
                </svg>
              </button>
            </div>

            <div class="product-info">
              <div class="product-stock" class:out={product.stock <= 0}>
                {product.stock > 0 ? `In stock (${product.stock})` : 'Out of stock'}
              </div>
              <h2>{product.name}</h2>
              <p>{product.description}</p>
              <div class="product-foot">
                <div>
                  <span class="price-lbl">Price</span>
                  <strong>${(product.priceCents / 100).toFixed(2)}</strong>
                </div>
                <button
                  type="button"
                  class="add-btn"
                  class:added={addedMap[product.id]}
                  disabled={product.stock <= 0}
                  on:click={() => addItem(product)}
                >
                  {addedMap[product.id] ? 'Added' : 'Add to Cart'}
                </button>
              </div>
            </div>
          </article>
        {:else}
          <div class="shop-empty">
            <h3>No products found</h3>
            <p>We couldn't find anything matching "{searchQuery}" in {activeCategory}.</p>
            <button type="button" class="clear-btn" on:click={() => { searchQuery = ''; activeCategory = 'All'; }}>
              Clear Filters
            </button>
          </div>
        {/each}
      </div>
    </div>
  </div>
</section>

<style>
  .shop-hero {
    padding: 4rem 0;
    background: linear-gradient(to bottom, rgba(0, 174, 255, 0.06), #ffffff);
    border-bottom: 1px solid var(--ad-line);
  }

  .shop-pill {
    display: inline-block;
    padding: 0.35rem 0.85rem;
    border-radius: 999px;
    background: rgba(0, 174, 255, 0.12);
    color: #0095e5;
    font-size: 0.72rem;
    font-weight: 700;
    letter-spacing: 0.12em;
    text-transform: uppercase;
    margin-bottom: 1rem;
  }

  .shop-hero h1 {
    font-size: clamp(2.25rem, 5vw, 3.8rem);
    max-width: 15ch;
    line-height: 1.06;
  }

  .shop-hero p {
    margin: 1rem 0 0;
    max-width: 36rem;
    color: var(--ad-muted);
    font-size: 1.12rem;
    line-height: 1.6;
  }

  .shop-body {
    padding: 3rem 0 6rem;
  }

  .shop-layout {
    display: grid;
    grid-template-columns: 250px minmax(0, 1fr);
    gap: 2rem;
  }

  .shop-sidebar {
    display: flex;
    flex-direction: column;
    gap: 1.75rem;
  }

  .side-block h3 {
    font-size: 1.05rem;
    margin-bottom: 0.85rem;
  }

  .cat-list {
    display: flex;
    flex-direction: column;
    gap: 0.45rem;
  }

  .cat-btn {
    text-align: left;
    padding: 0.75rem 1rem;
    border-radius: 12px;
    border: 1px solid var(--ad-line);
    background: #ffffff;
    color: var(--ad-muted);
    font-size: 0.88rem;
    font-weight: 600;
    cursor: pointer;
  }

  .cat-btn.active {
    background: #00aeff;
    border-color: #00aeff;
    color: #ffffff;
  }

  .esim-promo {
    padding: 1.5rem;
    border-radius: 20px;
    background: #1877f2;
    color: #ffffff;
  }

  .esim-promo h4 {
    color: #ffffff;
    font-size: 1.2rem;
    margin-bottom: 0.5rem;
  }

  .esim-promo p {
    margin: 0 0 1.25rem;
    font-size: 0.88rem;
    color: rgba(255, 255, 255, 0.85);
    line-height: 1.5;
  }

  .esim-promo-btn {
    display: flex;
    align-items: center;
    justify-content: center;
    width: 100%;
    height: 2.65rem;
    border-radius: 12px;
    background: #ffffff;
    color: #1877f2;
    font-weight: 700;
    font-size: 0.9rem;
  }

  .shop-bar {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    margin-bottom: 1.75rem;
  }

  .shop-bar input {
    flex: 1;
    max-width: 26rem;
    height: 3.25rem;
    padding: 0 1.15rem;
    border-radius: 16px;
    border: 1px solid var(--ad-line);
    background: #ffffff;
    font-size: 0.94rem;
  }

  .shop-count {
    font-size: 0.88rem;
    font-weight: 700;
    color: var(--ad-muted);
  }

  .shop-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.5rem;
  }

  .product-card {
    background: #ffffff;
    border: 1px solid var(--ad-line);
    border-radius: 28px;
    overflow: hidden;
    display: flex;
    flex-direction: column;
    transition: box-shadow 200ms ease, border-color 200ms ease;
  }

  .product-card:hover {
    border-color: rgba(0, 174, 255, 0.45);
    box-shadow: 0 18px 36px rgba(16, 18, 24, 0.08);
  }

  .product-media {
    position: relative;
    aspect-ratio: 4 / 3;
    background: #f3f5f8;
    display: grid;
    place-items: center;
    padding: 1.25rem;
  }

  .product-media img {
    max-height: 100%;
    width: auto;
    object-fit: contain;
  }

  .product-cat {
    position: absolute;
    bottom: 0.85rem;
    left: 0.85rem;
    padding: 0.28rem 0.75rem;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.94);
    font-size: 0.74rem;
    font-weight: 700;
    color: #111827;
  }

  .wish-btn {
    position: absolute;
    top: 0.85rem;
    right: 0.85rem;
    width: 2.25rem;
    height: 2.25rem;
    border-radius: 50%;
    border: 0;
    background: rgba(255, 255, 255, 0.9);
    color: #374151;
    display: grid;
    place-items: center;
    cursor: pointer;
  }

  .wish-btn.saved {
    background: #ef4444;
    color: #ffffff;
  }

  .product-info {
    padding: 1.5rem;
    display: flex;
    flex-direction: column;
    flex: 1;
  }

  .product-stock {
    font-size: 0.78rem;
    font-weight: 700;
    color: #15803d;
    margin-bottom: 0.45rem;
  }

  .product-stock.out {
    color: #b91c1c;
  }

  .product-info h2 {
    font-size: 1.18rem;
    margin-bottom: 0.45rem;
  }

  .product-info p {
    margin: 0 0 1.4rem;
    font-size: 0.88rem;
    line-height: 1.55;
    color: var(--ad-muted);
    flex: 1;
  }

  .product-foot {
    display: flex;
    align-items: flex-end;
    justify-content: space-between;
    gap: 0.75rem;
  }

  .price-lbl {
    display: block;
    font-size: 0.68rem;
    font-weight: 700;
    text-transform: uppercase;
    letter-spacing: 0.08em;
    color: var(--ad-muted);
  }

  .product-foot strong {
    font-size: 1.4rem;
    color: var(--ad-ink);
  }

  .add-btn {
    height: 2.6rem;
    padding: 0 1.05rem;
    border: 0;
    border-radius: 14px;
    background: #121417;
    color: #ffffff;
    font-size: 0.84rem;
    font-weight: 700;
    cursor: pointer;
  }

  .add-btn:disabled {
    opacity: 0.45;
    cursor: default;
  }

  .add-btn.added {
    background: #22c55e;
  }

  .shop-empty {
    grid-column: 1 / -1;
    padding: 3.5rem;
    text-align: center;
    border-radius: 28px;
    border: 1px solid var(--ad-line);
  }

  .clear-btn {
    margin-top: 1rem;
    padding: 0.65rem 1.25rem;
    border-radius: 12px;
    border: 1px solid var(--ad-line);
    background: #ffffff;
    font-weight: 700;
    cursor: pointer;
  }

  @media (max-width: 960px) {
    .shop-layout {
      grid-template-columns: 1fr;
    }

    .cat-list {
      flex-direction: row;
      flex-wrap: wrap;
    }

    .esim-promo {
      display: none;
    }

    .shop-grid {
      grid-template-columns: repeat(2, minmax(0, 1fr));
    }
  }

  @media (max-width: 600px) {
    .shop-grid {
      grid-template-columns: 1fr;
    }
  }
</style>
