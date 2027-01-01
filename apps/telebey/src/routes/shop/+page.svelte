<script lang="ts">
  import { l, t } from '$lib/i18n';
  import { page } from '$app/stores';
  import { swipeRow } from '$lib/swipeRow';
  import { cart, wishlist } from '$lib/stores/shop';
  import type { PageData } from './$types';

  export let data: PageData;

  let activeCategory = 'All';
  let searchQuery = '';
  let addedMap: Record<string, boolean> = {};
  let serverSavedIds = new Set<string>(data.savedWishlist.map((w) => w.productId));

  $: categories = ['All', ...Array.from(new Set(data.products.map((p) => p.categoryGroupName)))];

  $: {
    const qParam = $page.url.searchParams.get('q');
    const catParam = $page.url.searchParams.get('category');
    if (qParam !== null) searchQuery = qParam;
    if (catParam && categories.includes(catParam)) activeCategory = catParam;
  }

  $: savedIds = data.user ? serverSavedIds : new Set($wishlist.map((w) => w.id));

  let sort: 'featured' | 'low' | 'high' = 'featured';
  const canBuy = (p: PageData['products'][number]) => p.sim || (p.commercialReady && p.availability === 'in_stock' && p.priceCents > 0);
  const isCatalogPreview = (p: PageData['products'][number]) => !p.commercialReady || p.priceCents === 0;

  $: listed = [...filtered].sort((a, b) =>
    sort === 'low' ? (a.priceCents || 9e9) - (b.priceCents || 9e9) : sort === 'high' ? b.priceCents - a.priceCents : Number(b.specCount > 0) - Number(a.specCount > 0) || Number(canBuy(b)) - Number(canBuy(a))
  );
  $: filtered = data.products.filter((p) => {
    const matchCat = activeCategory === 'All' || p.categoryGroupName === activeCategory || p.categoryName === activeCategory;
    const needle = searchQuery.trim().toLowerCase();
    const matchText =
      !needle ||
      p.name.toLowerCase().includes(needle) ||
      $t(p.name).toLowerCase().includes(needle) ||
      p.description.toLowerCase().includes(needle) ||
      p.categoryName.toLowerCase().includes(needle) ||
      p.categoryGroupName.toLowerCase().includes(needle) ||
      p.brandName.toLowerCase().includes(needle) ||
      p.sku.toLowerCase().includes(needle) ||
      p.gtin.toLowerCase().includes(needle);
    return matchCat && matchText;
  });

  function addItem(product: PageData['products'][number]) {
    cart.add({
      id: product.shopId,
      productName: product.name,
      variantName: product.categoryName,
      unitPrice: product.priceCents,
      image: product.image
    });
    addedMap = { ...addedMap, [product.id]: true };
    setTimeout(() => {
      addedMap = { ...addedMap, [product.id]: false };
    }, 1800);
  }

  async function toggleSave(product: PageData['products'][number]) {
    if (!data.user) return;
    const res = await fetch('/api/telebey/wishlist', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        productId: product.shopId,
        productName: product.name,
        variantName: product.categoryName,
        unitPrice: product.priceCents,
        image: product.image
      })
    });
    if (res.ok) {
      const body = await res.json();
      serverSavedIds = new Set((body.items || []).map((i: { productId: string }) => i.productId));
    }
  }
</script>

<svelte:head>
  <title>{$t('Shop phones, routers and SIMs | Telebey')}</title>
  <meta name="description" content={$t('5G phones, routers, data SIMs and accessories from Telebey.')} />
</svelte:head>

