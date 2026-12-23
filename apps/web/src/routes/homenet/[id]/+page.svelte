<script lang="ts">
  import SeoHead from '$components/common/SeoHead.svelte';
  import { deviceSaves, isKept, toggleSave } from '$lib/stores/deviceSaves';
  import type { HomeNetProperty } from '$lib/server/homenetStore';

  export let data;
  export let form;

  $: property = data.property as HomeNetProperty;
  $: gallery = property.images.length ? property.images : ['/homenet/images/house.jpg'];
  $: sidePhotos = gallery.slice(1, 5);
  $: livingSqm = Math.round(property.areaSqft * 0.092903);
  $: pricePerSqm = livingSqm > 0 ? Math.round(property.price / livingSqm) : null;
  $: displayAddress = (() => {
    const addr = (property.address || '').trim();
    const parts = [addr];
    if (property.neighborhood && !addr.toLowerCase().includes(property.neighborhood.toLowerCase())) {
      parts.push(property.neighborhood);
    }
    if (property.city && !addr.toLowerCase().includes(property.city.toLowerCase())) {
      parts.push(property.city);
    }
    return parts.filter(Boolean).join(', ');
  })();

  let saved = data.isFavorite;
  $: if (property.id) saved = data.user ? data.isFavorite : isKept($deviceSaves, 'home', property.id);

  let lightboxIndex: number | null = null;
  let copied = false;
  let showPhone = false;

  function fmtPrice(p: HomeNetProperty): string {
    const num = `AED ${Math.round(p.price).toLocaleString('en-US')}`;
    if (p.pricePeriod === 'month') return `${num} / mo`;
    if (p.pricePeriod === 'year') return `${num} / yr`;
    return num;
  }

  async function toggleFavorite() {
    if (!data.user) {
      toggleSave({ kind: 'home', id: property.id, title: property.title });
      return;
    }
    saved = !saved;
    try {
      const res = await fetch('/api/homenet/favorites', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ propertyId: property.id })
      });
      if (!res.ok) throw new Error('failed');
    } catch {
      saved = !saved;
    }
  }

  async function shareListing() {
    const shareUrl = window.location.href;
    if (navigator.share) {
      await navigator.share({ title: property.title, url: shareUrl }).catch(() => {});
      return;
    }
    await navigator.clipboard?.writeText(shareUrl).catch(() => {});
    copied = true;
    setTimeout(() => (copied = false), 2200);
  }
</script>

<SeoHead
  title="{property.title} | {property.city} | HomeNet"
  description={property.description || `${property.title} in ${property.city}, ${fmtPrice(property)} on HomeNet.`}
/>

