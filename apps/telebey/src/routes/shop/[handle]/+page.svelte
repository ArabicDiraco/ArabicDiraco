<script lang="ts">
  import { page } from '$app/stores';
  import { l, t } from '$lib/i18n';
  import { jsonLd } from '$lib/jsonLd';
  import { cart } from '$lib/stores/shop';
  import type { PageData } from './$types';

  export let data: PageData;

  let quantity = 1;
  let added = false;
  let activeImg = '';

  $: product = data.product;
  $: cat = data.catalogDetail;
  $: gallery = cat?.gallery ?? [];
  $: mainImg = activeImg || gallery[0]?.url || product.image;
  $: canBuy = product.sim || (product.stock > 0 && product.priceCents > 0);
  $: isPreviewCatalog = product.isCatalog && product.priceCents === 0;
  $: most = product.sim ? 99 : Math.min(99, product.stock);
  $: if (product) {
    quantity = 1;
    added = false;
    activeImg = '';
  }

  $: ld = jsonLd({
    '@type': 'Product',
    name: $t(product.name),
    description: $t(product.description),
    image: new URL(product.image, $page.url.origin).href,
    offers: { '@type': 'Offer', price: (product.priceCents / 100).toFixed(2), priceCurrency: 'USD', availability: `https://schema.org/${canBuy ? 'InStock' : 'OutOfStock'}`, url: $page.url.origin + $page.url.pathname }
  });

  function add() {
    cart.add({ id: product.id, productName: product.name, variantName: product.category, unitPrice: product.priceCents, image: product.image }, quantity);
    added = true;
  }
</script>

<svelte:head>
  <title>{$t('{name} | Telebey', { name: $t(product.name) })}</title>
  <meta name="description" content={$t(product.description)} />
  {@html ld}
</svelte:head>

