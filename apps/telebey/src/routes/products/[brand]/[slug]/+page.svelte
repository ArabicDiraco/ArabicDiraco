<script lang="ts">
  import { page } from '$app/stores';
  import { l, t } from '$lib/i18n';
  import { jsonLd } from '$lib/jsonLd';
  import { cart } from '$lib/stores/shop';
  import type { PageData } from './$types';

  export let data: PageData;

  let quantity = 1;
  let added = false;
  let selectedVariantIdx = 0;
  let activeImg = '';
  let zoomOpen = false;
  let activeTab: 'overview' | 'specs' | 'box' | 'delivery' = 'overview';

  $: product = data.product;
  $: activeVariant = data.variants[selectedVariantIdx] ?? data.variants[0];
  $: effectivePriceCents = product.commercialReady ? activeVariant?.salePriceCents || activeVariant?.retailPriceCents || product.priceCents : 0;
  $: effectiveStock = product.sim ? 99 : product.commercialReady ? activeVariant?.stockQuantity ?? product.stock : 0;
  $: canBuy = product.sim || (product.commercialReady && effectiveStock > 0 && effectivePriceCents > 0);
  $: isPendingPricing = !product.commercialReady || effectivePriceCents <= 0;
  $: mainImg = activeImg || data.gallery[0]?.url || product.image;
  $: activeGalleryItem = data.gallery.find((g) => g.url === mainImg) ?? data.gallery[0];
  $: canonicalUrl = `${$page.url.origin}/products/${product.brandSlug}/${product.slug}`;
  $: ogImage = new URL(mainImg, $page.url.origin).href;
  $: pageTitle =
    data.seoTitle ||
    (product.brandName.toLowerCase() === 'telebey' ? `${data.displayTitle} | Telebey` : `${data.displayTitle} | ${product.brandName} | Telebey`);

  let isSaved = Boolean(data.savedInWishlist);
  $: isSaved = Boolean(data.savedInWishlist);
  $: if (product) {
    quantity = 1;
    added = false;
    selectedVariantIdx = 0;
    activeImg = '';
    zoomOpen = false;
    activeTab = 'overview';
  }

  $: descriptionBlocks = (data.fullDescription || '')
    .split(/\n\n+/)
    .map((block) => {
      const lines = block.split('\n').filter(Boolean);
      if (lines.length > 1 && lines[0]!.length < 64 && !lines[0]!.endsWith('.')) {
        return { heading: lines[0]!, body: lines.slice(1) };
      }
      return { heading: '', body: lines };
    })
    .filter((b) => b.body.length > 0);

  $: specGroups = (() => {
    const map = new Map<string, Array<{ label: string; value: string; unit: string }>>();
    for (const s of data.specs) {
      const g = s.groupName || 'Specifications';
      const arr = map.get(g) ?? [];
      arr.push({ label: s.label, value: s.value, unit: s.unit });
      map.set(g, arr);
    }
    return Array.from(map.entries());
  })();

  $: productLd = jsonLd({
    '@type': 'Product',
    name: data.displayTitle,
    description: data.seoDescription || data.shortDescription,
    sku: activeVariant?.sku || product.sku,
    mpn: product.mpn || undefined,
    gtin13: product.gtin && product.gtin.length === 13 ? product.gtin : undefined,
    brand: { '@type': 'Brand', name: product.brandName },
    image: data.gallery.map((g) => new URL(g.url, $page.url.origin).href),
    ...(canBuy
      ? {
          offers: {
            '@type': 'Offer',
            url: canonicalUrl,
            priceCurrency: product.currency || 'USD',
            price: (effectivePriceCents / 100).toFixed(2),
            availability: 'https://schema.org/InStock'
          }
        }
      : {})
  });

  $: breadcrumbLd = jsonLd({
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${$page.url.origin}${$l('/')}` },
      { '@type': 'ListItem', position: 2, name: product.categoryGroupName, item: `${$page.url.origin}${$l(`/categories/${product.categoryGroup}`)}` },
      { '@type': 'ListItem', position: 3, name: product.brandName, item: `${$page.url.origin}${$l(`/brands/${product.brandSlug}`)}` },
      { '@type': 'ListItem', position: 4, name: data.displayTitle, item: canonicalUrl }
    ]
  });

  function addToCart() {
    cart.add(
      {
        id: product.shopId,
        productName: data.displayTitle,
        variantName: activeVariant?.variantName || product.categoryName,
        unitPrice: effectivePriceCents,
        image: mainImg
      },
      quantity
    );
    added = true;
  }

  async function saveWishlist() {
    if (!data.user) return;
    const res = await fetch('/api/telebey/wishlist', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        productId: product.shopId,
        productName: data.displayTitle,
        variantName: activeVariant?.variantName || product.categoryName,
        unitPrice: effectivePriceCents,
        image: mainImg
      })
    });
    if (res.ok) {
      const body = await res.json();
      isSaved = (body.items || []).some((i: { productId: string }) => i.productId === product.shopId);
    }
  }
</script>

<svelte:head>
  <title>{pageTitle}</title>
  <meta name="description" content={(data.seoDescription || data.shortDescription).slice(0, 160)} />
  <link rel="canonical" href={canonicalUrl} />
  {#if isPendingPricing}<meta name="robots" content="noindex, follow" />{/if}
  <meta property="og:type" content="product" />
  <meta property="og:title" content={pageTitle} />
  <meta property="og:description" content={(data.seoDescription || data.shortDescription).slice(0, 160)} />
  <meta property="og:image" content={ogImage} />
  <meta property="og:url" content={canonicalUrl} />
  {@html productLd}
  {@html breadcrumbLd}
</svelte:head>

<div class="tb-container pdp">
  <nav class="crumbs" aria-label="Breadcrumb">
    <a href={$l('/')}>{$t('Home')}</a> <span>/</span>
    <a href={$l(`/categories/${product.categoryGroup}`)}>{$t(product.categoryGroupName)}</a> <span>/</span>
    <a href={$l(`/brands/${product.brandSlug}`)}>{product.brandName}</a> <span>/</span>
    <span>{data.displayTitle}</span>
  </nav>

  <div class="split">
    <!-- Gallery + Click-to-Zoom -->
    <div class="media-col">
      <div class="hero-stage">
        <button type="button" class="hero-img" on:click={() => (zoomOpen = true)} aria-label="Zoom product photo">
          <img
            src={mainImg}
            alt={`${data.displayTitle} — ${activeGalleryItem?.angle || 'product view'}`}
            width="800"
            height="800"
          />
          <span class="zoom-hint">{$t('Click to zoom')} · {data.gallery.length} {data.gallery.length === 1 ? 'photo' : 'photos'}</span>
        </button>
        {#if data.user}
          <button
            type="button"
            class="heart-btn"
            aria-pressed={isSaved}
            aria-label={isSaved ? $t('Remove from wishlist') : $t('Add to wishlist')}
            title={isSaved ? $t('Saved in wishlist') : $t('Add to wishlist')}
            on:click={saveWishlist}
          >
            <svg width="21" height="21" viewBox="0 0 24 24" fill={isSaved ? '#ff6b4a' : 'none'} stroke={isSaved ? '#ff6b4a' : 'currentColor'} stroke-width="2.1" stroke-linejoin="round" aria-hidden="true">
              <path d="M12 21C5 16 3 12.5 3 9a4.8 4.8 0 0 1 9-2.3A4.8 4.8 0 0 1 21 9c0 3.5-2 7-9 12Z" />
            </svg>
          </button>
        {/if}
      </div>

      {#if data.gallery.length > 1}
        <div class="thumbs" role="list" aria-label="Product gallery">
          {#each data.gallery as g, i (g.id)}
            <button
              type="button"
              class:active={mainImg === g.url}
              on:click={() => (activeImg = g.url)}
              aria-label={`View image ${i + 1}: ${g.angle}`}
            >
              <img src={g.thumbUrl} alt={`${data.displayTitle} ${g.angle}`} width="76" height="76" loading="lazy" />
              <small>{g.angle}</small>
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <!-- Product Summary & Commercial Actions -->
    <div class="info">
      <div class="brand-row">
        <a href={$l(`/brands/${product.brandSlug}`)} class="brand-badge">{product.brandName}</a>
        <a href={$l(`/categories/${product.categorySlug}`)} class="cat-link">{$t(product.categoryName)}</a>
      </div>

      <h1>{data.displayTitle}</h1>

      <div class="id-bar">
        <span><strong>SKU:</strong> {activeVariant?.sku || product.sku}</span>
        {#if product.mpn}<span><strong>MTM / MPN:</strong> {product.mpn}</span>{/if}
        {#if product.gtin}
          <span><strong>EAN / GTIN:</strong> {product.gtin} {#if product.gtinVerified}<em class="gs1">✓ GS1</em>{/if}</span>
        {/if}
      </div>

      <div class="price-row">
        {#if isPendingPricing}
          <strong class="price price--pending">{$t('Pricing pending commercial confirmation')}</strong>
          <span class="avail pending">{$t('Pending release')}</span>
        {:else}
          <strong class="price">${(effectivePriceCents / 100).toFixed(2)}</strong>
          <span class="avail" class:out={!canBuy}>
            {canBuy ? $t('In stock') : $t('Out of stock')}
          </span>
        {/if}
      </div>

      <p class="lead">{data.shortDescription}</p>

      {#if data.highlights.length > 0}
        <div class="highlights-card">
          <h2>{$t('Key highlights')}</h2>
          <ul>
            {#each data.highlights.slice(0, 6) as h}
              <li>{h}</li>
            {/each}
          </ul>
        </div>
      {/if}

      {#if data.variants.length > 1}
        <div class="variants">
          <span class="v-label">{$t('Select configuration')}</span>
          <div class="v-chips">
            {#each data.variants as v, idx (v.id)}
              <button type="button" class:active={selectedVariantIdx === idx} on:click={() => (selectedVariantIdx = idx)}>
                {v.variantName || [v.storage, v.color].filter(Boolean).join(' · ') || v.sku}
              </button>
            {/each}
          </div>
        </div>
      {/if}

      {#if canBuy}
        <div class="buy-row">
          <div class="qty" role="group" aria-label={$t('Quantity')}>
            <button type="button" disabled={quantity <= 1} on:click={() => (quantity -= 1)}>−</button>
            <output>{quantity}</output>
            <button type="button" disabled={quantity >= Math.min(99, effectiveStock)} on:click={() => (quantity += 1)}>+</button>
          </div>
          <button type="button" class="btn grow" on:click={addToCart}>
            {added ? $t('Added to cart') : $t('Add to cart')}
          </button>
        </div>
        {#if added}
          <a href={$l('/cart')} class="btn btn--ink btn--wide">{$t('Go to cart & checkout')}</a>
        {/if}
      {:else}
        <div class="buy-row">
          <a class="btn btn--ink grow" href={$l(`/mail?subject=${encodeURIComponent(`Quote & availability request: ${data.displayTitle} (${product.mpn || product.sku})`)}`)}>
            {$t('Request quote / notify me')}
          </a>
        </div>
      {/if}
    </div>
  </div>

  <!-- Interactive Product Details Tabs -->
  <section class="tabs-shell">
    <div class="tab-bar swipe-row" role="tablist" aria-label="Product information">
      <button type="button" role="tab" aria-selected={activeTab === 'overview'} class:active={activeTab === 'overview'} on:click={() => (activeTab = 'overview')}>
        {$t('Description & Use Cases')}
      </button>
      <button type="button" role="tab" aria-selected={activeTab === 'specs'} class:active={activeTab === 'specs'} on:click={() => (activeTab = 'specs')}>
        {$t('Technical Specifications')} ({data.specs.length})
      </button>
      <button type="button" role="tab" aria-selected={activeTab === 'box'} class:active={activeTab === 'box'} on:click={() => (activeTab = 'box')}>
        {$t("In the Box & Warranty")}
      </button>
      <button type="button" role="tab" aria-selected={activeTab === 'delivery'} class:active={activeTab === 'delivery'} on:click={() => (activeTab = 'delivery')}>
        {$t('Delivery & Verification')}
      </button>
    </div>

    <div class="tab-panel">
      {#if activeTab === 'overview'}
        <div class="desc-grid">
          {#each descriptionBlocks as blk}
            <div class="desc-block">
              {#if blk.heading}<h3>{blk.heading}</h3>{/if}
              {#each blk.body as line}
                <p>{line}</p>
              {/each}
            </div>
          {/each}
        </div>
      {:else if activeTab === 'specs'}
        {#if specGroups.length > 0}
          <div class="spec-groups">
            {#each specGroups as [groupName, rows]}
              <div class="spec-group">
                <h3>{groupName}</h3>
                <dl>
                  {#each rows as r}
                    <div class="spec-row">
                      <dt>{r.label}</dt>
                      <dd>{r.value}{r.unit ? ` ${r.unit}` : ''}</dd>
                    </div>
                  {/each}
                </dl>
              </div>
            {/each}
          </div>
        {:else}
          <p class="muted">{$t('Detailed technical specifications are currently being verified.')}</p>
        {/if}
      {:else if activeTab === 'box'}
        <div class="two-col">
          <div class="sub-card">
            <h3>{$t("What's in the box (Verified)")}</h3>
            {#if data.boxContents.length > 0}
              <ul>
                {#each data.boxContents as item}
                  <li>{item}</li>
                {/each}
              </ul>
            {:else}
              <p class="muted">{$t('Official box contents will be displayed once verified with the authorized distributor.')}</p>
            {/if}
          </div>
          <div class="sub-card">
            <h3>{$t('Warranty')}</h3>
            {#if data.warranty}
              <p>{data.warranty}</p>
            {:else}
              <p class="muted">{$t('Manufacturer warranty coverage varies by destination market (UAE, Saudi Arabia, EU, UK, US) and is confirmed on your Telebey invoice at checkout.')}</p>
            {/if}
          </div>
        </div>
      {:else}
        <div class="two-col">
          <div class="sub-card">
            <h3>{$t('Regional Delivery & Availability')}</h3>
            {#if data.markets.length > 0}
              <ul>
                {#each data.markets as m (m.countryCode)}
                  <li><strong>{m.countryCode}:</strong> {m.shippingNotes || $t('Approved for sale')}</li>
                {/each}
              </ul>
            {:else}
              <p class="muted">{$t('Regional shipping timelines for UAE, Saudi Arabia, and Europe are published as soon as distributor stock is confirmed.')}</p>
            {/if}
          </div>
          <div class="sub-card">
            <h3>{$t('Data & Image Verification')}</h3>
            <p><strong>{$t('Specification source')}:</strong> {data.sourceName}</p>
            <p><strong>{$t('Image license')}:</strong> {activeGalleryItem?.licenseText || 'Verified official product photography'}</p>
            {#if product.gtin}
              <p><strong>GS1 GTIN:</strong> {product.gtin} ({product.gtinVerified ? 'Modulo-10 verified' : 'Pending verification'})</p>
            {/if}
          </div>
        </div>
      {/if}
    </div>
  </section>

  <!-- Always-accessible full Specifications table below tabs for SEO & quick scanning -->
  {#if activeTab !== 'specs' && specGroups.length > 0}
    <section class="block">
      <div class="block-head">
        <h2>{$t('Complete technical specifications')} ({data.specs.length})</h2>
      </div>
      <div class="spec-groups">
        {#each specGroups as [groupName, rows]}
          <div class="spec-group">
            <h3>{groupName}</h3>
            <dl>
              {#each rows as r}
                <div class="spec-row">
                  <dt>{r.label}</dt>
                  <dd>{r.value}{r.unit ? ` ${r.unit}` : ''}</dd>
                </div>
              {/each}
            </dl>
          </div>
        {/each}
      </div>
    </section>
  {/if}

  {#if data.related.length > 0}
    <section class="block">
      <h2>{$t('Related {brand} & {cat} products', { brand: product.brandName, cat: $t(product.categoryGroupName) })}</h2>
      <div class="rel-grid">
        {#each data.related as r (r.id)}
          <a href={$l(r.productPath)} class="rel-card">
            <img src={r.image} alt={r.name} width="320" height="320" loading="lazy" />
            <small>{r.brandName}</small>
            <span>{r.name}</span>
            <strong>{r.commercialReady && r.priceCents > 0 ? `$${(r.priceCents / 100).toFixed(2)}` : $t('View specs')}</strong>
          </a>
        {/each}
      </div>
    </section>
  {/if}

  {#if data.recommended.length > 0}
    <section class="block">
      <h2>{$t('Recommended for you')}</h2>
      <div class="rel-grid">
        {#each data.recommended as r (r.id)}
          <a href={$l(r.productPath)} class="rel-card">
            <img src={r.image} alt={r.name} width="320" height="320" loading="lazy" />
            <small>{r.brandName}</small>
            <span>{r.name}</span>
            <strong>{r.commercialReady && r.priceCents > 0 ? `$${(r.priceCents / 100).toFixed(2)}` : $t('View specs')}</strong>
          </a>
        {/each}
      </div>
    </section>
  {/if}
</div>

<!-- Lightbox Image Zoom Modal -->
{#if zoomOpen}
  <div class="zoom-backdrop" role="dialog" tabindex="-1" aria-modal="true" aria-label={data.displayTitle} on:click={() => (zoomOpen = false)} on:keydown={(e) => e.key === 'Escape' && (zoomOpen = false)}>
    <div class="zoom-box" role="presentation" on:click|stopPropagation on:keydown|stopPropagation>
      <button type="button" class="zoom-close" aria-label="Close zoom" on:click={() => (zoomOpen = false)}>✕</button>
      <img src={mainImg} alt={data.displayTitle} />
      {#if data.gallery.length > 1}
        <div class="zoom-thumbs">
          {#each data.gallery as g (g.id)}
            <button type="button" class:active={mainImg === g.url} on:click={() => (activeImg = g.url)}>
              <img src={g.thumbUrl} alt={g.angle} width="56" height="56" />
            </button>
          {/each}
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .pdp { padding-block: 1.75rem 5rem; display: grid; gap: 2.25rem; }
  .crumbs { display: flex; flex-wrap: wrap; gap: 0.45rem; font-size: 0.86rem; color: var(--ink-muted, #64748b); }
  .crumbs a { color: inherit; text-decoration: none; }
  .crumbs a:hover { text-decoration: underline; }
  .split { display: grid; grid-template-columns: 1.05fr 0.95fr; gap: clamp(1.5rem, 4vw, 3.5rem); align-items: start; }
  .hero-stage { position: relative; }
  .hero-img { position: relative; width: 100%; background: #fff; border: 1px solid rgba(15, 23, 42, 0.09); border-radius: var(--r-l, 22px); padding: 1.75rem; cursor: zoom-in; display: block; overflow: hidden; }
  .heart-btn { position: absolute; top: 0.9rem; inset-inline-end: 0.9rem; z-index: 2; width: 42px; height: 42px; border-radius: 999px; border: 1px solid rgba(15, 23, 42, 0.1); background: rgba(255, 255, 255, 0.94); color: var(--ink); display: grid; place-items: center; cursor: pointer; transition: transform 0.15s ease, border-color 0.15s ease; }
  .heart-btn:hover { transform: scale(1.06); border-color: #ff6b4a; }
  .hero-img img { width: 100%; aspect-ratio: 1 / 1; object-fit: contain; display: block; transition: transform 0.25s ease; }
  .hero-img:hover img { transform: scale(1.04); }
  .zoom-hint { position: absolute; bottom: 0.85rem; right: 0.9rem; font-size: 0.76rem; font-weight: 700; padding: 0.28rem 0.65rem; border-radius: 999px; background: rgba(15, 23, 42, 0.78); color: #fff; }
  .thumbs { display: flex; gap: 0.6rem; flex-wrap: wrap; margin-top: 0.8rem; }
  .thumbs button { border: 2px solid rgba(15, 23, 42, 0.09); border-radius: 12px; background: #fff; padding: 0.35rem; cursor: pointer; display: grid; gap: 0.2rem; justify-items: center; }
  .thumbs button.active { border-color: var(--brand, #1479ff); }
  .thumbs img { width: 68px; height: 68px; object-fit: contain; display: block; }
  .thumbs small { font-size: 0.68rem; color: var(--ink-muted, #64748b); text-transform: capitalize; }
  .info { display: grid; gap: 0.95rem; }
  .brand-row { display: flex; align-items: center; gap: 0.65rem; flex-wrap: wrap; }
  .brand-badge { display: inline-flex; align-items: center; padding: 0.28rem 0.75rem; border-radius: 999px; background: #0f172a; color: #fff; font-size: 0.78rem; font-weight: 800; letter-spacing: 0.05em; text-transform: uppercase; text-decoration: none; }
  .cat-link { font-size: 0.84rem; font-weight: 700; color: var(--brand, #1479ff); text-decoration: none; }
  h1 { margin: 0; font-size: clamp(1.65rem, 3.2vw, 2.45rem); line-height: 1.18; }
  .id-bar { display: flex; flex-wrap: wrap; gap: 0.45rem 1rem; padding: 0.65rem 0.9rem; background: var(--pale, #f8fafc); border-radius: 12px; font-size: 0.83rem; }
  .gs1 { font-style: normal; font-weight: 700; color: #166534; }
  .price-row { display: flex; align-items: center; gap: 0.85rem; flex-wrap: wrap; }
  .price { font-family: var(--font-display); font-size: 2rem; font-weight: 800; color: var(--ink); }
  .price--pending { font-size: 1.1rem; color: #475569; }
  .avail { font-size: 0.8rem; font-weight: 700; padding: 0.24rem 0.68rem; border-radius: 999px; background: #dcfce7; color: #166534; }
  .avail.out { background: #fee2e2; color: #991b1b; }
  .avail.pending { background: #fef3c7; color: #92400e; }
  .lead { margin: 0; color: var(--ink-muted, #334155); line-height: 1.65; }
  .highlights-card { background: #f8fafc; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px; padding: 1rem 1.15rem; }
  .highlights-card h2 { margin: 0 0 0.5rem; font-size: 0.92rem; text-transform: uppercase; letter-spacing: 0.04em; color: var(--ink); }
  .highlights-card ul { margin: 0; padding-left: 1.15rem; display: grid; gap: 0.35rem; font-size: 0.88rem; color: #1e293b; }
  .variants { display: grid; gap: 0.45rem; }
  .v-label { font-size: 0.8rem; font-weight: 700; text-transform: uppercase; color: var(--ink-muted, #64748b); }
  .v-chips { display: flex; flex-wrap: wrap; gap: 0.45rem; }
  .v-chips button { border: 1px solid rgba(15, 23, 42, 0.16); background: #fff; border-radius: 10px; padding: 0.45rem 0.8rem; font-weight: 600; cursor: pointer; }
  .v-chips button.active { background: var(--ink); color: #fff; border-color: var(--ink); }
  .buy-row { display: flex; gap: 0.65rem; flex-wrap: wrap; }
  .grow { flex: 1 1 12rem; }
  .qty { display: flex; align-items: center; }
  .qty button { width: 44px; height: 44px; border: 0; border-radius: 10px; background: var(--pale, #f1f5f9); font-size: 1.25rem; font-weight: 700; cursor: pointer; }
  .qty output { min-width: 2.3rem; text-align: center; font-weight: 700; }
  .tabs-shell { background: #fff; border: 1px solid rgba(15, 23, 42, 0.09); border-radius: 20px; overflow: hidden; }
  .tab-bar { display: flex; gap: 0.25rem; padding: 0.65rem 0.85rem; background: #f8fafc; border-bottom: 1px solid rgba(15, 23, 42, 0.08); overflow-x: auto; }
  .tab-bar button { border: 0; background: transparent; padding: 0.55rem 0.95rem; border-radius: 999px; font-weight: 700; font-size: 0.88rem; color: #475569; cursor: pointer; white-space: nowrap; }
  .tab-bar button.active { background: #0f172a; color: #fff; }
  .tab-panel { padding: 1.35rem; }
  .desc-grid { display: grid; gap: 1.15rem; max-width: 72ch; }
  .desc-block h3 { margin: 0 0 0.35rem; font-size: 1.05rem; color: var(--ink); }
  .desc-block p { margin: 0 0 0.4rem; line-height: 1.68; color: #334155; }
  .two-col { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 1rem; }
  .sub-card { background: #f8fafc; border-radius: 14px; padding: 1rem 1.15rem; }
  .sub-card h3 { margin: 0 0 0.5rem; font-size: 1rem; }
  .sub-card ul { margin: 0; padding-left: 1.15rem; display: grid; gap: 0.35rem; }
  .muted { color: var(--ink-muted, #64748b); }
  .block { display: grid; gap: 1rem; }
  .block h2 { margin: 0; font-size: 1.45rem; }
  .spec-groups { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 1rem; }
  .spec-group { background: #fff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px; padding: 1rem; }
  .spec-group h3 { margin: 0 0 0.65rem; font-size: 0.95rem; color: var(--brand, #1479ff); }
  .spec-group dl { margin: 0; display: grid; gap: 0.45rem; }
  .spec-row { display: flex; justify-content: space-between; gap: 0.75rem; font-size: 0.85rem; padding-bottom: 0.35rem; border-bottom: 1px solid rgba(15, 23, 42, 0.06); }
  .spec-row dt { color: var(--ink-muted, #64748b); }
  .spec-row dd { margin: 0; font-weight: 600; text-align: right; color: var(--ink); }
  .rel-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(210px, 1fr)); gap: 1rem; }
  .rel-card { background: #fff; border: 1px solid rgba(15, 23, 42, 0.08); border-radius: 16px; padding: 0.9rem; display: grid; gap: 0.35rem; text-decoration: none; color: var(--ink); }
  .rel-card img { width: 100%; aspect-ratio: 1 / 1; object-fit: contain; background: #f8fafc; border-radius: 10px; padding: 0.5rem; }
  .rel-card small { font-size: 0.74rem; font-weight: 700; color: var(--brand, #1479ff); text-transform: uppercase; }
  .rel-card span { font-weight: 600; font-size: 0.9rem; }
  .rel-card strong { font-family: var(--font-display); font-size: 1.05rem; font-weight: 800; }
  .zoom-backdrop { position: fixed; inset: 0; background: rgba(15, 23, 42, 0.84); display: grid; place-items: center; padding: 1.25rem; z-index: 999; }
  .zoom-box { position: relative; background: #fff; border-radius: 20px; padding: 1.5rem; max-width: min(92vw, 900px); max-height: 90vh; display: grid; gap: 1rem; justify-items: center; }
  .zoom-box > img { max-width: 100%; max-height: 70vh; object-fit: contain; }
  .zoom-close { position: absolute; top: 0.8rem; right: 0.8rem; width: 38px; height: 38px; border-radius: 999px; border: 0; background: #0f172a; color: #fff; font-size: 1rem; cursor: pointer; }
  .zoom-thumbs { display: flex; gap: 0.5rem; flex-wrap: wrap; justify-content: center; }
  .zoom-thumbs button { border: 2px solid transparent; border-radius: 8px; padding: 0.2rem; background: #f8fafc; cursor: pointer; }
  .zoom-thumbs button.active { border-color: #1479ff; }
  .zoom-thumbs img { width: 52px; height: 52px; object-fit: contain; display: block; }
  @media (max-width: 820px) { .split { grid-template-columns: minmax(0, 1fr); } }
</style>