<div class="fd-page">
  <div class="fd-topbar">
    <nav class="fd-crumbs" aria-label="Breadcrumb">
      <a href="/homenet">HomeNet</a>
      <span>›</span>
      <a href="/homenet?purpose={property.purpose}">{property.purpose === 'rent' ? 'Rent' : 'Buy'}</a>
      <span>›</span>
      <a href="/homenet">{property.city}</a>
      {#if property.neighborhood}
        <span>›</span>
        <span>{property.neighborhood}</span>
      {/if}
    </nav>

    <div class="fd-top-actions">
      <button type="button" class="fd-icon-btn" class:saved on:click={toggleFavorite}>
        <svg width="15" height="15" viewBox="0 0 24 24" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z" />
        </svg>
        <span>{saved ? 'Saved' : 'Save'}</span>
      </button>
      <button type="button" class="fd-icon-btn" on:click={shareListing}>
        <span>{copied ? 'Copied' : 'Share'}</span>
      </button>
    </div>
  </div>

  <!-- Adaptive 5-Photo Mosaic Gallery -->
  <section class="fd-mosaic" class:single={gallery.length === 1}>
    <button type="button" class="fd-mosaic-main" on:click={() => (lightboxIndex = 0)}>
      <img src={gallery[0]} alt={property.title} />
      <span class="fd-photo-count">All photos ({gallery.length})</span>
    </button>

    {#if sidePhotos.length > 0}
      <div class="fd-mosaic-side fd-mosaic-side--{sidePhotos.length}">
        {#each sidePhotos as img, i}
          <button type="button" class="fd-mosaic-tile" on:click={() => (lightboxIndex = i + 1)}>
            <img src={img} alt="{property.title} view {i + 2}" loading="lazy" />
          </button>
        {/each}
      </div>
    {/if}
  </section>

  <!-- 2-Column Funda Detail Layout -->
  <div class="fd-grid">
    <div class="fd-main">
      <header class="fd-header">
        <div class="fd-badges">
          <span class="fd-badge fd-badge--amber">{property.purpose === 'rent' ? 'For rent' : 'For sale'}</span>
          <span class="fd-badge">{property.category}</span>
          <span class="fd-badge">{property.status}</span>
        </div>

        <h1>{property.title}</h1>
        <p class="fd-address">{displayAddress}</p>

        <div class="fd-key-specs">
          <div class="fd-spec-pill">
            <strong>{livingSqm} m²</strong>
            <span>({property.areaSqft.toLocaleString('en-US')} sq ft) living</span>
          </div>
          {#if property.bedrooms > 0}
            <div class="fd-spec-pill">
              <strong>{property.bedrooms}</strong>
              <span>{property.bedrooms === 1 ? 'bedroom' : 'bedrooms'}</span>
            </div>
          {/if}
          <div class="fd-spec-pill">
            <strong>{property.bathrooms}</strong>
            <span>{property.bathrooms === 1 ? 'bathroom' : 'bathrooms'}</span>
          </div>
          {#if property.yearBuilt}
            <div class="fd-spec-pill">
              <strong>{property.yearBuilt}</strong>
              <span>built</span>
            </div>
          {/if}
        </div>

        <div class="fd-price-row">
          <span class="fd-price">{fmtPrice(property)}</span>
          <span class="fd-price-note">
            {property.purpose === 'buy' ? 'asking price' : 'rental rate'}
            {#if pricePerSqm && property.purpose === 'buy'}
              · AED {pricePerSqm.toLocaleString('en-US')} / m²
            {/if}
          </span>
          {#if property.purpose === 'buy'}
            <a class="fd-calc-link" href="/homenet/mortgage?price={property.price}">Calculate mortgage ›</a>
          {/if}
        </div>
      </header>

      <section class="fd-section">
        <h2>Description</h2>
        <p class="fd-desc">{property.description}</p>
      </section>

      <section class="fd-section">
        <h2>Characteristics</h2>

        <div class="fd-spec-group">
          <h3>Transfer &amp; pricing</h3>
          <dl class="fd-table">
            <div>
              <dt>Asking price</dt>
              <dd>{fmtPrice(property)}</dd>
            </div>
            {#if pricePerSqm && property.purpose === 'buy'}
              <div>
                <dt>Price per m²</dt>
                <dd>AED {pricePerSqm.toLocaleString('en-US')} / m²</dd>
              </div>
            {/if}
            <div>
              <dt>Listing status</dt>
              <dd style="text-transform: capitalize;">{property.status}</dd>
            </div>
            <div>
              <dt>Listing type</dt>
              <dd>{property.purpose === 'rent' ? 'For rent' : 'For sale'}</dd>
            </div>
          </dl>
        </div>

        <div class="fd-spec-group">
          <h3>Building &amp; dimensions</h3>
          <dl class="fd-table">
            <div>
              <dt>Property category</dt>
              <dd style="text-transform: capitalize;">{property.category}</dd>
            </div>
            <div>
              <dt>Living area</dt>
              <dd>{livingSqm} m² ({property.areaSqft.toLocaleString('en-US')} sq ft)</dd>
            </div>
            <div>
              <dt>Bedrooms</dt>
              <dd>{property.bedrooms}</dd>
            </div>
            <div>
              <dt>Bathrooms</dt>
              <dd>{property.bathrooms}</dd>
            </div>
            <div>
              <dt>Kitchens</dt>
              <dd>{property.kitchens}</dd>
            </div>
            {#if property.yearBuilt}
              <div>
                <dt>Year built</dt>
                <dd>{property.yearBuilt}</dd>
              </div>
            {/if}
          </dl>
        </div>

        <div class="fd-spec-group">
          <h3>Location &amp; neighborhood</h3>
          <dl class="fd-table">
            <div>
              <dt>City</dt>
              <dd>{property.city}</dd>
            </div>
            {#if property.neighborhood}
              <div>
                <dt>District</dt>
                <dd>{property.neighborhood}</dd>
              </div>
            {/if}
            {#if property.address}
              <div>
                <dt>Address</dt>
                <dd>{property.address}</dd>
              </div>
            {/if}
          </dl>
        </div>

        {#if property.amenities.length > 0}
          <div class="fd-spec-group">
            <h3>Amenities &amp; features</h3>
            <div class="fd-amenities">
              {#each property.amenities as item}
                <span class="fd-amenity-chip">{item}</span>
              {/each}
            </div>
          </div>
        {/if}
      </section>
    </div>

    <aside class="fd-sidebar">
      <div class="fd-side-card">
        {#if property.agent}
          <div class="fd-agent-head">
            <img src={property.agent.avatarUrl || '/homenet/art/advisor-tariq.svg'} alt={property.agent.name} />
            <div>
              <a href="/homenet/agents/{property.agent.id}" class="fd-agent-name">{property.agent.name}</a>
              <span class="fd-agent-agency">{property.agent.agency || property.agent.role}</span>
            </div>
          </div>

          <div class="fd-agent-btns">
            <button type="button" class="fd-phone-btn" on:click={() => (showPhone = !showPhone)}>
              {showPhone ? property.agent.phone : 'Show phone number'}
            </button>
            <a href="/homenet/agents/{property.agent.id}" class="fd-outline-btn">View advisor profile</a>
          </div>
        {/if}

        <div class="fd-divider"></div>

        <h3>Schedule a viewing</h3>
        <p class="fd-side-sub">Choose a day that suits you, or ask your question.</p>

        {#if form?.sent}
          <div class="ad-alert ad-alert--success">
            Thank you. Your request is saved, and its number is <strong>{form.leadId}</strong>. We answer to the email address you filled in.
          </div>
        {:else}
          {#if form?.error}
            <div class="ad-alert ad-alert--error">{form.error}</div>
          {/if}
          <form method="POST" action="?/inquire" class="fd-form">
            <label>
              <span>Full name</span>
              <input class="ad-input" name="name" required value={form?.values?.name ?? ''} placeholder="Your name" />
            </label>
            <label>
              <span>Email address</span>
              <input class="ad-input" type="email" name="email" required value={form?.values?.email ?? ''} placeholder="you@example.com" />
            </label>
            <label>
              <span>Phone number</span>
              <input class="ad-input" name="phone" value={form?.values?.phone ?? ''} placeholder="+971 50 000 0000" />
            </label>
            <label>
              <span>Preferred date</span>
              <input class="ad-input" type="date" name="preferredDate" value={form?.values?.preferredDate ?? ''} />
            </label>
            <label>
              <span>Message</span>
              <textarea class="ad-input" name="message" rows="3" placeholder="Ask about availability, floor plans, or financing…">{form?.values?.message ?? ''}</textarea>
            </label>
            <button type="submit" class="fd-submit-btn">Plan a viewing</button>
          </form>
        {/if}
      </div>
    </aside>
  </div>

  {#if data.similar.length > 0}
    <section class="fd-similar">
      <h2>Similar properties in Dubai</h2>
      <div class="fd-sim-grid">
        {#each data.similar as s (s.id)}
          <a href="/homenet/{s.slug}" class="fd-sim-card">
            <img src={s.images[0] || '/homenet/images/house.jpg'} alt={s.title} loading="lazy" />
            <div class="fd-sim-body">
              <strong class="fd-sim-title">{s.title}</strong>
              <span class="fd-sim-loc">{s.neighborhood ? `${s.neighborhood}, ${s.city}` : s.city}</span>
              <span class="fd-sim-price">{fmtPrice(s)}</span>
            </div>
          </a>
        {/each}
      </div>
    </section>
  {/if}
</div>

<svelte:window on:keydown={(e) => e.key === 'Escape' && (lightboxIndex = null)} />

{#if lightboxIndex !== null}
  <div
    class="fd-lightbox"
    role="dialog"
    aria-modal="true"
    tabindex="-1"
    on:click={() => (lightboxIndex = null)}
    on:keydown={(e) => e.key === 'Escape' && (lightboxIndex = null)}
  >
    <div class="fd-lightbox-inner" role="presentation" on:click|stopPropagation on:keydown|stopPropagation>
      <button type="button" class="fd-lb-close" aria-label="Close photos" on:click={() => (lightboxIndex = null)}>×</button>
      <img src={gallery[lightboxIndex]} alt="{property.title} photo {lightboxIndex + 1}" />
      {#if gallery.length > 1}
        <div class="fd-lb-nav">
          <button
            type="button"
            on:click={() => (lightboxIndex = ((lightboxIndex ?? 0) - 1 + gallery.length) % gallery.length)}
          >‹ Prev</button>
          <span>{(lightboxIndex ?? 0) + 1} / {gallery.length}</span>
          <button
            type="button"
            on:click={() => (lightboxIndex = ((lightboxIndex ?? 0) + 1) % gallery.length)}
          >Next ›</button>
        </div>
      {/if}
    </div>
  </div>
{/if}

<style>
  .fd-page {
    padding: 1.25rem var(--gutter) 3.5rem;
  }

  .fd-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 1rem;
    flex-wrap: wrap;
    margin-bottom: 1rem;
  }

  .fd-crumbs {
    display: flex;
    align-items: center;
    gap: 0.45rem;
    flex-wrap: wrap;
    font-size: 0.84rem;
    color: var(--ad-muted);
  }

  .fd-crumbs a {
    color: #0071b3;
    text-decoration: none;
  }

  .fd-crumbs a:hover {
    text-decoration: underline;
  }

  .fd-top-actions {
    display: flex;
    gap: 0.5rem;
  }

  .fd-icon-btn {
    display: inline-flex;
    align-items: center;
    gap: 0.35rem;
    padding: 0.45rem 0.9rem;
    border-radius: 999px;
    border: 1px solid var(--ad-card-line);
    background: #ffffff;
    font-size: 0.85rem;
    font-weight: 600;
    color: var(--ad-ink);
    cursor: pointer;
  }

  .fd-icon-btn:hover {
    background: var(--ad-fill);
  }

  .fd-icon-btn.saved {
    color: #e11d48;
    border-color: #fecdd3;
    background: #fff1f2;
  }

  .fd-mosaic {
    display: grid;
    grid-template-columns: 1.65fr 1fr;
    gap: 8px;
    border-radius: 16px;
    overflow: hidden;
    margin-bottom: 2rem;
    height: 440px;
  }

  .fd-mosaic.single {
    grid-template-columns: 1fr;
  }

  .fd-mosaic-main,
  .fd-mosaic-tile {
    position: relative;
    height: 100%;
    min-height: 0;
    border: none;
    padding: 0;
    background: var(--ad-fill);
    cursor: pointer;
    overflow: hidden;
  }

  .fd-mosaic-main img,
  .fd-mosaic-tile img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }

  .fd-mosaic-side {
    display: grid;
    grid-template-columns: repeat(2, 1fr);
    grid-template-rows: repeat(2, 1fr);
    gap: 8px;
    height: 100%;
    min-height: 0;
  }

  .fd-mosaic-side--1 {
    grid-template-columns: 1fr;
    grid-template-rows: 1fr;
  }

  .fd-mosaic-side--2 {
    grid-template-columns: 1fr;
    grid-template-rows: repeat(2, 1fr);
  }

  .fd-mosaic-side--3 .fd-mosaic-tile:first-child {
    grid-column: span 2;
  }

  .fd-photo-count {
    position: absolute;
    z-index: 2;
    bottom: 14px;
    left: 14px;
    padding: 0.42rem 0.9rem;
    border-radius: 8px;
    background: rgba(18, 20, 23, 0.86);
    color: #ffffff;
    font-size: 0.82rem;
    font-weight: 600;
  }

  .fd-grid {
    display: grid;
    grid-template-columns: 1.7fr 1fr;
    gap: 2.25rem;
    align-items: start;
  }

  .fd-badges {
    display: flex;
    gap: 0.45rem;
    margin-bottom: 0.6rem;
    flex-wrap: wrap;
  }

  .fd-badge {
    padding: 0.25rem 0.7rem;
    border-radius: 999px;
    background: var(--ad-fill);
    color: var(--ad-ink);
    font-size: 0.76rem;
    font-weight: 600;
    text-transform: capitalize;
  }

  .fd-badge--amber {
    background: #fff3d6;
    color: #8a5300;
  }

  .fd-header h1 {
    font-size: clamp(1.65rem, 3vw, 2.25rem);
    line-height: 1.15;
    margin: 0;
  }

  .fd-address {
    margin: 0.35rem 0 0;
    font-size: 0.96rem;
    color: var(--ad-muted);
  }

  .fd-key-specs {
    margin-top: 1.1rem;
    display: flex;
    gap: 1.25rem;
    flex-wrap: wrap;
    padding: 0.95rem 1.15rem;
    background: var(--ad-band);
    border-radius: 12px;
  }

  .fd-spec-pill {
    display: flex;
    align-items: baseline;
    gap: 0.35rem;
    font-variant-numeric: tabular-nums;
  }

  .fd-spec-pill strong {
    font-family: var(--ad-heading-font);
    font-size: 1.05rem;
    color: var(--ad-ink);
  }

  .fd-spec-pill span {
    font-size: 0.84rem;
    color: var(--ad-muted);
  }

  .fd-price-row {
    margin-top: 1.25rem;
    padding-bottom: 1.5rem;
    border-bottom: 1px solid var(--ad-line);
    display: flex;
    align-items: baseline;
    gap: 0.75rem;
    flex-wrap: wrap;
  }

  .fd-price {
    font-family: var(--ad-heading-font);
    font-size: clamp(1.6rem, 2.8vw, 2.05rem);
    font-weight: 600;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .fd-price-note {
    font-size: 0.9rem;
    color: var(--ad-muted);
  }

  .fd-calc-link {
    margin-left: auto;
    font-size: 0.88rem;
    font-weight: 600;
    color: #0071b3;
    text-decoration: none;
  }

  .fd-calc-link:hover {
    text-decoration: underline;
  }

  .fd-section {
    padding: 1.75rem 0;
    border-bottom: 1px solid var(--ad-line);
  }

  .fd-section h2 {
    font-size: 1.35rem;
    margin: 0 0 0.9rem;
  }

  .fd-desc {
    margin: 0;
    line-height: 1.7;
    color: var(--ad-text);
    white-space: pre-line;
  }

  .fd-spec-group {
    margin-top: 1.35rem;
  }

  .fd-spec-group:first-of-type {
    margin-top: 0;
  }

  .fd-spec-group h3 {
    font-size: 1rem;
    margin: 0 0 0.55rem;
    color: var(--ad-ink);
  }

  .fd-table {
    margin: 0;
  }

  .fd-table > div {
    display: grid;
    grid-template-columns: 1fr 1.3fr;
    gap: 1rem;
    padding: 0.7rem 0;
    border-bottom: 1px dashed var(--ad-line);
  }

  .fd-table dt {
    font-size: 0.9rem;
    color: var(--ad-muted);
  }

  .fd-table dd {
    margin: 0;
    font-size: 0.92rem;
    font-weight: 500;
    color: var(--ad-ink);
    font-variant-numeric: tabular-nums;
  }

  .fd-amenities {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
    margin-top: 0.5rem;
  }

  .fd-amenity-chip {
    padding: 0.4rem 0.85rem;
    border-radius: 999px;
    background: var(--ad-fill);
    font-size: 0.84rem;
    color: var(--ad-ink);
  }

  .fd-sidebar {
    position: sticky;
    top: 84px;
  }

  .fd-side-card {
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 16px;
    padding: 1.35rem;
    box-shadow: var(--shadow-md);
  }

  .fd-agent-head {
    display: flex;
    align-items: center;
    gap: 0.85rem;
  }

  .fd-agent-head img {
    width: 54px;
    height: 54px;
    border-radius: 999px;
    object-fit: cover;
  }

  .fd-agent-name {
    display: block;
    font-family: var(--ad-heading-font);
    font-size: 1.02rem;
    font-weight: 600;
    color: #0071b3;
    text-decoration: none;
  }

  .fd-agent-agency {
    display: block;
    font-size: 0.82rem;
    color: var(--ad-muted);
  }

  .fd-agent-btns {
    margin-top: 0.95rem;
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 0.5rem;
  }

  .fd-phone-btn,
  .fd-outline-btn {
    padding: 0.55rem 0.75rem;
    border-radius: 10px;
    border: 1px solid #0071b3;
    background: #ffffff;
    color: #0071b3;
    font-size: 0.82rem;
    font-weight: 600;
    text-align: center;
    text-decoration: none;
    cursor: pointer;
  }

  .fd-divider {
    height: 1px;
    background: var(--ad-line);
    margin: 1.15rem 0;
  }

  .fd-side-card h3 {
    margin: 0;
    font-size: 1.1rem;
  }

  .fd-side-sub {
    margin: 0.3rem 0 1rem;
    font-size: 0.84rem;
    color: var(--ad-muted);
  }

  .fd-form {
    display: flex;
    flex-direction: column;
    gap: 0.7rem;
  }

  .fd-form label {
    display: flex;
    flex-direction: column;
    gap: 0.3rem;
    font-size: 0.8rem;
    font-weight: 500;
    color: var(--ad-muted);
  }

  .fd-submit-btn {
    margin-top: 0.35rem;
    width: 100%;
    padding: 0.75rem 1rem;
    border: none;
    border-radius: 10px;
    background: #f7a100;
    color: #121417;
    font-size: 0.94rem;
    font-weight: 700;
    cursor: pointer;
  }

  .fd-similar {
    margin-top: 3rem;
  }

  .fd-similar h2 {
    font-size: 1.35rem;
    margin: 0 0 1.1rem;
  }

  .fd-sim-grid {
    display: grid;
    grid-template-columns: repeat(3, minmax(0, 1fr));
    gap: 1.25rem;
  }

  .fd-sim-card {
    background: #ffffff;
    border: 1px solid var(--ad-card-line);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: var(--shadow-md);
    text-decoration: none;
  }

  .fd-sim-card img {
    width: 100%;
    aspect-ratio: 16 / 10;
    object-fit: cover;
    display: block;
  }

  .fd-sim-body {
    padding: 0.95rem 1.05rem;
    display: flex;
    flex-direction: column;
    gap: 0.25rem;
  }

  .fd-sim-title {
    color: #0071b3;
    font-size: 0.95rem;
  }

  .fd-sim-loc {
    font-size: 0.82rem;
    color: var(--ad-muted);
  }

  .fd-sim-price {
    font-family: var(--ad-heading-font);
    font-weight: 600;
    font-size: 1rem;
    color: var(--ad-ink);
  }

  .fd-lightbox {
    position: fixed;
    inset: 0;
    z-index: 90;
    background: rgba(18, 20, 23, 0.9);
    display: grid;
    place-items: center;
    padding: 1.5rem;
  }

  .fd-lightbox-inner {
    position: relative;
    max-width: 960px;
    width: 100%;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 1rem;
  }

  .fd-lightbox-inner img {
    max-height: 78vh;
    border-radius: 12px;
    object-fit: contain;
  }

  .fd-lb-close {
    position: absolute;
    top: -12px;
    right: -12px;
    width: 38px;
    height: 38px;
    border: none;
    border-radius: 999px;
    background: #ffffff;
    color: #121417;
    font-size: 1.4rem;
    cursor: pointer;
  }

  .fd-lb-nav {
    display: flex;
    align-items: center;
    gap: 1rem;
    color: #ffffff;
  }

  .fd-lb-nav button {
    border: none;
    padding: 0.45rem 1rem;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.16);
    color: #ffffff;
    font-weight: 600;
    cursor: pointer;
  }

  @media (max-width: 900px) {
    .fd-mosaic,
    .fd-grid,
    .fd-sim-grid {
      grid-template-columns: 1fr;
    }

    .fd-mosaic {
      height: 300px;
    }

    .fd-mosaic-side {
      display: none;
    }

    .fd-sidebar {
      position: static;
    }
  }
</style>
