<script lang="ts">
  import { page } from '$app/stores';
  import { l, t } from '$lib/i18n';
  import { cart } from '$lib/stores/shop';
  import type { PageData } from './$types';

  export let data: PageData;
  let addedMap: Record<string, boolean> = {};

  function addItem(p: PageData['products'][number]) {
    cart.add({ id: p.shopId, productName: p.name, variantName: p.categoryName, unitPrice: p.priceCents, image: p.image });
    addedMap = { ...addedMap, [p.id]: true };
    setTimeout(() => { addedMap = { ...addedMap, [p.id]: false }; }, 1600);
  }
</script>

<svelte:head>
  <title>{data.brand.name} | {$t('Telebey Store')}</title>
  <meta name="description" content={$t('Official {brand} electronics and telecom products at Telebey.', { brand: data.brand.name })} />
  <link rel="canonical" href={`${$page.url.origin}${$page.url.pathname}`} />
</svelte:head>

<div class="tb-container brand-page">
  <nav class="crumbs" aria-label="Breadcrumb">
    <a href={$l('/')}>{$t('Home')}</a> <span>/</span> <a href={$l('/brands')}>{$t('Brands')}</a> <span>/</span> <span>{data.brand.name}</span>
  </nav>

  <header class="head">
    <h1>{data.brand.name}</h1>
    <p>{data.products.length} {$t('published product(s)')}</p>
  </header>

  {#if data.products.length > 0}
    <div class="grid">
      {#each data.products as p (p.id)}
        <article class="card">
          <a class="media" href={$l(p.productPath)}>
            <img src={p.image} alt={p.name} width="400" height="400" loading="lazy" />
          </a>
          <span class="cat">{$t(p.categoryName)}{#if p.specCount > 0} · {p.specCount} specs{/if}</span>
          <h2><a href={$l(p.productPath)}>{$t(p.name)}</a></h2>
          {#if p.commercialReady && p.priceCents > 0}
            <strong class="price">${(p.priceCents / 100).toFixed(2)}</strong>
            <button type="button" class="btn btn--small btn--wide" class:btn--ink={addedMap[p.id]} disabled={p.availability === 'out_of_stock'} on:click={() => addItem(p)}>
              {p.availability === 'out_of_stock' ? $t('Out of stock') : addedMap[p.id] ? $t('Added') : $t('Add to cart')}
            </button>
          {:else}
            <strong class="price" style="font-size:0.9rem;color:#475569;">{$t('Coming soon · Pricing pending')}</strong>
            <a href={$l(p.productPath)} class="btn btn--ink btn--small btn--wide">{$t('View specs')}</a>
          {/if}
        </article>
      {/each}
    </div>
  {:else}
    <div class="empty">
      <h2>{$t('{brand} products are pending commercial release', { brand: data.brand.name })}</h2>
      <p>
        {#if data.brand.catalogCount > 0}
          {$t('{n} verified {brand} product(s) are currently in Telebey Admin awaiting confirmed retail pricing and stock.', { n: data.brand.catalogCount, brand: data.brand.name })}
        {:else}
          {$t('Check back soon or explore live products available to order today.')}
        {/if}
      </p>
      <a href={$l('/shop')} class="btn btn--ink btn--small">{$t('Explore live shop')}</a>
    </div>
  {/if}
</div>

<style>
  .brand-page { padding-block: 1.75rem 5rem; display: grid; gap: 1.25rem; }
  .crumbs { display: flex; gap: 0.45rem; font-size: 0.86rem; color: var(--ink-muted, #64748b); }
  .crumbs a { color: inherit; text-decoration: none; }
  .head h1 { font-size: clamp(2rem, 4vw, 3rem); margin: 0 0 0.25rem; }
  .head p { margin: 0; color: var(--ink-muted, #475569); }
  .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr)); gap: 1.25rem; }
  .card { background: #fff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: var(--r-l, 20px); padding: 1rem; display: grid; gap: 0.55rem; align-content: start; }
  .media { display: block; border-radius: var(--r-m, 14px); background: #f8fafc; overflow: hidden; padding: 0.85rem; }
  .media img { width: 100%; aspect-ratio: 1 / 1; object-fit: contain; display: block; }
  .cat { font-size: 0.76rem; font-weight: 700; color: var(--brand, #1479ff); text-transform: uppercase; }
  .card h2 { margin: 0; font-size: 1rem; }
  .card h2 a { color: var(--ink); text-decoration: none; }
  .price { font-family: var(--font-display); font-size: 1.25rem; font-weight: 800; }
  .empty { background: var(--pale, #f8fafc); border-radius: var(--r-l, 20px); padding: 2.5rem 1.5rem; text-align: center; display: grid; gap: 0.75rem; justify-items: center; }
  .empty h2, .empty p { margin: 0; }
</style>