<div class="tb-container shop">
  <div class="top">
    <h1>{$t('Shop')}</h1>
    <input class="input" type="search" bind:value={searchQuery} placeholder={$t('Search the shop')} aria-label={$t('Search the shop')} />
  </div>

  {#if data.planFrom !== null}
    <a class="plans" href={$l('/plans')}>
      <img src="/products/plan-sim.svg" alt="" width="72" height="72" />
      <span><strong>{$t('Looking for a SIM with data?')}</strong><span>{$t('Plans from ${planFrom}', { planFrom: data.planFrom })}</span></span>
      <span class="btn btn--ink btn--small">{$t('See plans')}</span>
    </a>
  {/if}

  <div class="shop-nav-links swipe-row">
    <a href={$l('/categories')} class="nav-pill nav-pill--ink">{$t('All 9 Categories')}</a>
    <a href={$l('/brands')} class="nav-pill">{$t('Shop by Brand')}</a>
    {#each data.categoryGroups as cg (cg.slug)}
      <a href={$l(`/categories/${cg.slug}`)} class="nav-pill">{$t(cg.name)}</a>
    {/each}
  </div>

  <div class="chips cats swipe-row" role="group" aria-label={$t('Category')} use:swipeRow={activeCategory}>
    {#each categories as cat}
      <button type="button" aria-pressed={activeCategory === cat} on:click={() => (activeCategory = cat)}>{$t(cat)}</button>
    {/each}
  </div>

  <div class="bar">
    <p role="status">{listed.length === 1 ? $t('1 product') : $t('{n} products', { n: listed.length })}</p>
    <label>{$t('Sort by')}
      <select bind:value={sort}>
        <option value="featured">{$t('Featured')}</option>
        <option value="low">{$t('Lowest price')}</option>
        <option value="high">{$t('Highest price')}</option>
      </select>
    </label>
  </div>

  {#if listed.length > 0}
    <div class="grid">
      {#each listed as product, n (product.id)}
        <article class:out={!canBuy(product) && !isCatalogPreview(product)}>
          <div class="media cat-media">
            <a href={$l(product.productPath)} tabindex="-1" aria-hidden="true"><img src={product.image} alt={product.name} width="400" height="400" loading={n < 4 ? 'eager' : 'lazy'} /></a>
            {#if data.user}
              <button type="button" class="save" aria-pressed={savedIds.has(product.shopId)} aria-label={$t('Save {name}', { name: $t(product.name) })} on:click={() => toggleSave(product)}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill={savedIds.has(product.shopId) ? '#ff6b4a' : 'none'} stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true">
                  <path d="M12 21C5 16 3 12.5 3 9a4.8 4.8 0 0 1 9-2.3A4.8 4.8 0 0 1 21 9c0 3.5-2 7-9 12Z" />
                </svg>
              </button>
            {/if}
          </div>
          <div class="cat-meta">{product.brandName} · {$t(product.categoryName)}{#if product.specCount > 0} · {product.specCount} specs{/if}</div>
          <h2><a href={$l(product.productPath)}>{$t(product.name)}</a></h2>
          {#if isCatalogPreview(product)}
            <strong class="price price--soon">{$t('Coming soon · Pricing pending')}</strong>
            <a href={$l(product.productPath)} class="btn btn--ink btn--small btn--wide">{$t('View specs')}</a>
          {:else}
            <strong class="price">${(product.priceCents / 100).toFixed(2)}</strong>
            <form action={$l('/cart')}>
              <button name="add" value={product.shopId} class="btn btn--small btn--wide" class:btn--ink={addedMap[product.id]} disabled={!canBuy(product)} on:click|preventDefault={() => addItem(product)}>
                {!canBuy(product) ? $t('Out of stock') : addedMap[product.id] ? $t('Added') : $t('Add to cart')}
              </button>
            </form>
          {/if}
        </article>
      {/each}
    </div>
  {:else}
    <div class="message">
      <img src="/stickers/no-signal.svg" alt="" />
      <h2>{$t('Nothing found')}</h2>
      <p>{$t('Try another word or category.')}</p>
      <button type="button" class="btn" on:click={() => { searchQuery = ''; activeCategory = 'All'; }}>{$t('Show everything')}</button>
    </div>
  {/if}
</div>

<style>
  .shop { padding-block: 2rem 5rem; }
  .top { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 1rem 2rem; }
  .top h1 { font-size: clamp(2.2rem, 4vw, 3rem); }
  .top .input { flex: 1 1 16rem; max-width: 26rem; }
  .cat-media { background: #fff !important; border: 1px solid rgba(15, 23, 42, 0.08); }
  .cat-media img { object-fit: contain; padding: 1.25rem; aspect-ratio: 1 / 1; }
  .cat-meta { font-size: 0.76rem; font-weight: 700; color: var(--brand, #1479ff); letter-spacing: 0.02em; text-transform: uppercase; }
  .shop-nav-links { display: flex; gap: 0.45rem; overflow-x: auto; padding-block: 0.65rem 0.25rem; }
  .nav-pill { white-space: nowrap; padding: 0.4rem 0.85rem; border-radius: 999px; background: var(--pale, #f1f5f9); color: var(--ink); font-size: 0.84rem; font-weight: 600; text-decoration: none; }
  .nav-pill--ink { background: var(--ink); color: #fff; }
  .price--soon { font-size: 0.92rem !important; color: var(--ink-muted, #475569) !important; }
  .plans { display: flex; align-items: center; gap: 1rem; margin-top: 1.5rem; padding: 0.9rem 1.25rem; border-radius: var(--r-m); background: var(--yellow); color: var(--ink); }
  .plans img { width: 60px; height: 60px; border-radius: 10px; }
  .plans > span:nth-child(2) { flex: 1; }
  .plans strong, .plans strong + span { display: block; }
  .plans strong { font-family: var(--font-display); font-size: 1.2rem; line-height: 1.2; }
  .cats { margin-top: 1.5rem; }
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; margin: 1rem 0; color: var(--muted); }
  .bar select { min-height: 2.75rem; margin-inline-start: 0.4rem; border: 0; background: none; color: var(--ink); font-weight: 700; }
  .grid { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 2.25rem 1.25rem; }
  article { display: flex; flex-direction: column; min-width: 0; }
  .media { position: relative; aspect-ratio: 1; border-radius: var(--r-m); overflow: hidden; background: var(--pale); }
  .media img { width: 100%; height: 100%; object-fit: cover; transition: transform 200ms ease; }
  .media:hover img { transform: scale(1.04); }
  .out img { opacity: 0.5; }
  .save { position: absolute; top: 0.6rem; inset-inline-end: 0.6rem; display: grid; place-items: center; width: 44px; height: 44px; border: 0; border-radius: 50%; background: #fff; color: var(--ink); }
  article h2 { margin-top: 0.8rem; font-family: var(--font-sans); font-size: 1.05rem; font-weight: 600; line-height: 1.3; letter-spacing: 0; }
  article h2 a:hover { text-decoration: underline; }
  .price { margin: 0.25rem 0 0.8rem; font-size: 1.15rem; color: var(--ink); }
  article form { margin-top: auto; }
  @media (max-width: 1000px) { .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); } }
  @media (max-width: 720px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 1.75rem 0.9rem; } .top .input { max-width: none; } .plans { flex-wrap: wrap; } .plans .btn { width: 100%; } }
</style>
