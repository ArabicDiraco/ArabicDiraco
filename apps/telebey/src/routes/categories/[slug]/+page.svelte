<script lang="ts">
  import { page } from '$app/stores';
  import { l, t } from '$lib/i18n';
  import { jsonLd } from '$lib/jsonLd';
  import { cart } from '$lib/stores/shop';
  import { swipeRow } from '$lib/swipeRow';
  import type { PageData } from './$types';

  export let data: PageData;

  let q = '';
  let brandFilter = '';
  let sort: 'featured' | 'low' | 'high' = 'featured';
  let addedMap: Record<string, boolean> = {};

  $: availableBrands = Array.from(new Set(data.products.map((p) => p.brandName))).sort();
  $: filtered = data.products
    .filter((p) => {
      const mBrand = !brandFilter || p.brandName === brandFilter;
      const needle = q.trim().toLowerCase();
      const mQ = !needle || p.name.toLowerCase().includes(needle) || p.brandName.toLowerCase().includes(needle) || p.sku.toLowerCase().includes(needle);
      return mBrand && mQ;
    })
    .sort((a, b) => (sort === 'low' ? a.priceCents - b.priceCents : sort === 'high' ? b.priceCents - a.priceCents : Number(b.availability === 'in_stock') - Number(a.availability === 'in_stock')));

  $: crumbsLd = jsonLd({
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${$page.url.origin}${$l('/')}` },
      { '@type': 'ListItem', position: 2, name: 'Categories', item: `${$page.url.origin}${$l('/categories')}` },
      { '@type': 'ListItem', position: 3, name: data.title, item: `${$page.url.origin}${$page.url.pathname}` }
    ]
  });

  function addItem(p: PageData['products'][number]) {
    cart.add({ id: p.shopId, productName: p.name, variantName: p.categoryName, unitPrice: p.priceCents, image: p.image });
    addedMap = { ...addedMap, [p.id]: true };
    setTimeout(() => { addedMap = { ...addedMap, [p.id]: false }; }, 1600);
  }
</script>

<svelte:head>
  <title>{$t('{name} | Telebey Store', { name: $t(data.title) })}</title>
  <meta name="description" content={$t(data.description)} />
  <link rel="canonical" href={`${$page.url.origin}${$page.url.pathname}`} />
  {@html crumbsLd}
</svelte:head>

<div class="tb-container cat-page">
  <nav class="crumbs" aria-label="Breadcrumb">
    <a href={$l('/')}>{$t('Home')}</a> <span>/</span>
    <a href={$l('/categories')}>{$t('Categories')}</a>
    {#if data.isSubcategory}
      <span>/</span> <a href={$l(`/categories/${data.parentGroup.slug}`)}>{$t(data.parentGroup.name)}</a>
    {/if}
    <span>/</span> <span>{$t(data.title)}</span>
  </nav>

  <header class="head">
    <div>
      <h1>{$t(data.title)}</h1>
      <p>{$t(data.description)}</p>
    </div>
    <input class="input search" type="search" bind:value={q} placeholder={$t('Filter in {name}…', { name: $t(data.title) })} />
  </header>

  <div class="chips swipe-row" role="navigation" aria-label="Subcategories" use:swipeRow={data.slug}>
    <a href={$l(`/categories/${data.parentGroup.slug}`)} class="chip" class:active={data.slug === data.parentGroup.slug}>
      {$t('All {name}', { name: $t(data.parentGroup.name) })}
    </a>
    {#each data.subcategories as sub (sub.slug)}
      <a href={$l(`/categories/${sub.slug}`)} class="chip" class:active={data.slug === sub.slug}>
        {$t(sub.name)}
      </a>
    {/each}
  </div>

  <div class="bar">
    <p role="status">{filtered.length === 1 ? $t('1 product') : $t('{n} products', { n: filtered.length })}</p>
    <div class="bar-controls">
      {#if availableBrands.length > 1}
        <select bind:value={brandFilter} aria-label="Brand">
          <option value="">{$t('All brands')}</option>
          {#each availableBrands as b}<option value={b}>{b}</option>{/each}
        </select>
      {/if}
      <select bind:value={sort} aria-label="Sort">
        <option value="featured">{$t('Featured')}</option>
        <option value="low">{$t('Lowest price')}</option>
        <option value="high">{$t('Highest price')}</option>
      </select>
    </div>
  </div>

  {#if filtered.length > 0}
    <div class="grid">
      {#each filtered as product (product.id)}
        <article class="card" class:out={product.commercialReady && product.availability === 'out_of_stock'}>
          <a class="media" href={$l(product.productPath)}>
            <img src={product.image} alt={product.name} width="400" height="400" loading="lazy" />
          </a>
          <span class="brand">{product.brandName}{#if product.specCount > 0} · {product.specCount} specs{/if}</span>
          <h2><a href={$l(product.productPath)}>{$t(product.name)}</a></h2>
          {#if product.commercialReady && product.priceCents > 0}
            <strong class="price">${(product.priceCents / 100).toFixed(2)}</strong>
            <button
              type="button"
              class="btn btn--small btn--wide"
              class:btn--ink={addedMap[product.id]}
              disabled={product.availability === 'out_of_stock'}
              on:click={() => addItem(product)}
            >
              {product.availability === 'out_of_stock' ? $t('Out of stock') : addedMap[product.id] ? $t('Added') : $t('Add to cart')}
            </button>
          {:else}
            <strong class="price" style="font-size:0.9rem;color:#475569;">{$t('Coming soon · Pricing pending')}</strong>
            <a href={$l(product.productPath)} class="btn btn--ink btn--small btn--wide">{$t('View specs')}</a>
          {/if}
        </article>
      {/each}
    </div>
  {:else}
    <div class="empty">
      <h2>{$t('No priced products published in {name} yet', { name: $t(data.title) })}</h2>
      <p>
        {#if data.catalogCount > 0}
          {$t('{n} verified product record(s) are loaded in Telebey Admin pending confirmed selling price and supplier stock.', { n: data.catalogCount })}
        {:else}
          {$t('Telebey only publishes products once selling prices and stock availability are confirmed.')}
        {/if}
      </p>
      <div class="empty-actions">
        <a href={$l('/shop')} class="btn btn--ink btn--small">{$t('Browse live shop')}</a>
        <a href={$l('/categories')} class="btn btn--soft btn--small">{$t('All categories')}</a>
      </div>
    </div>
  {/if}
</div>

<style>
  .cat-page { padding-block: 1.75rem 5rem; display: grid; gap: 1.25rem; }
  .crumbs { display: flex; flex-wrap: wrap; gap: 0.45rem; font-size: 0.86rem; color: var(--ink-muted, #64748b); }
  .crumbs a { color: inherit; text-decoration: none; }
  .head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 1rem; }
  .head h1 { font-size: clamp(2rem, 4vw, 3rem); margin: 0 0 0.35rem; }
  .head p { margin: 0; color: var(--ink-muted, #475569); }
  .search { flex: 1 1 16rem; max-width: 24rem; }
  .chips { display: flex; gap: 0.45rem; overflow-x: auto; padding-bottom: 0.25rem; }
  .chip { white-space: nowrap; padding: 0.45rem 0.9rem; border-radius: 999px; background: var(--pale, #f1f5f9); color: var(--ink); font-size: 0.86rem; font-weight: 600; text-decoration: none; }
  .chip.active { background: var(--ink); color: #fff; }
  .bar { display: flex; justify-content: space-between; align-items: center; gap: 1rem; flex-wrap: wrap; }
  .bar p { margin: 0; font-weight: 600; }
  .bar-controls { display: flex; gap: 0.5rem; }
  .bar-controls select { padding: 0.45rem 0.75rem; border-radius: 10px; border: 1px solid rgba(15, 23, 42, 0.14); background: #fff; }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 1.25rem; }
  .card { background: #fff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: var(--r-l, 20px); padding: 1rem; display: grid; gap: 0.55rem; align-content: start; }
  .media { display: block; border-radius: var(--r-m, 14px); background: #f8fafc; overflow: hidden; padding: 0.85rem; }
  .media img { width: 100%; aspect-ratio: 1 / 1; object-fit: contain; display: block; }
  .brand { font-size: 0.75rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--brand, #1479ff); }
  .card h2 { margin: 0; font-size: 1rem; line-height: 1.3; }
  .card h2 a { color: var(--ink); text-decoration: none; }
  .price { font-family: var(--font-display); font-size: 1.25rem; font-weight: 800; color: var(--ink); }
  .empty { background: var(--pale, #f8fafc); border-radius: var(--r-l, 20px); padding: 2.5rem 1.5rem; text-align: center; display: grid; gap: 0.75rem; justify-items: center; }
  .empty h2 { margin: 0; }
  .empty p { margin: 0; max-width: 36rem; color: var(--ink-muted, #475569); }
  .empty-actions { display: flex; gap: 0.6rem; flex-wrap: wrap; }
</style>