<div class="tb-container page">
  <a class="link" href={$l('/shop')}>{$t('All products')}</a>
  <div class="split">
    <div class="media-col">
      <div class="media" class:cat-media={product.isCatalog}><img src={mainImg} alt={product.name} width="800" height="800" /></div>
      {#if gallery.length > 1}
        <div class="thumbs">
          {#each gallery as g (g.id)}
            <button type="button" class:active={mainImg === g.url} on:click={() => (activeImg = g.url)}>
              <img src={g.thumbUrl} alt="" width="72" height="72" />
            </button>
          {/each}
        </div>
      {/if}
    </div>
    <div class="info">
      {#if cat}
        <p class="eyebrow">{cat.brandName} · {product.category}</p>
      {/if}
      <h1>{$t(product.name)}</h1>
      {#if isPreviewCatalog}
        <strong class="price price--soon">{$t('Coming soon — official release pricing pending')}</strong>
      {:else}
        <strong class="price">${(product.priceCents / 100).toFixed(2)}</strong>
      {/if}
      <p>{$t(product.description)}</p>
      {#if cat}
        <div class="id-tags">
          <span><strong>SKU:</strong> {cat.sku}</span>
          {#if cat.gtin}<span><strong>EAN / GTIN:</strong> {cat.gtin} {cat.gtinVerified ? '✓ GS1' : ''}</span>{/if}
          {#if cat.mpn}<span><strong>MPN:</strong> {cat.mpn}</span>{/if}
        </div>
      {/if}
      {#if !isPreviewCatalog}
        <p class="stock" class:no={!canBuy}>{!canBuy ? $t('Out of stock') : !product.sim && product.stock <= 5 ? $t('Only a few left') : $t('In stock')}</p>
      {/if}
      {#if canBuy}
        <form class="buy" action={$l('/cart')}>
          <div class="qty" role="group" aria-label={$t('Quantity')}>
            <button type="button" aria-label={$t('One less')} disabled={quantity <= 1} on:click={() => (quantity -= 1)}>−</button>
            <output>{quantity}</output>
            <button type="button" aria-label={$t('One more')} disabled={quantity >= most} on:click={() => (quantity += 1)}>+</button>
          </div>
          <button name="add" value={product.id} class="btn grow" on:click|preventDefault={add}>{added ? $t('Added to cart') : $t('Add to cart')}</button>
        </form>
        {#if added}<a href={$l('/cart')} class="btn btn--ink btn--wide">{$t('Go to cart')}</a>{/if}
      {:else}
        <p><a class="btn btn--ink" href={$l(`/mail?subject=${encodeURIComponent(`Product inquiry: ${product.name}`)}`)}>{$t('Notify me when available')}</a></p>
      {/if}
    </div>
  </div>

  {#if cat && cat.specs.length > 0}
    <section class="specs-section">
      <h2>{$t('Technical specifications')} ({cat.specs.length})</h2>
      <div class="specs-grid">
        {#each cat.specs as sp}
          <div class="spec-row">
            <span>{sp.label}</span>
            <strong>{sp.value}{sp.unit ? ` ${sp.unit}` : ''}</strong>
          </div>
        {/each}
      </div>
    </section>
  {/if}

  {#if data.more.length > 0}
    <section>
      <h2>{$t('More from the shop')}</h2>
      <div class="more">
        {#each data.more as item (item.id)}
          <a href={$l(`/shop/${item.handle}`)}>
            <img src={item.image} alt="" width="400" height="400" loading="lazy" />
            <span>{$t(item.name)}</span>
            <strong>{item.priceCents > 0 ? `$${(item.priceCents / 100).toFixed(2)}` : $t('View specs')}</strong>
          </a>
        {/each}
      </div>
    </section>
  {/if}
</div>

<style>
  .page { padding-block: 1.75rem 5rem; }
  .split { display: grid; grid-template-columns: 1.1fr 0.9fr; gap: clamp(1.5rem, 5vw, 4rem); align-items: center; margin-top: 1.25rem; }
  .media { border-radius: var(--r-l); overflow: hidden; background: var(--pale); }
  .media.cat-media { background: #fff; border: 1px solid rgba(15, 23, 42, 0.08); padding: 1.5rem; }
  .media.cat-media img { object-fit: contain; aspect-ratio: 1 / 1; }
  .media img { width: 100%; }
  .thumbs { display: flex; gap: 0.6rem; margin-top: 0.75rem; flex-wrap: wrap; }
  .thumbs button { border: 2px solid transparent; border-radius: 10px; background: #fff; padding: 0.35rem; cursor: pointer; }
  .thumbs button.active { border-color: var(--brand, #1479ff); }
  .thumbs img { width: 64px; height: 64px; object-fit: contain; display: block; }
  .eyebrow { font-size: 0.82rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--brand, #1479ff); margin: 0; }
  .price--soon { font-size: 1.15rem !important; color: var(--ink-muted, #475569) !important; }
  .id-tags { display: flex; flex-wrap: wrap; gap: 0.5rem 1rem; font-size: 0.85rem; padding: 0.7rem 0.9rem; background: var(--pale); border-radius: 10px; }
  .specs-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr)); gap: 0.65rem; margin-top: 1.25rem; }
  .spec-row { display: flex; justify-content: space-between; gap: 0.75rem; padding: 0.65rem 0.85rem; background: var(--pale); border-radius: 10px; font-size: 0.88rem; }
  .spec-row span { color: var(--ink-muted, #475569); }
  .spec-row strong { text-align: right; color: var(--ink); }
  .more img { border-radius: var(--r-m); margin-bottom: 0.4rem; background: #fff; object-fit: contain; aspect-ratio: 1 / 1; padding: 0.5rem; }
  .info { display: grid; gap: 1rem; }
  h1 { font-size: clamp(2rem, 4.2vw, 3.2rem); }
  .price { font-family: var(--font-display); font-weight: 800; font-size: 1.9rem; line-height: 1; color: var(--ink); }
  .stock { font-weight: 700; color: var(--ok); }
  .stock.no { color: var(--error); }
  .buy { display: flex; gap: 0.75rem; }
  .grow { flex: 1; }
  .qty { display: flex; align-items: center; }
  .qty button { width: 48px; height: 48px; border: 0; border-radius: var(--r-s); background: var(--pale); color: var(--ink); font-size: 1.35rem; font-weight: 700; line-height: 1; }
  .qty button:disabled { opacity: 0.45; cursor: default; }
  output { min-width: 2.5rem; text-align: center; font-weight: 700; color: var(--ink); }
  section { margin-top: 4rem; }
  .more { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 1.25rem; margin-top: 1.5rem; }
  .more a { display: grid; gap: 0.25rem; align-content: start; color: var(--ink); font-weight: 600; }
  .more img { border-radius: var(--r-m); margin-bottom: 0.4rem; }
  .more a:hover span { text-decoration: underline; }
  @media (max-width: 800px) { .split { grid-template-columns: minmax(0, 1fr); } .more { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
</style>
